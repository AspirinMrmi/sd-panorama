import type {
  NodeTemplate,
  Prisma,
  TemplateNode,
} from "@/generated/prisma/client";
import type { Actor } from "@/lib/authorization";
import { AuthorizationError } from "@/lib/authorization";
import {
  createTemplateSchema,
  deleteTemplateSchema,
  type CreateTemplateInput,
  type UpdateTemplateInput,
  updateTemplateSchema,
} from "@/features/templates/schemas";
import {
  canManageTemplate,
  resolveActorDepartmentId,
  reusableLibraryTemplateWhere,
  usableTemplateWhere,
} from "./template-scope";

export type TemplateWithNodes = NodeTemplate & {
  nodes: TemplateNode[];
  owner?: { id: string; name: string } | null;
  department?: { id: string; name: string } | null;
  forkedFrom?: { id: string; name: string } | null;
};

const templateDetailInclude = {
  nodes: { orderBy: { sortOrder: "asc" as const } },
  owner: { select: { id: true, name: true } },
  department: { select: { id: true, name: true } },
  forkedFrom: { select: { id: true, name: true } },
};

export class TemplateServiceError extends Error {
  constructor(
    readonly code:
      | "TEMPLATE_NAME_EXISTS"
      | "TEMPLATE_NOT_FOUND"
      | "SOURCE_TEMPLATE_NOT_FOUND"
      | "NO_DEPARTMENT",
  ) {
    super(code);
    this.name = "TemplateServiceError";
  }
}

function isPrismaUniqueConstraintError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

function toNodeCreates(nodes: string[]) {
  return nodes.map((name, index) => ({
    name,
    sortOrder: (index + 1) * 100,
  }));
}

async function loadManageableTemplate(
  transaction: Prisma.TransactionClient,
  actor: Actor,
  templateId: string,
) {
  const departmentId = await resolveActorDepartmentId(transaction, actor);
  const template = await transaction.nodeTemplate.findFirst({
    where: {
      id: templateId,
      ...usableTemplateWhere(actor, departmentId),
    },
    select: { id: true, teamId: true, ownerId: true, visibility: true },
  });

  if (!template) throw new TemplateServiceError("TEMPLATE_NOT_FOUND");
  if (!canManageTemplate(actor, template)) throw new AuthorizationError();

  return template;
}

export async function createTemplate(
  actor: Actor,
  input: CreateTemplateInput,
): Promise<TemplateWithNodes> {
  const data = createTemplateSchema.parse(input);
  const { db } = await import("@/lib/db");

  try {
    return await db.$transaction(async (transaction) => {
      const departmentId = await resolveActorDepartmentId(transaction, actor);

      if (data.forkedFromId) {
        const source = await transaction.nodeTemplate.findFirst({
          where: {
            id: data.forkedFromId,
            ...reusableLibraryTemplateWhere(actor, departmentId),
          },
          select: { id: true },
        });
        if (!source) {
          throw new TemplateServiceError("SOURCE_TEMPLATE_NOT_FOUND");
        }

        return transaction.nodeTemplate.create({
          data: {
            name: data.name,
            description: data.description ?? null,
            teamId: actor.teamId,
            ownerId: actor.id,
            departmentId: null,
            visibility: "PRIVATE",
            forkedFromId: source.id,
            nodes: { create: toNodeCreates(data.nodes) },
          },
          include: templateDetailInclude,
        });
      }

      const isAdmin = actor.role === "ADMIN";
      if (!isAdmin && !departmentId) {
        throw new TemplateServiceError("NO_DEPARTMENT");
      }

      return transaction.nodeTemplate.create({
        data: {
          name: data.name,
          description: data.description ?? null,
          teamId: actor.teamId,
          ownerId: actor.id,
          departmentId: isAdmin ? null : departmentId,
          visibility: isAdmin ? "TEAM" : "DEPARTMENT",
          forkedFromId: null,
          nodes: { create: toNodeCreates(data.nodes) },
        },
        include: templateDetailInclude,
      });
    });
  } catch (error) {
    if (isPrismaUniqueConstraintError(error)) {
      throw new TemplateServiceError("TEMPLATE_NAME_EXISTS");
    }

    throw error;
  }
}

export async function updateTemplate(
  actor: Actor,
  input: UpdateTemplateInput,
): Promise<TemplateWithNodes> {
  const data = updateTemplateSchema.parse(input);
  const { db } = await import("@/lib/db");

  try {
    return await db.$transaction(async (transaction) => {
      const template = await loadManageableTemplate(transaction, actor, data.id);

      return transaction.nodeTemplate.update({
        where: { id: template.id },
        data: {
          name: data.name,
          description: data.description ?? null,
          nodes: {
            deleteMany: {},
            create: toNodeCreates(data.nodes),
          },
        },
        include: templateDetailInclude,
      });
    });
  } catch (error) {
    if (isPrismaUniqueConstraintError(error)) {
      throw new TemplateServiceError("TEMPLATE_NAME_EXISTS");
    }

    throw error;
  }
}

export async function deleteTemplate(actor: Actor, id: string) {
  const templateId = deleteTemplateSchema.parse(id);
  const { db } = await import("@/lib/db");

  return db.$transaction(async (transaction) => {
    const template = await loadManageableTemplate(transaction, actor, templateId);
    return transaction.nodeTemplate.delete({ where: { id: template.id } });
  });
}
