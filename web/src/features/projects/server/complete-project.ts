import { ApplicationError, isApplicationError } from "@/lib/application-error";
import {
  assertProjectWriteAccess,
  assertSupervisor,
  AuthorizationError,
  type Actor,
} from "@/lib/authorization";

export type ProjectCompletionInput = {
  projectId: string;
  expectedVersion: number;
};

export type ProjectCompletionResult = {
  projectId: string;
  projectVersion: number;
  status: "ACTIVE" | "COMPLETED";
  completedAt: Date | null;
};

function validateInput(input: ProjectCompletionInput) {
  if (
    !input.projectId ||
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1
  ) {
    throw new ApplicationError("VALIDATION_ERROR");
  }
}

function isKnownError(error: unknown) {
  return isApplicationError(error) || error instanceof AuthorizationError;
}

async function mutateProjectStatus(
  actor: Actor,
  input: ProjectCompletionInput,
  operation: "COMPLETE" | "RESTORE",
): Promise<ProjectCompletionResult> {
  validateInput(input);
  if (operation === "RESTORE") assertSupervisor(actor);
  const { db } = await import("@/lib/db");

  try {
    return await db.$transaction(async (transaction) => {
      const project = await transaction.project.findUnique({
        where: { id: input.projectId },
        include: { nodes: { select: { id: true, status: true } } },
      });

      if (!project) throw new ApplicationError("NOT_FOUND");
      if (operation === "COMPLETE") {
        assertProjectWriteAccess(actor, project);
      } else if (project.teamId !== actor.teamId) {
        throw new AuthorizationError();
      }

      if (project.version !== input.expectedVersion) {
        throw new ApplicationError("VERSION_CONFLICT");
      }

      const previousStatus = operation === "COMPLETE" ? "ACTIVE" : "COMPLETED";
      const nextStatus = operation === "COMPLETE" ? "COMPLETED" : "ACTIVE";
      if (project.status !== previousStatus) {
        throw new ApplicationError("VALIDATION_ERROR");
      }
      if (
        operation === "COMPLETE" &&
        (project.nodes.length === 0 ||
          project.nodes.some((node) => node.status !== "COMPLETED"))
      ) {
        throw new ApplicationError("PROJECT_HAS_OPEN_NODES");
      }

      const completedAt = operation === "COMPLETE" ? new Date() : null;
      const nextVersion = input.expectedVersion + 1;
      const versionUpdate = await transaction.project.updateMany({
        where: {
          id: project.id,
          teamId: actor.teamId,
          version: input.expectedVersion,
          status: previousStatus,
        },
        data: {
          status: nextStatus,
          completedAt,
          version: { increment: 1 },
        },
      });
      if (versionUpdate.count !== 1) {
        throw new ApplicationError("VERSION_CONFLICT");
      }

      await transaction.auditEvent.create({
        data: {
          actorId: actor.id,
          projectId: project.id,
          action:
            operation === "COMPLETE" ? "PROJECT_COMPLETED" : "PROJECT_RESTORED",
          beforeValue: {
            status: previousStatus,
            completedAt: project.completedAt?.toISOString() ?? null,
            version: project.version,
          },
          afterValue: {
            status: nextStatus,
            completedAt: completedAt?.toISOString() ?? null,
            version: nextVersion,
          },
        },
      });

      return {
        projectId: project.id,
        projectVersion: nextVersion,
        status: nextStatus,
        completedAt,
      };
    });
  } catch (error) {
    if (isKnownError(error)) throw error;
    throw new ApplicationError("SAVE_FAILED");
  }
}

export function completeProject(actor: Actor, input: ProjectCompletionInput) {
  return mutateProjectStatus(actor, input, "COMPLETE");
}

export function restoreProject(actor: Actor, input: ProjectCompletionInput) {
  return mutateProjectStatus(actor, input, "RESTORE");
}
