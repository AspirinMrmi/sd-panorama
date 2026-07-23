import type {
  NodeTemplate,
  TemplateNode,
} from "@/generated/prisma/client";
import type { Actor } from "@/lib/authorization";
import { assertSupervisor } from "@/lib/authorization";
import {
  createTemplateSchema,
  deleteTemplateSchema,
  type CreateTemplateInput,
  type UpdateTemplateInput,
  updateTemplateSchema,
} from "@/features/templates/schemas";

export type TemplateWithNodes = NodeTemplate & { nodes: TemplateNode[] };

export class TemplateServiceError extends Error {
  constructor(readonly code: "TEMPLATE_NAME_EXISTS" | "TEMPLATE_NOT_FOUND") {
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

export async function createTemplate(
  actor: Actor,
  input: CreateTemplateInput,
): Promise<TemplateWithNodes> {
  assertSupervisor(actor);
  const data = createTemplateSchema.parse(input);
  const { db } = await import("@/lib/db");

  try {
    return await db.$transaction((transaction) =>
      transaction.nodeTemplate.create({
        data: {
          name: data.name,
          description: data.description ?? null,
          teamId: actor.teamId,
          nodes: { create: toNodeCreates(data.nodes) },
        },
        include: { nodes: { orderBy: { sortOrder: "asc" } } },
      }),
    );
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
  assertSupervisor(actor);
  const data = updateTemplateSchema.parse(input);
  const { db } = await import("@/lib/db");

  try {
    return await db.$transaction(async (transaction) => {
      const template = await transaction.nodeTemplate.findFirst({
        where: { id: data.id, teamId: actor.teamId },
        select: { id: true },
      });

      if (!template) throw new TemplateServiceError("TEMPLATE_NOT_FOUND");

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
        include: { nodes: { orderBy: { sortOrder: "asc" } } },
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
  assertSupervisor(actor);
  const templateId = deleteTemplateSchema.parse(id);
  const { db } = await import("@/lib/db");

  return db.$transaction(async (transaction) => {
    const template = await transaction.nodeTemplate.findFirst({
      where: { id: templateId, teamId: actor.teamId },
      select: { id: true },
    });

    if (!template) throw new TemplateServiceError("TEMPLATE_NOT_FOUND");

    return transaction.nodeTemplate.delete({ where: { id: template.id } });
  });
}
