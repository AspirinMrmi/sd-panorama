"use server";

import { revalidatePath } from "next/cache";
import {
  listProjectAudit,
  type ProjectAuditView,
} from "@/features/audit/server/audit-queries";
import {
  addProjectNode,
  deleteProjectNode,
  reorderProjectNodes,
  updateProjectMetadata,
  updateProjectNode,
  type AddProjectNodeInput,
  type DeleteProjectNodeInput,
  type ReorderProjectNodesInput,
  type UpdateProjectMetadataInput,
  type UpdateProjectNodeInput,
} from "@/features/projects/server/manage-project";
import type { ApplicationErrorCode } from "@/lib/application-error";
import { requireUser, type Actor } from "@/lib/authorization";

const errorMessages: Record<ApplicationErrorCode, string> = {
  FORBIDDEN: "无权编辑该项目",
  NOT_FOUND: "项目或节点不存在",
  VALIDATION_ERROR: "请检查填写内容",
  VERSION_CONFLICT: "数据已被他人更新，请刷新后重试",
  PROJECT_CODE_EXISTS: "项目编号已存在",
  PROJECT_HAS_OPEN_NODES: "项目仍有未完成节点，请刷新后检查",
  COMPLETED_PROJECT_LOCKED: "已完成项目必须保留最后一个节点",
  SAVE_FAILED: "保存失败，请重试",
};

export type ManageActionResult<T> =
  | {
      ok: true;
      result: T;
      audits: ProjectAuditView[];
      auditRefreshFailed?: true;
    }
  | { ok: false; code: ApplicationErrorCode; message: string };

export type UpdateProjectMetadataAction = (
  input: UpdateProjectMetadataInput,
) => Promise<
  ManageActionResult<Awaited<ReturnType<typeof updateProjectMetadata>>>
>;
export type AddProjectNodeAction = (
  input: AddProjectNodeInput,
) => Promise<ManageActionResult<Awaited<ReturnType<typeof addProjectNode>>>>;
export type UpdateProjectNodeAction = (
  input: UpdateProjectNodeInput,
) => Promise<ManageActionResult<Awaited<ReturnType<typeof updateProjectNode>>>>;
export type DeleteProjectNodeAction = (
  input: DeleteProjectNodeInput,
) => Promise<ManageActionResult<Awaited<ReturnType<typeof deleteProjectNode>>>>;
export type ReorderProjectNodesAction = (
  input: ReorderProjectNodesInput,
) => Promise<
  ManageActionResult<Awaited<ReturnType<typeof reorderProjectNodes>>>
>;

function applicationErrorCode(error: unknown): ApplicationErrorCode {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    error.code in errorMessages
  ) {
    return error.code as ApplicationErrorCode;
  }
  return "SAVE_FAILED";
}

async function executeManagementAction<T>(
  projectId: string,
  mutation: (actor: Actor) => Promise<T>,
): Promise<ManageActionResult<T>> {
  let actor: Actor;
  let result: T;

  try {
    actor = await requireUser();
    result = await mutation(actor);
  } catch (error) {
    const code = applicationErrorCode(error);
    return { ok: false, code, message: errorMessages[code] };
  }

  for (const path of ["/projects", "/team-projects"]) {
    try {
      revalidatePath(path);
    } catch {
      // The mutation is committed; cache invalidation is best-effort.
    }
  }

  try {
    const audits = await listProjectAudit(actor, projectId);
    return { ok: true, result, audits };
  } catch {
    return {
      ok: true,
      result,
      audits: [],
      auditRefreshFailed: true,
    };
  }
}

export async function updateProjectMetadataAction(
  input: UpdateProjectMetadataInput,
) {
  return executeManagementAction(input.projectId, (actor) =>
    updateProjectMetadata(actor, input),
  );
}

export async function addProjectNodeAction(input: AddProjectNodeInput) {
  return executeManagementAction(input.projectId, (actor) =>
    addProjectNode(actor, input),
  );
}

export async function updateProjectNodeAction(input: UpdateProjectNodeInput) {
  return executeManagementAction(input.projectId, (actor) =>
    updateProjectNode(actor, input),
  );
}

export async function deleteProjectNodeAction(input: DeleteProjectNodeInput) {
  return executeManagementAction(input.projectId, (actor) =>
    deleteProjectNode(actor, input),
  );
}

export async function reorderProjectNodesAction(
  input: ReorderProjectNodesInput,
) {
  return executeManagementAction(input.projectId, (actor) =>
    reorderProjectNodes(actor, input),
  );
}
