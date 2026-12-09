import {
  addDaysYmd,
  getMondayOfWeek,
  getWeekdayOfYmd,
  isValidYmd,
  type TodoProjectOption,
  type TodoView,
} from "@/features/todos/todo-domain";

export type TimelineDateFormat = "dash" | "dot";

export type TimelineFillMode = "forward" | "both";

export type TimelineRowMetaEntry = {
  group: string;
  note: string;
};

/** Keys follow `"${weekIdx}-${rowIdx}"`. */
export type TimelineRowMeta = Record<string, TimelineRowMetaEntry>;

export type TimelineCustomHoliday = {
  date: string;
  cn: string;
  en: string;
};

export type ProjectTimelineView = {
  projectId: string;
  anchorWeekIdx: number;
  anchorDayIdx: number;
  anchorDate: string;
  fillMode: TimelineFillMode;
  weeksCount: number;
  rowsPerWeek: number;
  day0Date: string | null;
  minNegativeDay: number | null;
  dateFormat: TimelineDateFormat;
  rowMeta: TimelineRowMeta;
  customHolidays: TimelineCustomHoliday[];
};

export type TimelineProjectSummary = {
  id: string;
  code: string;
  name: string;
  customer: string;
  ownerId: string;
  ownerName: string;
};

export type ProjectTimelinePageData = {
  todayYmd: string;
  project: TimelineProjectSummary;
  canEdit: boolean;
  timeline: ProjectTimelineView;
  todos: TodoView[];
  projectOptions: TodoProjectOption[];
};

export const TIMELINE_MIN_WEEKS = 1;
export const TIMELINE_MAX_WEEKS = 53;
export const TIMELINE_MIN_ROWS = 1;
export const TIMELINE_MAX_ROWS = 10;

export const TIMELINE_PERIOD_PRESETS = [
  { label: "1个月 (6周)", weeks: 6 },
  { label: "3个月 (14周)", weeks: 14 },
  { label: "6个月 (27周)", weeks: 27 },
  { label: "1年 (53周)", weeks: 53 },
] as const;

export const TIMELINE_WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

const MS_PER_DAY = 86_400_000;
const MAX_DAY_OFFSET = 3650;
const ROW_META_KEY_PATTERN = /^\d+-\d+$/;
const MAX_ROW_META_KEYS = 600;
const MAX_CUSTOM_HOLIDAYS = 100;

function ymdToUtcMs(ymd: string): number {
  if (!isValidYmd(ymd)) {
    throw new Error(`Invalid YMD date: ${ymd}`);
  }
  const [yearStr, monthStr, dayStr] = ymd.split("-");
  return Date.UTC(Number(yearStr), Number(monthStr) - 1, Number(dayStr));
}

/**
 * 返回 `todayYmd` 所在月份 1 号所在周的周一（YYYY-MM-DD）。
 */
export function getDefaultTimelineAnchorDate(todayYmd: string): string {
  if (!isValidYmd(todayYmd)) {
    throw new Error(`Invalid YMD date: ${todayYmd}`);
  }
  return getMondayOfWeek(`${todayYmd.slice(0, 7)}-01`);
}

export function createDefaultTimelineView(
  projectId: string,
  todayYmd: string,
): ProjectTimelineView {
  return {
    projectId,
    anchorWeekIdx: 0,
    anchorDayIdx: 0,
    anchorDate: getDefaultTimelineAnchorDate(todayYmd),
    fillMode: "forward",
    weeksCount: 6,
    rowsPerWeek: 2,
    day0Date: null,
    minNegativeDay: null,
    dateFormat: "dash",
    rowMeta: {},
    customHolidays: [],
  };
}

/**
 * 纯 UTC 天数差：`a - b`（单位：天）。
 */
export function diffDaysYmd(a: string, b: string): number {
  return Math.round((ymdToUtcMs(a) - ymdToUtcMs(b)) / MS_PER_DAY);
}

/**
 * 返回 `ymd` 在周一为起点（0=Monday .. 6=Sunday）中的列索引。
 */
export function getTimelineWeekdayIndex(ymd: string): number {
  return (getWeekdayOfYmd(ymd) + 6) % 7;
}

/**
 * 根据锚点与填充模式计算指定周/列对应的日期；`forward` 模式下锚点之前的格返回 `null`。
 */
export function computeTimelineCellDate(
  tl: Pick<
    ProjectTimelineView,
    "anchorWeekIdx" | "anchorDayIdx" | "anchorDate" | "fillMode"
  >,
  weekIdx: number,
  dayIdx: number,
): string | null {
  if (!tl.anchorDate || !isValidYmd(tl.anchorDate)) {
    return null;
  }
  const alignedAnchorDayIdx = getTimelineWeekdayIndex(tl.anchorDate);
  const anchorLinear = tl.anchorWeekIdx * 7 + alignedAnchorDayIdx;
  const currentLinear = weekIdx * 7 + dayIdx;
  const delta = currentLinear - anchorLinear;
  if (tl.fillMode !== "both" && delta < 0) {
    return null;
  }
  return addDaysYmd(tl.anchorDate, delta);
}

/**
 * 计算 `cellDate` 相对 `day0Date` 的实验日偏移；若早于 `minNegativeDay` 则返回 `null`。
 */
export function computeDayOffset(
  day0Date: string | null,
  cellDate: string | null,
  minNegativeDay?: number | null,
): { offset: number; text: string } | null {
  if (
    !day0Date ||
    !cellDate ||
    !isValidYmd(day0Date) ||
    !isValidYmd(cellDate)
  ) {
    return null;
  }
  const offset = diffDaysYmd(cellDate, day0Date);
  if (
    minNegativeDay !== null &&
    minNegativeDay !== undefined &&
    offset < minNegativeDay
  ) {
    return null;
  }
  return {
    offset,
    text: `Day ${offset}`,
  };
}

/**
 * 解析内联 Day 输入（如 `"0"`, `"day0"`, `"Day 0"`, `"-5"`, `"day-5"`, `"Day 3"`, `"+2"`）。
 * 拒绝非整数或绝对值大于 3650 的值。
 */
export function parseDayInput(raw: string): number | null {
  const cleaned = raw.trim().replace(/^day\s*/i, "");
  if (!/^[-+]?\d+$/.test(cleaned)) {
    return null;
  }
  const num = Number.parseInt(cleaned, 10);
  if (!Number.isSafeInteger(num) || Math.abs(num) > MAX_DAY_OFFSET) {
    return null;
  }
  return num === 0 ? 0 : num;
}

export function formatTimelineDate(
  ymd: string | null,
  format: TimelineDateFormat,
): string {
  if (!ymd) return "";
  return format === "dot" ? ymd.replace(/-/g, ".") : ymd;
}

export function parseRowMeta(raw: unknown): TimelineRowMeta {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  const result: TimelineRowMeta = {};
  let count = 0;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= MAX_ROW_META_KEYS) break;
    if (!ROW_META_KEY_PATTERN.test(key)) continue;
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const record = value as Record<string, unknown>;
    const group =
      typeof record.group === "string" ? record.group.trim().slice(0, 40) : "";
    const note =
      typeof record.note === "string" ? record.note.trim().slice(0, 120) : "";
    if (!group && !note) continue;
    result[key] = { group, note };
    count += 1;
  }
  return result;
}

export function parseCustomHolidays(raw: unknown): TimelineCustomHoliday[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const result: TimelineCustomHoliday[] = [];
  for (const item of raw) {
    if (result.length >= MAX_CUSTOM_HOLIDAYS) break;
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const record = item as Record<string, unknown>;
    if (typeof record.date !== "string" || !isValidYmd(record.date)) continue;
    if (typeof record.cn !== "string" || typeof record.en !== "string") continue;
    const cn = record.cn.trim().slice(0, 40);
    const en = record.en.trim().slice(0, 60);
    if (!cn || !en) continue;
    result.push({ date: record.date, cn, en });
  }
  return result;
}
