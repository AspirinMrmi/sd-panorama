import { ApplicationError, isApplicationError } from "@/lib/application-error";
import {
  assertSupervisor,
  AuthorizationError,
  type Actor,
} from "@/lib/authorization";

export type DeleteProjectInput = {
  projectId: string;
  expectedVersion: number;
};

export type DeleteProjectResult = {
  projectId: string;
};

function isKnownError(error: unknown) {
  return isApplicationError(error) || error instanceof AuthorizationError;
}

/**
 * 彻底删除一个已完成的项目（硬删除）。级联移除其节点与审计记录，不可恢复。
 * 仅 SUPERVISOR 可调；严格限定 status===COMPLETED，避免误删进行中项目。
 *
 * 注意：AuditEvent.projectId 为 onDelete: Cascade，故删除项目会一并清除其审计历史，
 * 因此不为删除动作单独写审计（写也会被级联清除）。
 */
export async function deleteCompletedProject(
  actor: Actor,
  input: DeleteProjectInput,
): Promise<DeleteProjectResult> {
  assertSupervisor(actor);

  if (
    !input.projectId ||
    !Number.isInteger(input.expectedVersion) ||
    input.expectedVersion < 1
  ) {
    throw new ApplicationError("VALIDATION_ERROR");
  }

  const { db } = await import("@/lib/db");

  try {
    return await db.$transaction(async (transaction) => {
      const project = await transaction.project.findUnique({
        where: { id: input.projectId },
        select: {
          id: true,
          teamId: true,
          status: true,
          version: true,
        },
      });

      if (!project) throw new ApplicationError("NOT_FOUND");
      if (project.teamId !== actor.teamId) throw new AuthorizationError();
      if (project.status !== "COMPLETED") {
        throw new ApplicationError("VALIDATION_ERROR");
      }
      if (project.version !== input.expectedVersion) {
        throw new ApplicationError("VERSION_CONFLICT");
      }

      const deleted = await transaction.project.deleteMany({
        where: {
          id: project.id,
          teamId: actor.teamId,
          status: "COMPLETED",
          version: input.expectedVersion,
        },
      });
      if (deleted.count !== 1) {
        throw new ApplicationError("VERSION_CONFLICT");
      }

      return { projectId: project.id };
    });
  } catch (error) {
    if (isKnownError(error)) throw error;
    throw new ApplicationError("SAVE_FAILED");
  }
}
