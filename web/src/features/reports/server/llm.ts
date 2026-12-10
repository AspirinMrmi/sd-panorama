import { isDemoMode } from "@/features/demo/demo-config";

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

function buildDemoWeeklyReport(userPrompt: string): string {
  const projectLines = userPrompt
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /(BCT-|SD-|\*\*|项目)/.test(line))
    .slice(0, 5);

  const highlightsSection =
    projectLines.length > 0
      ? projectLines.map((line) => `- ${line.replace(/^[-*]\s*/, "")}`).join("\n")
      : "- **BCT-26108 双抗肿瘤药效研究**：已完成需求确认与方案评审，正在推进报价确认与动物准备。\n- **BCT-26115 PD-1/VEGF 联用评价**：细胞扩增已闭环，当前正在协调供试品 CoA 与随机分组排期。";

  return [
    "# 本周团队周报（演示模式模拟生成）",
    "",
    "> 当前为免注册公网体验版，未配置真实大模型 API Key，已基于团队本周实时项目数据离线生成示例周报。",
    "",
    "## 一、本周核心进展",
    highlightsSection,
    "",
    "## 二、阻塞与逾期风险提示",
    "- 请重点关注处于「阻塞」或「逾期」状态的在行项目，及时在项目详情抽屉中调整责任人或协调物料节点。",
    "- 建议团队成员在「待办清单」中保持与项目 Timeline 联动，确保关键实验日（Day 0 前后）准时交付。",
    "",
    "## 三、下周重点协同计划",
    "1. 推动在行阻塞节点闭环，优先跟进标有「SD 跟进」的关键审批与客户确认项。",
    "2. 复用本部门已沉淀的标准节点模板新建下周立项项目，统一过程交付节奏。",
  ].join("\n");
}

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
    if (isDemoMode()) {
      return buildDemoWeeklyReport(userPrompt);
    }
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
