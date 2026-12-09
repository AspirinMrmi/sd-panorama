import type { Project, ProjectNode } from "@/generated/prisma/client";
import {
  resolveActorDepartmentId,
  usableTemplateWhere,
} from "@/features/templates/server/template-scope";
import type { Actor } from "@/lib/authorization";
import {
  createProjectSchema,
  type CreateProjectInput,
} from "@/features/projects/schemas";

export type ProjectWithNodes = Project & { nodes: ProjectNode[] };

export class ProjectServiceError extends Error {
  constructor(
    readonly code: "PROJECT_CODE_EXISTS" | "TEMPLATE_NOT_FOUND",
  ) {
    super(code);
    this.name = "ProjectServiceError";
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

export async function createProject(
  actor: Actor,
  input: CreateProjectInput,
): Promise<ProjectWithNodes> {
  const data = createProjectSchema.parse(input);
  const { db } = await import("@/lib/db");

  try {
    return await db.$transaction(async (transaction) => {
      const template = data.templateId
        ? await transaction.nodeTemplate.findFirst({
            where: {
              id: data.templateId,
              ...usableTemplateWhere(
                actor,
                await resolveActorDepartmentId(transaction, actor),
              ),
            },
            include: { nodes: { orderBy: { sortOrder: "asc" } } },
          })
        : null;

      if (data.templateId && !template) {
        throw new ProjectServiceError("TEMPLATE_NOT_FOUND");
      }

      const duplicate = await transaction.project.findUnique({
        where: {
          teamId_code: { teamId: actor.teamId, code: data.code },
        },
        select: { id: true },
      });

      if (duplicate) {
        throw new ProjectServiceError("PROJECT_CODE_EXISTS");
      }

      return transaction.project.create({
        data: {
          code: data.code,
          name: data.name,
          customer: data.customer,
          description: data.description,
          ownerId: actor.id,
          teamId: actor.teamId,
          sourceTemplateId: template?.id ?? null,
          nodes: {
            create:
              template?.nodes.map((node, index) => ({
                name: node.name,
                sortOrder: (index + 1) * 100,
                status: index === 0 ? "IN_PROGRESS" : "NOT_STARTED",
              })) ?? [],
          },
        },
        include: { nodes: { orderBy: { sortOrder: "asc" } } },
      });
    });
  } catch (error) {
    if (isPrismaUniqueConstraintError(error)) {
      throw new ProjectServiceError("PROJECT_CODE_EXISTS");
    }

    throw error;
  }
}
