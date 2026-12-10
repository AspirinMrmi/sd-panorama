import { describe, it, expect, vi, afterEach } from "vitest";
import { callDeepSeek, LlmError } from "./llm";

const originalDemoMode = process.env.DEMO_MODE;
const originalApiKey = process.env.DEEPSEEK_API_KEY;

afterEach(() => {
  vi.unstubAllGlobals();
  if (originalDemoMode === undefined) delete process.env.DEMO_MODE;
  else process.env.DEMO_MODE = originalDemoMode;
  if (originalApiKey === undefined) delete process.env.DEEPSEEK_API_KEY;
  else process.env.DEEPSEEK_API_KEY = originalApiKey;
});

describe("callDeepSeek", () => {
  it("posts to chat/completions and returns trimmed content", async () => {
    process.env.DEEPSEEK_API_KEY = "sk-test";
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: "  本周周报  " } }] }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await callDeepSeek("sys", "user");

    expect(result).toBe("本周周报");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.deepseek.com/chat/completions");
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer sk-test");
    expect(headers["Content-Type"]).toBe("application/json");
    const body = JSON.parse(init.body as string);
    expect(body.model).toBe("deepseek-chat");
    expect(body.stream).toBe(false);
    expect(body.messages).toEqual([
      { role: "system", content: "sys" },
      { role: "user", content: "user" },
    ]);
  });

  it("throws LlmError when API key is missing outside demo mode", async () => {
    delete process.env.DEEPSEEK_API_KEY;
    delete process.env.DEMO_MODE;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) })),
    );
    await expect(callDeepSeek("sys", "user")).rejects.toBeInstanceOf(LlmError);
  });

  it("returns simulated markdown report when API key is missing in DEMO_MODE", async () => {
    delete process.env.DEEPSEEK_API_KEY;
    process.env.DEMO_MODE = "true";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const report = await callDeepSeek("sys", "- BCT-26108 双抗肿瘤药效研究");

    expect(report).toContain("本周团队周报（演示模式模拟生成）");
    expect(report).toContain("BCT-26108 双抗肿瘤药效研究");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("throws LlmError on non-200 response", async () => {
    process.env.DEEPSEEK_API_KEY = "sk-test";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) })),
    );
    await expect(callDeepSeek("sys", "user")).rejects.toBeInstanceOf(LlmError);
  });

  it("throws LlmError on empty content", async () => {
    process.env.DEEPSEEK_API_KEY = "sk-test";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: "   " } }] }),
      })),
    );
    await expect(callDeepSeek("sys", "user")).rejects.toBeInstanceOf(LlmError);
  });
});
