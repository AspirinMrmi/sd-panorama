import { describe, it, expect, vi, afterEach } from "vitest";
import { callDeepSeek, LlmError } from "./llm";

afterEach(() => {
  vi.unstubAllGlobals();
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

  it("throws LlmError when API key is missing", async () => {
    delete process.env.DEEPSEEK_API_KEY;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => ({}) })),
    );
    await expect(callDeepSeek("sys", "user")).rejects.toBeInstanceOf(LlmError);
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
