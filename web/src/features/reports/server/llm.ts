const DEEPSEEK_BASE_URL =
  process.env.DEEPSEEK_BASE_URL ?? "https://api.deepseek.com";
const DEEPSEEK_MODEL = process.env.DEEPSEEK_MODEL ?? "deepseek-chat";

export class LlmError extends Error {
  readonly code = "LLM_FAILED";

  constructor(message = "周报生成失败，请稍后重试") {
    super(message);
    this.name = "LlmError";
  }
}

type DeepSeekMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

type DeepSeekResponse = {
  choices?: Array<{ message?: { content?: string | null } }>;
};

/**
 * 调用 DeepSeek 聊天补全接口生成文本。
 * 仅在服务端调用；apiKey 每次读取 process.env，便于运行期注入。
 */
export async function callDeepSeek(
  systemPrompt: string,
  userPrompt: string,
  options: { signal?: AbortSignal } = {},
): Promise<string> {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) {
    throw new LlmError("未配置 DEEPSEEK_API_KEY，无法生成周报");
  }

  const messages: DeepSeekMessage[] = [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ];

  let response: Response;
  try {
    response = await fetch(`${DEEPSEEK_BASE_URL}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: DEEPSEEK_MODEL,
        messages,
        temperature: 0.3,
        stream: false,
      }),
      signal: options.signal,
    });
  } catch {
    throw new LlmError("调用大模型超时或网络异常，请稍后重试");
  }

  if (!response.ok) {
    throw new LlmError(`大模型返回错误状态 ${response.status}`);
  }

  let data: DeepSeekResponse;
  try {
    data = (await response.json()) as DeepSeekResponse;
  } catch {
    throw new LlmError("大模型返回内容无法解析");
  }

  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new LlmError("大模型返回内容为空");
  }

  return content;
}
