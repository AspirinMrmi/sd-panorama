"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  deleteProject,
  type DeleteProjectInput,
  type DeleteProjectResult,
} from "@/features/projects/server/delete-project";
import type { ApplicationErrorCode } from "@/lib/application-error";
import { requireUser } from "@/lib/authorization";

const deleteSchema = z.object({
  projectId: z.string().min(1),
  expectedVersion: z.number().int().positive(),
});

const errorMessages: Record<ApplicationErrorCode, string> = {
  UNAUTHENTICATED: "登录状态已失效，请重新登录",
  FORBIDDEN: "无权执行该项目操作",
  NOT_FOUND: "项目不存在",
  VALIDATION_ERROR: "请刷新后重试",
  VERSION_CONFLICT: "数据已被他人更新，请刷新后重试",
  PROJECT_CODE_EXISTS: "项目编号已存在",
  PROJECT_HAS_OPEN_NODES: "项目仍有未完成节点，请刷新后检查",
  PROJECT_HAS_PROGRESS: "项目已有进展，成员仅可删除尚未开始的项目；如需删除请联系主管",
  COMPLETED_PROJECT_LOCKED: "已完成项目不可修改",
  SAVE_FAILED: "操作失败，请重试",
};

export type DeleteProjectActionResult =
  | { ok: true; result: DeleteProjectResult }
  | { ok: false; code: ApplicationErrorCode; message: string };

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

export async function deleteProjectAction(
  input: DeleteProjectInput,
): Promise<DeleteProjectActionResult> {
  const parsed = deleteSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: errorMessages.VALIDATION_ERROR,
    };
  }

  try {
    const actor = await requireUser();
    const result = await deleteProject(actor, parsed.data);

    for (const path of ["/projects", "/team-projects", "/completed"]) {
      try {
        revalidatePath(path);
      } catch {
        // The database transaction is committed; invalidation remains best-effort.
      }
    }

    return { ok: true, result };
  } catch (error) {
    const code = applicationErrorCode(error);
    return { ok: false, code, message: errorMessages[code] };
  }
}
