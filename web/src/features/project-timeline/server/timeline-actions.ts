"use server";

import { revalidatePath } from "next/cache";
import {
  isAuthenticationError,
  requireUser,
  type Actor,
} from "@/lib/authorization";
import type { ProjectTimelineView } from "../timeline-domain";
import { updateProjectTimelineSchema } from "../timeline-schemas";
import {
  TimelineQueryError,
  type TimelineQueryErrorCode,
  upsertProjectTimeline,
} from "./timeline-queries";

export type TimelineActionErrorCode =
  | "UNAUTHENTICATED"
  | "VALIDATION"
  | "PROJECT_NOT_FOUND"
  | "FORBIDDEN"
  | "UNKNOWN";

export type TimelineActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; code: TimelineActionErrorCode; message: string };

function messageFor(code: TimelineQueryErrorCode): string {
  switch (code) {
    case "PROJECT_NOT_FOUND":
      return "项目不存在或已被删除";
    case "FORBIDDEN":
      return "仅项目负责人可修改 Timeline 设置";
  }
}

function revalidateTimelinePaths(projectId: string) {
  try {
    revalidatePath(`/projects/${projectId}/timeline`);
    revalidatePath("/todos");
  } catch {
    // 变更已落库，缓存失效异常不影响返回结果（并兼容单测环境）。
  }
}

async function resolveActor(): Promise<
  | { ok: true; actor: Actor }
  | { ok: false; result: TimelineActionResult<never> }
> {
  try {
    const actor = await requireUser();
    return { ok: true, actor };
  } catch (error) {
    if (isAuthenticationError(error)) {
      return {
        ok: false,
        result: { ok: false, code: "UNAUTHENTICATED", message: "请先登录" },
      };
    }
    return {
      ok: false,
      result: {
        ok: false,
        code: "UNKNOWN",
        message: "操作失败，请稍后重试",
      },
    };
  }
}

export async function updateProjectTimelineAction(
  input: unknown,
): Promise<TimelineActionResult<ProjectTimelineView>> {
  const authResult = await resolveActor();
  if (!authResult.ok) return authResult.result;

  const parsed = updateProjectTimelineSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION",
      message: parsed.error.issues[0]?.message ?? "输入不合法",
    };
  }

  try {
    const data = await upsertProjectTimeline(authResult.actor, parsed.data);
    revalidateTimelinePaths(parsed.data.projectId);
    return { ok: true, data };
  } catch (error) {
    if (error instanceof TimelineQueryError) {
      return {
        ok: false,
        code: error.code,
        message: messageFor(error.code),
      };
    }
    return {
      ok: false,
      code: "UNKNOWN",
      message: "操作失败，请稍后重试",
    };
  }
}
