"use server";

import { z } from "zod";
import {
  listProjectAudit,
  type ProjectAuditView,
} from "@/features/audit/server/audit-queries";
import { requireUser } from "@/lib/authorization";

export type LoadProjectAuditErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION_ERROR"
  | "SAVE_FAILED";

export type LoadProjectAuditActionResult =
  | { ok: true; events: ProjectAuditView[] }
  | { ok: false; code: LoadProjectAuditErrorCode; message: string };

export type LoadProjectAuditAction = (
  projectId: string,
) => Promise<LoadProjectAuditActionResult>;

const projectIdSchema = z.string().trim().min(1).max(191);

const errorMessages: Record<LoadProjectAuditErrorCode, string> = {
  UNAUTHENTICATED: "登录状态已失效，请重新登录",
  FORBIDDEN: "无权查看该项目的操作记录",
  NOT_FOUND: "项目不存在",
  VALIDATION_ERROR: "项目参数无效，请刷新后重试",
  SAVE_FAILED: "操作记录加载失败，请重试",
};

function errorCode(error: unknown): LoadProjectAuditErrorCode {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string" &&
    error.code in errorMessages
  ) {
    return error.code as LoadProjectAuditErrorCode;
  }
  return "SAVE_FAILED";
}

export const loadProjectAuditAction: LoadProjectAuditAction = async (
  projectId,
) => {
  const parsed = projectIdSchema.safeParse(projectId);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION_ERROR",
      message: errorMessages.VALIDATION_ERROR,
    };
  }

  try {
    const actor = await requireUser();
    const events = await listProjectAudit(actor, parsed.data);
    return { ok: true, events };
  } catch (error) {
    const code = errorCode(error);
    return { ok: false, code, message: errorMessages[code] };
  }
};
