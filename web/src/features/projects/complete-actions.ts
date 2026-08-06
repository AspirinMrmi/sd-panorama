"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  completeProject,
  restoreProject,
  type ProjectCompletionInput,
  type ProjectCompletionResult,
} from "@/features/projects/server/complete-project";
import type { ApplicationErrorCode } from "@/lib/application-error";
import { requireUser, type Actor } from "@/lib/authorization";

const completionSchema = z.object({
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
  PROJECT_HAS_PROGRESS: "项目已有进展，如需删除请联系主管",
  COMPLETED_PROJECT_LOCKED: "已完成项目不可修改",
  SAVE_FAILED: "操作失败，请重试",
};

export type ProjectCompletionActionResult =
  | { ok: true; result: ProjectCompletionResult }
  | { ok: false; code: ApplicationErrorCode; message: string };

export type ProjectCompletionAction = (
  input: ProjectCompletionInput,
) => Promise<ProjectCompletionActionResult>;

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

async function executeCompletionAction(
  input: ProjectCompletionInput,
  mutation: (
    actor: Actor,
    parsedInput: ProjectCompletionInput,
  ) => Promise<ProjectCompletionResult>,
): Promise<ProjectCompletionActionResult> {
  const parsed = completionSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: errorMessages.VALIDATION_ERROR,
    };
  }

  let result: ProjectCompletionResult;
  try {
    const actor = await requireUser();
    result = await mutation(actor, parsed.data);
  } catch (error) {
    const code = applicationErrorCode(error);
    return { ok: false, code, message: errorMessages[code] };
  }

  for (const path of ["/projects", "/team-projects", "/completed"]) {
    try {
      revalidatePath(path);
    } catch {
      // The database transaction is committed; invalidation remains best-effort.
    }
  }

  return { ok: true, result };
}

export async function completeProjectAction(input: ProjectCompletionInput) {
  return await executeCompletionAction(input, completeProject);
}

export async function restoreProjectAction(input: ProjectCompletionInput) {
  return await executeCompletionAction(input, restoreProject);
}
