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
 * 彻底删除一个项目（硬删除）。级联移除其节点与审计记录，不可恢复。
 *
 * 权限规则：
 * - COMPLETED 项目：仅 SUPERVISOR 可删（保留既有语义）。
 * - ACTIVE 项目：SUPERVISOR 可删任意项目；MEMBER 仅当是 ownerId 且所有节点
 *   处于 NOT_STARTED（含零节点＝建错未开始）时可删，否则抛 PROJECT_HAS_PROGRESS。
 *
 * 注意：AuditEvent.projectId 为 onDelete: Cascade，故删除项目会一并清除其审计历史，
 * 因此不为删除动作单独写审计（写也会被级联清除）。
 */
export async function deleteProject(
  actor: Actor,
  input: DeleteProjectInput,
): Promise<DeleteProjectResult> {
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
          ownerId: true,
          teamId: true,
          status: true,
          version: true,
          nodes: { select: { status: true } },
        },
      });

      if (!project) throw new ApplicationError("NOT_FOUND");
      if (project.teamId !== actor.teamId) throw new AuthorizationError();

      if (project.status !== "ACTIVE" && project.status !== "COMPLETED") {
        throw new ApplicationError("VALIDATION_ERROR");
      }

      if (project.version !== input.expectedVersion) {
        throw new ApplicationError("VERSION_CONFLICT");
      }

      if (project.status === "COMPLETED") {
        // 已完成项目仅主管可删（保留既有语义）。
        assertSupervisor(actor);
      } else {
        // ACTIVE：主管可删任意；非主管必须是负责人，且项目尚无进展。
        if (actor.role !== "SUPERVISOR") {
          if (project.ownerId !== actor.id) throw new AuthorizationError();
          const hasProgress = project.nodes.some(
            (node) => node.status !== "NOT_STARTED",
          );
          if (hasProgress) throw new ApplicationError("PROJECT_HAS_PROGRESS");
        }
      }

      const deleted = await transaction.project.deleteMany({
        where: {
          id: project.id,
          teamId: actor.teamId,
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
