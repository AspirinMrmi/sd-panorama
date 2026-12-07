export const TODO_TITLE_MAX_LENGTH = 80;

export const TODO_TITLE_COLORS = [
  "red",
  "orange",
  "green",
  "blue",
  "purple",
  "gray",
] as const;

export const TODO_TITLE_BGS = [
  "yellow",
  "red",
  "green",
  "blue",
  "purple",
  "gray",
] as const;

export type TodoTitleColor = (typeof TODO_TITLE_COLORS)[number];
export type TodoTitleBg = (typeof TODO_TITLE_BGS)[number];

export const TODO_TITLE_COLOR_OPTIONS: ReadonlyArray<{
  value: TodoTitleColor;
  label: string;
}> = [
  { value: "red", label: "红色" },
  { value: "orange", label: "橙色" },
  { value: "green", label: "绿色" },
  { value: "blue", label: "蓝色" },
  { value: "purple", label: "紫色" },
  { value: "gray", label: "灰色" },
];

export const TODO_TITLE_BG_OPTIONS: ReadonlyArray<{
  value: TodoTitleBg;
  label: string;
}> = [
  { value: "yellow", label: "黄色" },
  { value: "red", label: "红色" },
  { value: "green", label: "绿色" },
  { value: "blue", label: "蓝色" },
  { value: "purple", label: "紫色" },
  { value: "gray", label: "灰色" },
];

export type TodoTitleRun = {
  text: string;
  bold?: true;
  italic?: true;
  underline?: true;
  strike?: true;
  color?: TodoTitleColor;
  bg?: TodoTitleBg;
};

export type TodoTitleRunInput = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  bg?: string;
};

type TiptapMark =
  | { type: "bold" | "italic" | "underline" | "strike" }
  | { type: "todoColor"; attrs: { color: TodoTitleColor } }
  | { type: "todoBg"; attrs: { bg: TodoTitleBg } };

type TiptapTextNode = {
  type: "text";
  text: string;
  marks?: TiptapMark[];
};

export type TiptapTitleDoc = {
  type: "doc";
  content: Array<{
    type: "paragraph";
    content?: TiptapTextNode[];
  }>;
};

const COLOR_SET: ReadonlySet<string> = new Set(TODO_TITLE_COLORS);
const BG_SET: ReadonlySet<string> = new Set(TODO_TITLE_BGS);

export function isTodoTitleColor(value: unknown): value is TodoTitleColor {
  return typeof value === "string" && COLOR_SET.has(value);
}

export function isTodoTitleBg(value: unknown): value is TodoTitleBg {
  return typeof value === "string" && BG_SET.has(value);
}

export function hasRunFormatting(run: TodoTitleRun): boolean {
  return Boolean(
    run.bold || run.italic || run.underline || run.strike || run.color || run.bg,
  );
}

export function runsToPlainText(runs: readonly TodoTitleRun[]): string {
  return runs.map((run) => run.text).join("");
}

function sameRunFormatting(a: TodoTitleRun, b: TodoTitleRun): boolean {
  return (
    a.bold === b.bold &&
    a.italic === b.italic &&
    a.underline === b.underline &&
    a.strike === b.strike &&
    a.color === b.color &&
    a.bg === b.bg
  );
}

function buildCleanRun(
  text: string,
  source: Omit<TodoTitleRunInput, "text">,
): TodoTitleRun {
  const run: TodoTitleRun = { text };
  if (source.bold) run.bold = true;
  if (source.italic) run.italic = true;
  if (source.underline) run.underline = true;
  if (source.strike) run.strike = true;
  if (isTodoTitleColor(source.color)) run.color = source.color;
  if (isTodoTitleBg(source.bg)) run.bg = source.bg;
  return run;
}

/**
 * 规范化富文本标题片段：折叠换行、修剪首尾空白、合并相邻同样式片段，并在无格式时降级为 null。
 */
export function normalizeTodoTitleRuns(
  runs: ReadonlyArray<TodoTitleRunInput>,
): { title: string; titleRuns: TodoTitleRun[] | null } {
  const cleaned: TodoTitleRun[] = [];
  for (const item of runs) {
    const text = item.text.replace(/\r?\n+/g, " ");
    if (!text) continue;
    cleaned.push(buildCleanRun(text, item));
  }

  while (cleaned.length > 0) {
    const trimmedStart = cleaned[0].text.replace(/^\s+/, "");
    if (!trimmedStart) {
      cleaned.shift();
      continue;
    }
    if (trimmedStart !== cleaned[0].text) {
      cleaned[0] = { ...cleaned[0], text: trimmedStart };
    }
    break;
  }

  while (cleaned.length > 0) {
    const lastIndex = cleaned.length - 1;
    const trimmedEnd = cleaned[lastIndex].text.replace(/\s+$/, "");
    if (!trimmedEnd) {
      cleaned.pop();
      continue;
    }
    if (trimmedEnd !== cleaned[lastIndex].text) {
      cleaned[lastIndex] = { ...cleaned[lastIndex], text: trimmedEnd };
    }
    break;
  }

  const merged: TodoTitleRun[] = [];
  for (const run of cleaned) {
    const prev = merged[merged.length - 1];
    if (prev && sameRunFormatting(prev, run)) {
      prev.text += run.text;
    } else {
      merged.push({ ...run });
    }
  }

  const title = runsToPlainText(merged);
  if (merged.length === 0 || !merged.some(hasRunFormatting)) {
    return { title, titleRuns: null };
  }
  return { title, titleRuns: merged };
}

/**
 * 安全读取数据库 Json? 存储的 titleRuns；结构异常或无样式时返回 null。
 */
export function parseStoredTitleRuns(raw: unknown): TodoTitleRun[] | null {
  if (!Array.isArray(raw)) return null;

  const inputs: TodoTitleRunInput[] = [];
  for (const entry of raw) {
    if (typeof entry !== "object" || entry === null) return null;
    const record = entry as Record<string, unknown>;
    if (typeof record.text !== "string") return null;

    inputs.push({
      text: record.text,
      bold: record.bold === true,
      italic: record.italic === true,
      underline: record.underline === true,
      strike: record.strike === true,
      color: typeof record.color === "string" ? record.color : undefined,
      bg: typeof record.bg === "string" ? record.bg : undefined,
    });
  }

  return normalizeTodoTitleRuns(inputs).titleRuns;
}

/**
 * 将 title / titleRuns 转为 Tiptap 单行文档 JSON。空内容时省略 paragraph.content。
 */
export function titleRunsToTiptapDoc(
  title: string,
  titleRuns: TodoTitleRun[] | null,
): TiptapTitleDoc {
  const source: TodoTitleRun[] =
    titleRuns && titleRuns.length > 0
      ? titleRuns
      : title
        ? [{ text: title }]
        : [];

  const nodes: TiptapTextNode[] = [];
  for (const run of source) {
    if (!run.text) continue;
    const marks: TiptapMark[] = [];
    if (run.bold) marks.push({ type: "bold" });
    if (run.italic) marks.push({ type: "italic" });
    if (run.underline) marks.push({ type: "underline" });
    if (run.strike) marks.push({ type: "strike" });
    if (run.color) marks.push({ type: "todoColor", attrs: { color: run.color } });
    if (run.bg) marks.push({ type: "todoBg", attrs: { bg: run.bg } });

    nodes.push(
      marks.length > 0
        ? { type: "text", text: run.text, marks }
        : { type: "text", text: run.text },
    );
  }

  return {
    type: "doc",
    content: [
      nodes.length > 0
        ? { type: "paragraph", content: nodes }
        : { type: "paragraph" },
    ],
  };
}

function parseTiptapNodeMarks(marksRaw: unknown): Omit<TodoTitleRunInput, "text"> {
  const result: Omit<TodoTitleRunInput, "text"> = {};
  if (!Array.isArray(marksRaw)) return result;

  for (const mark of marksRaw) {
    if (typeof mark !== "object" || mark === null) continue;
    const record = mark as { type?: unknown; attrs?: Record<string, unknown> };
    switch (record.type) {
      case "bold":
        result.bold = true;
        break;
      case "italic":
        result.italic = true;
        break;
      case "underline":
        result.underline = true;
        break;
      case "strike":
        result.strike = true;
        break;
      case "todoColor":
        if (isTodoTitleColor(record.attrs?.color)) {
          result.color = record.attrs.color;
        }
        break;
      case "todoBg":
        if (isTodoTitleBg(record.attrs?.bg)) {
          result.bg = record.attrs.bg;
        }
        break;
    }
  }

  return result;
}

/**
 * 将 Tiptap editor.getJSON() 解析并规范化为纯文本 title 与结构化 titleRuns。
 */
export function tiptapDocToTodoTitle(doc: unknown): {
  title: string;
  titleRuns: TodoTitleRun[] | null;
} {
  if (typeof doc !== "object" || doc === null) {
    return { title: "", titleRuns: null };
  }

  const blocks = Array.isArray((doc as { content?: unknown }).content)
    ? ((doc as { content: unknown[] }).content)
    : [];

  const rawRuns: TodoTitleRunInput[] = [];
  for (const block of blocks) {
    if (typeof block !== "object" || block === null) continue;
    const children = Array.isArray((block as { content?: unknown }).content)
      ? ((block as { content: unknown[] }).content)
      : [];

    const blockRuns: TodoTitleRunInput[] = [];
    for (const child of children) {
      if (typeof child !== "object" || child === null) continue;
      const node = child as {
        type?: unknown;
        text?: unknown;
        marks?: unknown;
      };
      if (node.type === "hardBreak") {
        blockRuns.push({ text: " " });
      } else if (node.type === "text" && typeof node.text === "string") {
        blockRuns.push({
          text: node.text,
          ...parseTiptapNodeMarks(node.marks),
        });
      }
    }

    if (blockRuns.length > 0) {
      if (rawRuns.length > 0) {
        rawRuns.push({ text: " " });
      }
      rawRuns.push(...blockRuns);
    }
  }

  return normalizeTodoTitleRuns(rawRuns);
}
