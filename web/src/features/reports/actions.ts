"use server";

import {
  assertSupervisor,
  requireUser,
  type Actor,
} from "@/lib/authorization";
import { callDeepSeek, LlmError } from "./server/llm";
import {
  buildWeeklyReportInput,
  buildWeeklyReportPrompt,
  SYSTEM_PROMPT,
} from "./server/report-queries";

export type GenerateWeeklyReportErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "LLM_FAILED"
  | "SAVE_FAILED";

export type GenerateWeeklyReportResult =
  | {
      ok: true;
      report: string;
      weekLabel: string;
      generatedAt: string;
    }
  | { ok: false; code: GenerateWeeklyReportErrorCode; message: string };

export type GenerateWeeklyReportAction =
  () => Promise<GenerateWeeklyReportResult>;

const errorMessages: Record<GenerateWeeklyReportErrorCode, string> = {
  UNAUTHENTICATED: "登录状态已失效，请重新登录",
  FORBIDDEN: "仅团队主管可生成本周周报",
  LLM_FAILED: "周报生成失败，请稍后重试",
  SAVE_FAILED: "周报生成失败，请稍后重试",
};

function errorCode(error: unknown): GenerateWeeklyReportErrorCode {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code: unknown }).code === "string" &&
    (error as { code: string }).code in errorMessages
  ) {
    return (error as { code: GenerateWeeklyReportErrorCode }).code;
  }
  if (error instanceof LlmError) return "LLM_FAILED";
  return "SAVE_FAILED";
}

export const generateWeeklyReportAction: GenerateWeeklyReportAction =
  async () => {
    try {
      const actor: Actor = await requireUser();
      assertSupervisor(actor);

      const now = new Date();
      const input = await buildWeeklyReportInput(actor, now);
      const userPrompt = buildWeeklyReportPrompt(input);
      const report = await callDeepSeek(SYSTEM_PROMPT, userPrompt, {
        signal: AbortSignal.timeout(30_000),
      });

      return {
        ok: true,
        report,
        weekLabel: input.weekLabel,
        generatedAt: now.toISOString(),
      };
    } catch (error) {
      const code = errorCode(error);
      return { ok: false, code, message: errorMessages[code] };
    }
  };
