import { z } from "zod";
import {
  projectMetadataSchema,
  projectNodeDetailsSchema,
} from "@/features/projects/schemas";
import {
  ApplicationError,
  isApplicationError,
  type ApplicationErrorCode,
} from "@/lib/application-error";
import { assertProjectWriteAccess, type Actor } from "@/lib/authorization";

const versionedProjectSchema = z.object({
  projectId: z.string().min(1),
  expectedVersion: z.number().int().positive(),
});

const updateProjectMetadataSchema = versionedProjectSchema.extend(
  projectMetadataSchema.shape,
);

const addProjectNodeSchema = versionedProjectSchema.extend(
  projectNodeDetailsSchema.shape,
);

const updateProjectNodeSchema = addProjectNodeSchema.extend({
  nodeId: z.string().min(1),
});

const deleteProjectNodeSchema = versionedProjectSchema.extend({
  nodeId: z.string().min(1),
});

const reorderProjectNodesSchema = versionedProjectSchema.extend({
  orderedIds: z.array(z.string().min(1)).min(1),
});

export type UpdateProjectMetadataInput = z.input<
  typeof updateProjectMetadataSchema
>;
export type AddProjectNodeInput = z.input<typeof addProjectNodeSchema>;
export type UpdateProjectNodeInput = z.input<typeof updateProjectNodeSchema>;
export type DeleteProjectNodeInput = z.input<typeof deleteProjectNodeSchema>;
export type ReorderProjectNodesInput = z.input<
  typeof reorderProjectNodesSchema
>;

type ManagedNode = {
  id: string;
  name: string;
  sortOrder: number;
  status: "NOT_STARTED" | "IN_PROGRESS" | "BLOCKED" | "COMPLETED";
  responsibleUserId: string | null;
  responsibleParty: string | null;
  requiresSdFollowUp: boolean;
  contextOnly: boolean;
  plannedCompletedAt: Date | null;
  actualCompletedAt: Date | null;
};

type UniqueConstraintMapping = {
  fields: string[];
  code: ApplicationErrorCode;
};

function prismaUniqueTarget(error: unknown): string[] | string | null {
  if (
    typeof error !== "object" ||
    error === null ||
    !("code" in error) ||
    error.code !== "P2002" ||
    !("meta" in error) ||
    typeof error.meta !== "object" ||
    error.meta === null ||
    !("target" in error.meta)
  ) {
    return null;
  }
  const target = error.meta.target;
  if (typeof target === "string") return target;
  if (Array.isArray(target) && target.every((item) => typeof item === "string")) {
    return target;
  }
  return null;
}

function matchesUniqueTarget(
  target: string[] | string | null,
  fields: string[],
) {
  if (Array.isArray(target)) {
    return fields.every((field) => target.includes(field));
  }
  return (
    typeof target === "string" &&
    fields.every((field) => target.includes(field))
  );
}

function isKnownError(error: unknown) {
  return (
    isApplicationError(error) ||
    (typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "FORBIDDEN")
  );
}

function metadataValue(project: {
  code: string;
  name: string;
  customer: string;
  description: string | null;
}) {
  return {
    code: project.code,
    name: project.name,
    customer: project.customer,
    description: project.description ?? "",
  };
}

function nodeValue(node: ManagedNode) {
  return {
    id: node.id,
    name: node.name,
    sortOrder: node.sortOrder,
    status: node.status,
    responsibleUserId: node.responsibleUserId,
    responsibleParty: node.responsibleParty,
    requiresSdFollowUp: node.requiresSdFollowUp,
    contextOnly: node.contextOnly,
    plannedCompletedAt: node.plannedCompletedAt?.toISOString() ?? null,
    actualCompletedAt: node.actualCompletedAt?.toISOString() ?? null,
  };
}

async function assertResponsibleUser(
  transaction: {
    user: {
      findFirst(args: {
        where: { id: string; teamId: string; active: boolean };
        select: { id: true };
      }): Promise<{ id: string } | null>;
    };
  },
  responsibleUserId: string | null,
  teamId: string,
) {
  if (!responsibleUserId) return;
  const user = await transaction.user.findFirst({
    where: { id: responsibleUserId, teamId, active: true },
    select: { id: true },
  });
  if (!user) throw new ApplicationError("VALIDATION_ERROR");
}

async function incrementVersion(
  transaction: {
    project: {
      updateMany(args: {
        where: { id: string; version: number };
        data: Record<string, unknown> & { version: { increment: number } };
      }): Promise<{ count: number }>;
    };
  },
  projectId: string,
  expectedVersion: number,
  data: Record<string, unknown> = {},
) {
  const result = await transaction.project.updateMany({
    where: { id: projectId, version: expectedVersion },
    data: { ...data, version: { increment: 1 } },
  });
  if (result.count !== 1) throw new ApplicationError("VERSION_CONFLICT");
  return expectedVersion + 1;
}

async function runMutation<T>(
  callback: () => Promise<T>,
  uniqueConstraints: UniqueConstraintMapping[] = [],
): Promise<T> {
  try {
    return await callback();
  } catch (error) {
    const target = prismaUniqueTarget(error);
    const mapping = uniqueConstraints.find((item) =>
      matchesUniqueTarget(target, item.fields),
    );
    if (mapping) {
      throw new ApplicationError(mapping.code);
    }
    if (isKnownError(error)) throw error;
    throw new ApplicationError("SAVE_FAILED");
  }
}

export async function updateProjectMetadata(
  actor: Actor,
  input: UpdateProjectMetadataInput,
) {
  const parsed = updateProjectMetadataSchema.safeParse(input);
  if (!parsed.success) throw new ApplicationError("VALIDATION_ERROR");
  const data = parsed.data;
  const { db } = await import("@/lib/db");

  return runMutation(
    () => db.$transaction(async (transaction) => {
      const project = await transaction.project.findUnique({
        where: { id: data.projectId },
      });
      if (!project) throw new ApplicationError("NOT_FOUND");
      assertProjectWriteAccess(actor, project);
      if (project.version !== data.expectedVersion) {
        throw new ApplicationError("VERSION_CONFLICT");
      }

      const duplicate = await transaction.project.findFirst({
        where: {
          teamId: project.teamId,
          code: data.code,
          id: { not: project.id },
        },
        select: { id: true },
      });
      if (duplicate) throw new ApplicationError("PROJECT_CODE_EXISTS");

      const beforeValue = metadataValue(project);
      const afterValue = {
        code: data.code,
        name: data.name,
        customer: data.customer,
        description: data.description,
      };
      const projectVersion = await incrementVersion(
        transaction,
        project.id,
        data.expectedVersion,
        afterValue,
      );
      await transaction.auditEvent.create({
        data: {
          actorId: actor.id,
          projectId: project.id,
          action: "PROJECT_METADATA_UPDATED",
          beforeValue,
          afterValue,
        },
      });

      return { projectVersion, project: afterValue };
    }),
    [{ fields: ["teamId", "code"], code: "PROJECT_CODE_EXISTS" }],
  );
}

export async function addProjectNode(actor: Actor, input: AddProjectNodeInput) {
  const parsed = addProjectNodeSchema.safeParse(input);
  if (!parsed.success) throw new ApplicationError("VALIDATION_ERROR");
  const data = parsed.data;
  const { db } = await import("@/lib/db");

  return runMutation(
    () => db.$transaction(async (transaction) => {
      const project = await transaction.project.findUnique({
        where: { id: data.projectId },
        include: { nodes: { orderBy: { sortOrder: "asc" } } },
      });
      if (!project) throw new ApplicationError("NOT_FOUND");
      assertProjectWriteAccess(actor, project);
      if (project.version !== data.expectedVersion) {
        throw new ApplicationError("VERSION_CONFLICT");
      }
      await assertResponsibleUser(
        transaction,
        data.responsibleUserId,
        project.teamId,
      );

      const projectVersion = await incrementVersion(
        transaction,
        project.id,
        data.expectedVersion,
      );

      const node = await transaction.projectNode.create({
        data: {
          projectId: project.id,
          name: data.name,
          sortOrder:
            (project.nodes.at(-1)?.sortOrder ?? 0) + 100,
          status: project.nodes.length === 0 ? "IN_PROGRESS" : "NOT_STARTED",
          responsibleUserId: data.responsibleUserId,
          responsibleParty: data.responsibleParty,
          requiresSdFollowUp: data.requiresSdFollowUp,
          contextOnly: data.contextOnly,
          plannedCompletedAt: null,
          actualCompletedAt: null,
        },
      });
      await transaction.auditEvent.create({
        data: {
          actorId: actor.id,
          projectId: project.id,
          projectNodeId: node.id,
          action: "PROJECT_NODE_ADDED",
          beforeValue: {},
          afterValue: nodeValue(node),
        },
      });

      return { projectVersion, node };
    }),
    [{ fields: ["projectId", "sortOrder"], code: "VERSION_CONFLICT" }],
  );
}

export async function updateProjectNode(
  actor: Actor,
  input: UpdateProjectNodeInput,
) {
  const parsed = updateProjectNodeSchema.safeParse(input);
  if (!parsed.success) throw new ApplicationError("VALIDATION_ERROR");
  const data = parsed.data;
  const { db } = await import("@/lib/db");

  return runMutation(() =>
    db.$transaction(async (transaction) => {
      const project = await transaction.project.findUnique({
        where: { id: data.projectId },
        include: { nodes: { orderBy: { sortOrder: "asc" } } },
      });
      if (!project) throw new ApplicationError("NOT_FOUND");
      assertProjectWriteAccess(actor, project);
      if (project.version !== data.expectedVersion) {
        throw new ApplicationError("VERSION_CONFLICT");
      }
      const currentNode = project.nodes.find((node) => node.id === data.nodeId);
      if (!currentNode) throw new ApplicationError("NOT_FOUND");
      await assertResponsibleUser(
        transaction,
        data.responsibleUserId,
        project.teamId,
      );

      const projectVersion = await incrementVersion(
        transaction,
        project.id,
        data.expectedVersion,
      );

      const node = await transaction.projectNode.update({
        where: { id: currentNode.id },
        data: {
          name: data.name,
          responsibleUserId: data.responsibleUserId,
          responsibleParty: data.responsibleParty,
          requiresSdFollowUp: data.requiresSdFollowUp,
          contextOnly: data.contextOnly,
        },
      });
      await transaction.auditEvent.create({
        data: {
          actorId: actor.id,
          projectId: project.id,
          projectNodeId: currentNode.id,
          action: "PROJECT_NODE_UPDATED",
          beforeValue: nodeValue(currentNode),
          afterValue: nodeValue(node),
        },
      });

      return { projectVersion, node };
    }),
  );
}

export async function deleteProjectNode(
  actor: Actor,
  input: DeleteProjectNodeInput,
) {
  const parsed = deleteProjectNodeSchema.safeParse(input);
  if (!parsed.success) throw new ApplicationError("VALIDATION_ERROR");
  const data = parsed.data;
  const { db } = await import("@/lib/db");

  return runMutation(() =>
    db.$transaction(async (transaction) => {
      const project = await transaction.project.findUnique({
        where: { id: data.projectId },
        include: { nodes: { orderBy: { sortOrder: "asc" } } },
      });
      if (!project) throw new ApplicationError("NOT_FOUND");
      assertProjectWriteAccess(actor, project);
      if (project.version !== data.expectedVersion) {
        throw new ApplicationError("VERSION_CONFLICT");
      }
      const node = project.nodes.find((item) => item.id === data.nodeId);
      if (!node) throw new ApplicationError("NOT_FOUND");
      if (project.status === "COMPLETED" && project.nodes.length === 1) {
        throw new ApplicationError("COMPLETED_PROJECT_LOCKED");
      }

      const projectVersion = await incrementVersion(
        transaction,
        project.id,
        data.expectedVersion,
      );
      await transaction.projectNode.delete({ where: { id: node.id } });
      await transaction.auditEvent.create({
        data: {
          actorId: actor.id,
          projectId: project.id,
          projectNodeId: null,
          action: "PROJECT_NODE_DELETED",
          beforeValue: nodeValue(node),
          afterValue: {},
        },
      });

      return { projectVersion, deletedNodeId: node.id };
    }),
  );
}

export async function reorderProjectNodes(
  actor: Actor,
  input: ReorderProjectNodesInput,
) {
  const parsed = reorderProjectNodesSchema.safeParse(input);
  if (!parsed.success) throw new ApplicationError("VALIDATION_ERROR");
  const data = parsed.data;
  const { db } = await import("@/lib/db");

  return runMutation(() =>
    db.$transaction(async (transaction) => {
      const project = await transaction.project.findUnique({
        where: { id: data.projectId },
        include: { nodes: { orderBy: { sortOrder: "asc" } } },
      });
      if (!project) throw new ApplicationError("NOT_FOUND");
      assertProjectWriteAccess(actor, project);
      if (project.version !== data.expectedVersion) {
        throw new ApplicationError("VERSION_CONFLICT");
      }
      const expectedIds = new Set(project.nodes.map((node) => node.id));
      if (
        data.orderedIds.length !== project.nodes.length ||
        new Set(data.orderedIds).size !== data.orderedIds.length ||
        data.orderedIds.some((id) => !expectedIds.has(id))
      ) {
        throw new ApplicationError("VALIDATION_ERROR");
      }

      const projectVersion = await incrementVersion(
        transaction,
        project.id,
        data.expectedVersion,
      );

      for (const [index, id] of data.orderedIds.entries()) {
        await transaction.projectNode.update({
          where: { id },
          data: { sortOrder: -(index + 1) },
        });
      }
      const nodes = [];
      for (const [index, id] of data.orderedIds.entries()) {
        const sortOrder = (index + 1) * 100;
        await transaction.projectNode.update({
          where: { id },
          data: { sortOrder },
        });
        nodes.push({ id, sortOrder });
      }

      await transaction.auditEvent.create({
        data: {
          actorId: actor.id,
          projectId: project.id,
          action: "PROJECT_NODES_REORDERED",
          beforeValue: {
            orderedIds: project.nodes.map((node) => node.id),
          },
          afterValue: { orderedIds: data.orderedIds },
        },
      });

      return { projectVersion, nodes };
    }),
    [{ fields: ["projectId", "sortOrder"], code: "VERSION_CONFLICT" }],
  );
}
