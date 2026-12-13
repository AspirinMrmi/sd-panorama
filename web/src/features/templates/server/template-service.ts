import type {
  NodeTemplate,
  Prisma,
  TemplateNode,
} from "@/generated/prisma/client";
import type { Actor } from "@/lib/authorization";
import {
  createTemplateSchema,
  deleteTemplateSchema,
  type CreateTemplateInput,
  type UpdateTemplateInput,
  updateTemplateSchema,
} from "@/features/templates/schemas";
import { usableTemplateWhere } from "./template-scope";

export type TemplateWithNodes = NodeTemplate & {
  nodes: TemplateNode[];
};

const templateDetailInclude = {
  nodes: { orderBy: { sortOrder: "asc" as const } },
};

export class TemplateServiceError extends Error {
  constructor(
    readonly code: "TEMPLATE_NAME_EXISTS" | "TEMPLATE_NOT_FOUND",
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

async function assertUniqueOwnedTemplateName(
  transaction: Prisma.TransactionClient,
  actor: Actor,
  name: string,
  excludeId?: string,
) {
  const duplicate = await transaction.nodeTemplate.findFirst({
    where: {
      ...usableTemplateWhere(actor),
      name,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  });
  if (duplicate) throw new TemplateServiceError("TEMPLATE_NAME_EXISTS");
}

async function loadOwnedTemplate(
  transaction: Prisma.TransactionClient,
  actor: Actor,
  templateId: string,
) {
  const template = await transaction.nodeTemplate.findFirst({
    where: {
      id: templateId,
      ...usableTemplateWhere(actor),
    },
    select: { id: true },
  });

  if (!template) throw new TemplateServiceError("TEMPLATE_NOT_FOUND");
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
      await assertUniqueOwnedTemplateName(transaction, actor, data.name);

      return transaction.nodeTemplate.create({
        data: {
          name: data.name,
          description: data.description ?? null,
          teamId: actor.teamId,
          ownerId: actor.id,
          departmentId: null,
          visibility: "PRIVATE",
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
      const template = await loadOwnedTemplate(transaction, actor, data.id);
      await assertUniqueOwnedTemplateName(
        transaction,
        actor,
        data.name,
        template.id,
      );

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
    const template = await loadOwnedTemplate(transaction, actor, templateId);
    return transaction.nodeTemplate.delete({ where: { id: template.id } });
  });
}
