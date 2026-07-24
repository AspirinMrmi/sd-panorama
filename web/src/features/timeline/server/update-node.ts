import type { NodeStatus } from "@/features/timeline/domain/types";
import { transitionNode } from "@/features/timeline/domain/transition-node";
import { ApplicationError, isApplicationError } from "@/lib/application-error";
import {
  assertProjectWriteAccess,
  type Actor,
} from "@/lib/authorization";

export type UpdateNodeInput = {
  projectId: string;
  nodeId: string;
  expectedVersion: number;
  status?: NodeStatus;
  plannedCompletedAt?: Date | null;
  actualCompletedAt?: Date | null;
};

export type UpdateNodeResult = {
  projectVersion: number;
  changedNodes: Array<{
    id: string;
    status: NodeStatus;
    plannedCompletedAt: Date | null;
    actualCompletedAt: Date | null;
  }>;
  shouldPromptProjectCompletion: boolean;
};

type MutableNode = UpdateNodeResult["changedNodes"][number] & {
  sortOrder: number;
};

type AuditChange = {
  nodeId: string;
  action: string;
  before: MutableNode;
  after: MutableNode;
};

const nodeStatuses = new Set<NodeStatus>([
  "NOT_STARTED",
  "IN_PROGRESS",
  "BLOCKED",
  "COMPLETED",
]);

function hasOwn<T extends object>(value: T, key: keyof T) {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function isValidOptionalDate(value: unknown) {
  return (
    value === undefined ||
    value === null ||
    (value instanceof Date && !Number.isNaN(value.getTime()))
  );
}

function validateInput(input: UpdateNodeInput) {
  if (
    !input.projectId ||
    !input.nodeId ||
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1 ||
    (input.status !== undefined && !nodeStatuses.has(input.status)) ||
    !isValidOptionalDate(input.plannedCompletedAt) ||
    !isValidOptionalDate(input.actualCompletedAt) ||
    (!hasOwn(input, "status") &&
      !hasOwn(input, "plannedCompletedAt") &&
      !hasOwn(input, "actualCompletedAt"))
  ) {
    throw new ApplicationError("VALIDATION_ERROR");
  }
}

function auditValue(node: MutableNode) {
  return {
    status: node.status,
    plannedCompletedAt: node.plannedCompletedAt?.toISOString() ?? null,
    actualCompletedAt: node.actualCompletedAt?.toISOString() ?? null,
  };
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

export async function updateNode(
  actor: Actor,
  input: UpdateNodeInput,
): Promise<UpdateNodeResult> {
  validateInput(input);
  const { db } = await import("@/lib/db");

  try {
    return await db.$transaction(async (transaction) => {
      const project = await transaction.project.findUnique({
        where: { id: input.projectId },
        include: { nodes: { orderBy: { sortOrder: "asc" } } },
      });

      if (!project) throw new ApplicationError("NOT_FOUND");
      assertProjectWriteAccess(actor, project);

      if (project.version !== input.expectedVersion) {
        throw new ApplicationError("VERSION_CONFLICT");
      }

      const originalNodes: MutableNode[] = project.nodes.map((node) => ({
        id: node.id,
        sortOrder: node.sortOrder,
        status: node.status,
        plannedCompletedAt: node.plannedCompletedAt,
        actualCompletedAt: node.actualCompletedAt,
      }));
      const target = originalNodes.find((node) => node.id === input.nodeId);
      if (!target) throw new ApplicationError("NOT_FOUND");

      let nextNodes = originalNodes.map((node) => ({ ...node }));
      let transitionChangedIds: string[] = [];
      let shouldPromptProjectCompletion = false;
      const auditChanges: AuditChange[] = [];

      if (input.status !== undefined && input.status !== target.status) {
        const transition = transitionNode({
          nodes: originalNodes.map((node) => ({
            id: node.id,
            order: node.sortOrder,
            status: node.status,
            actualCompletedAt: node.actualCompletedAt,
          })),
          nodeId: input.nodeId,
          nextStatus: input.status,
          now: new Date(),
        });

        transitionChangedIds = transition.changedNodeIds;
        shouldPromptProjectCompletion = transition.shouldPromptProjectCompletion;
        nextNodes = nextNodes.map((node) => {
          const transitioned = transition.nodes.find((item) => item.id === node.id);
          return transitioned
            ? {
                ...node,
                status: transitioned.status,
                actualCompletedAt: transitioned.actualCompletedAt,
              }
            : node;
        });

        for (const nodeId of transitionChangedIds) {
          const before = originalNodes.find((node) => node.id === nodeId);
          const after = nextNodes.find((node) => node.id === nodeId);
          if (!before || !after) throw new ApplicationError("NOT_FOUND");
          auditChanges.push({
            nodeId,
            action:
              nodeId === input.nodeId
                ? "NODE_STATUS_CHANGED"
                : "NODE_AUTO_ADVANCED",
            before,
            after: { ...after },
          });
        }
      }

      const nextTarget = nextNodes.find((node) => node.id === input.nodeId);
      if (!nextTarget) throw new ApplicationError("NOT_FOUND");

      if (hasOwn(input, "plannedCompletedAt")) {
        const before = { ...nextTarget };
        nextTarget.plannedCompletedAt = input.plannedCompletedAt ?? null;
        auditChanges.push({
          nodeId: input.nodeId,
          action: "NODE_PLANNED_DATE_CHANGED",
          before,
          after: { ...nextTarget },
        });
      }

      if (hasOwn(input, "actualCompletedAt")) {
        if (nextTarget.status !== "COMPLETED") {
          throw new ApplicationError("VALIDATION_ERROR");
        }

        const before = { ...nextTarget };
        nextTarget.actualCompletedAt = input.actualCompletedAt ?? null;
        auditChanges.push({
          nodeId: input.nodeId,
          action: "NODE_ACTUAL_DATE_CHANGED",
          before,
          after: { ...nextTarget },
        });
      }

      const changedIds = new Set([
        ...transitionChangedIds,
        ...(hasOwn(input, "plannedCompletedAt") ||
        hasOwn(input, "actualCompletedAt")
          ? [input.nodeId]
          : []),
      ]);
      if (changedIds.size === 0) {
        throw new ApplicationError("VALIDATION_ERROR");
      }

      const changedNodes = nextNodes.filter((node) => changedIds.has(node.id));
      for (const node of changedNodes) {
        await transaction.projectNode.update({
          where: { id: node.id },
          data: {
            status: node.status,
            plannedCompletedAt: node.plannedCompletedAt,
            actualCompletedAt: node.actualCompletedAt,
          },
        });
      }

      const versionUpdate = await transaction.project.updateMany({
        where: { id: project.id, version: input.expectedVersion },
        data: { version: { increment: 1 } },
      });
      if (versionUpdate.count !== 1) {
        throw new ApplicationError("VERSION_CONFLICT");
      }

      for (const change of auditChanges) {
        await transaction.auditEvent.create({
          data: {
            actorId: actor.id,
            projectId: project.id,
            projectNodeId: change.nodeId,
            action: change.action,
            beforeValue: auditValue(change.before),
            afterValue: auditValue(change.after),
          },
        });
      }

      return {
        projectVersion: input.expectedVersion + 1,
        changedNodes: changedNodes.map((node) => ({
          id: node.id,
          status: node.status,
          plannedCompletedAt: node.plannedCompletedAt,
          actualCompletedAt: node.actualCompletedAt,
        })),
        shouldPromptProjectCompletion,
      };
    });
  } catch (error) {
    if (isKnownError(error)) throw error;
    throw new ApplicationError("SAVE_FAILED");
  }
}
