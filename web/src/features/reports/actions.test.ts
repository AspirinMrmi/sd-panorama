import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Actor } from "@/lib/authorization";

const mockRequireUser = vi.hoisted(() => vi.fn());
const mockAssertSupervisor = vi.hoisted(() => vi.fn());
const mockBuildInput = vi.hoisted(() => vi.fn());
const mockBuildPrompt = vi.hoisted(() => vi.fn());
const mockCallDeepSeek = vi.hoisted(() => vi.fn());

vi.mock("@/lib/authorization", () => ({
  requireUser: mockRequireUser,
  assertSupervisor: mockAssertSupervisor,
  isAuthenticationError: (error: unknown) =>
    error instanceof Error && error.name === "AuthenticationError",
}));

vi.mock("./server/report-queries", () => ({
  buildWeeklyReportInput: mockBuildInput,
  buildWeeklyReportPrompt: mockBuildPrompt,
  SYSTEM_PROMPT: "system-prompt",
}));

vi.mock("./server/llm", () => ({
  callDeepSeek: mockCallDeepSeek,
  LlmError: class LlmError extends Error {
    code = "LLM_FAILED";
  },
}));

import { generateWeeklyReportAction } from "./actions";

const supervisor: Actor = {
  id: "sup-1",
  name: "李主管",
  role: "SUPERVISOR",
  teamId: "t1",
};
const member: Actor = { ...supervisor, role: "MEMBER" };

beforeEach(() => {
  mockRequireUser.mockReset();
  mockAssertSupervisor.mockReset();
  mockBuildInput.mockReset();
  mockBuildPrompt.mockReset();
  mockCallDeepSeek.mockReset();
});

describe("generateWeeklyReportAction", () => {
  it("returns the generated report for a supervisor", async () => {
    mockRequireUser.mockResolvedValue(supervisor);
    mockBuildInput.mockResolvedValue({
      weekLabel: "2026-07-20 ~ 2026-07-26",
      hasSubordinates: true,
    });
    mockBuildPrompt.mockReturnValue("user-prompt");
    mockCallDeepSeek.mockResolvedValue("本周周报内容");

    const result = await generateWeeklyReportAction();

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.report).toBe("本周周报内容");
      expect(result.weekLabel).toBe("2026-07-20 ~ 2026-07-26");
    }
    expect(mockAssertSupervisor).toHaveBeenCalledWith(supervisor);
    expect(mockCallDeepSeek).toHaveBeenCalledWith(
      "system-prompt",
      "user-prompt",
      expect.objectContaining({ signal: expect.anything() }),
    );
  });

  it("forbids a non-supervisor", async () => {
    mockRequireUser.mockResolvedValue(member);
    mockAssertSupervisor.mockImplementation(() => {
      throw { code: "FORBIDDEN" };
    });

    const result = await generateWeeklyReportAction();

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("FORBIDDEN");
  });

  it("requires an authenticated user", async () => {
    mockRequireUser.mockRejectedValue({ code: "UNAUTHENTICATED" });

    const result = await generateWeeklyReportAction();

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("UNAUTHENTICATED");
  });

  it("maps a DeepSeek failure to LLM_FAILED", async () => {
    mockRequireUser.mockResolvedValue(supervisor);
    mockBuildInput.mockResolvedValue({
      weekLabel: "2026-07-20 ~ 2026-07-26",
      hasSubordinates: true,
    });
    mockBuildPrompt.mockReturnValue("user-prompt");
    mockCallDeepSeek.mockRejectedValue({ code: "LLM_FAILED" });

    const result = await generateWeeklyReportAction();

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("LLM_FAILED");
  });
});
