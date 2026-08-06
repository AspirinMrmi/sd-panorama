"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  updateNode,
  type UpdateNodeInput,
  type UpdateNodeResult,
} from "@/features/timeline/server/update-node";
import type { ApplicationErrorCode } from "@/lib/application-error";
import { requireUser } from "@/lib/authorization";

const updateNodeSchema = z
  .object({
    projectId: z.string().min(1),
    nodeId: z.string().min(1),
    expectedVersion: z.number().int().positive(),
    status: z
      .enum(["NOT_STARTED", "IN_PROGRESS", "BLOCKED", "COMPLETED"])
      .optional(),
    plannedCompletedAt: z.date().nullable().optional(),
    actualCompletedAt: z.date().nullable().optional(),
  })
  .refine(
    (input) =>
      input.status !== undefined ||
      input.plannedCompletedAt !== undefined ||
      input.actualCompletedAt !== undefined,
  );

export type UpdateNodeActionResult =
  | { ok: true; result: UpdateNodeResult }
  | { ok: false; code: ApplicationErrorCode; message: string };

export type UpdateNodeAction = (
  input: UpdateNodeInput,
) => Promise<UpdateNodeActionResult>;

const errorMessages: Record<ApplicationErrorCode, string> = {
  UNAUTHENTICATED: "登录状态已失效，请重新登录",
  FORBIDDEN: "无权编辑该项目",
  NOT_FOUND: "项目或节点不存在",
  VALIDATION_ERROR: "请检查节点修改内容",
  VERSION_CONFLICT: "数据已被他人更新，请刷新后重试",
  PROJECT_CODE_EXISTS: "项目编号已存在",
  PROJECT_HAS_OPEN_NODES: "项目仍有未完成节点，请刷新后检查",
  PROJECT_HAS_PROGRESS: "项目已有进展，如需删除请联系主管",
  COMPLETED_PROJECT_LOCKED: "已完成项目必须保留最后一个节点",
  SAVE_FAILED: "保存失败，请重试",
};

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

export async function updateNodeAction(
  input: UpdateNodeInput,
): Promise<UpdateNodeActionResult> {
  const parsed = updateNodeSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: errorMessages.VALIDATION_ERROR,
    };
  }

  let result: UpdateNodeResult;
  try {
    const actor = await requireUser();
    result = await updateNode(actor, parsed.data);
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

  return { ok: true, result };
}
