import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import type { TodoTitleRun } from "./todo-title-rich";

export type { TodoTitleRun };

export type TodoStatus = "IN_PROGRESS" | "COMPLETED";

export type TodoPriority = "HIGH" | "MEDIUM" | "LOW";

export type TodoProjectOption = {
  id: string;
  code: string;
  name: string;
  day0Date: string | null;
};

export type TodoView = {
  id: string;
  title: string;
  titleRuns: TodoTitleRun[] | null;
  notes: string | null;
  status: TodoStatus;
  priority: TodoPriority | null;
  dueDate: string | null;
  rolledFrom: string | null;
  completedAt: string | null;
  sortOrder: number | null;
  projectId: string | null;
  projectCode: string | null;
  projectName: string | null;
  projectDay0Date: string | null;
  timelineRow: number | null;
  createdAt: string;
};

export type MonthGridCell = {
  ymd: string;
  inMonth: boolean;
  dayOfMonth: number;
  monthNumber: number;
  isWeekend: boolean;
};

export const DEFAULT_TEAM_TIMEZONE = "Asia/Shanghai";

const YMD_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const WEEKDAYS_CN = [
  "周日",
  "周一",
  "周二",
  "周三",
  "周四",
  "周五",
  "周六",
] as const;

const PRIORITY_WEIGHT: Record<TodoPriority, number> = {
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

function parseYmdParts(ymd: string): {
  year: number;
  month: number;
  day: number;
} {
  if (!isValidYmd(ymd)) {
    throw new Error(`Invalid YMD date: ${ymd}`);
  }
  const [yearStr, monthStr, dayStr] = ymd.split("-");
  return {
    year: Number(yearStr),
    month: Number(monthStr),
    day: Number(dayStr),
  };
}

function formatUtcYmd(date: Date): string {
  const year = String(date.getUTCFullYear()).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function compareStringAsc(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * 校验字符串是否为合法的公历 YYYY-MM-DD 日期（拒绝如 2026-02-30）。
 */
export function isValidYmd(value: string): boolean {
  if (!YMD_PATTERN.test(value)) return false;

  const [yearStr, monthStr, dayStr] = value.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (month < 1 || month > 12 || day < 1 || day > 31) return false;

  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCFullYear(year);

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * 按指定时区获取当前日期的 YYYY-MM-DD 字符串，默认 Asia/Shanghai。
 */
export function getTodayYmd(
  now: Date = new Date(),
  timeZone: string = DEFAULT_TEAM_TIMEZONE,
): string {
  const tzDate = new TZDate(now.getTime(), timeZone);
  return format(tzDate, "yyyy-MM-dd");
}

/**
 * 纯 UTC 日期加减天数，避免本地时区与夏令时偏移。
 */
export function addDaysYmd(ymd: string, delta: number): string {
  const { year, month, day } = parseYmdParts(ymd);
  const date = new Date(Date.UTC(year, month - 1, day + delta));
  return formatUtcYmd(date);
}

/**
 * 返回 YYYY-MM-DD 对应的星期序号（0=周日 .. 6=周六）。
 */
export function getWeekdayOfYmd(ymd: string): number {
  const { year, month, day } = parseYmdParts(ymd);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCDay();
}

export function formatWeekdayCn(ymd: string): string {
  return WEEKDAYS_CN[getWeekdayOfYmd(ymd)];
}

export function formatMonthDayCn(ymd: string): string {
  const { month, day } = parseYmdParts(ymd);
  return `${month}月${day}日`;
}

export function formatReadableDateCn(ymd: string): string {
  const { year, month, day } = parseYmdParts(ymd);
  return `${year}年${month}月${day}日 ${formatWeekdayCn(ymd)}`;
}

/**
 * 获取当日或之后最近的工作日（周一–周五返回自身，周六+2、周日+1 至下周一）。
 */
export function nextWorkdayOnOrAfter(ymd: string): string {
  const weekday = getWeekdayOfYmd(ymd);
  if (weekday === 6) return addDaysYmd(ymd, 2);
  if (weekday === 0) return addDaysYmd(ymd, 1);
  return ymd;
}

/**
 * 获取日期所在周的周一（周一起始）。
 */
export function getMondayOfWeek(ymd: string): string {
  const weekday = getWeekdayOfYmd(ymd);
  const offset = weekday === 0 ? -6 : 1 - weekday;
  return addDaysYmd(ymd, offset);
}

/**
 * 生成周一起始的 7 列月视图网格，按 5 或 6 周完整覆盖当月。
 */
export function getMonthGridDates(
  year: number,
  monthIndex: number,
): MonthGridCell[] {
  const firstOfMonth = new Date(Date.UTC(year, monthIndex, 1));
  const normalizedYear = firstOfMonth.getUTCFullYear();
  const normalizedMonth = firstOfMonth.getUTCMonth();
  const firstDow = firstOfMonth.getUTCDay();
  const offsetFromMonday = firstDow === 0 ? 6 : firstDow - 1;
  const daysInMonth = new Date(
    Date.UTC(normalizedYear, normalizedMonth + 1, 0),
  ).getUTCDate();
  const weeksCount = Math.max(
    5,
    Math.ceil((offsetFromMonday + daysInMonth) / 7),
  );
  const cellCount = weeksCount * 7;

  const cells: MonthGridCell[] = [];
  for (let i = 0; i < cellCount; i++) {
    const cellDate = new Date(
      Date.UTC(normalizedYear, normalizedMonth, 1 - offsetFromMonday + i),
    );
    const dow = cellDate.getUTCDay();
    cells.push({
      ymd: formatUtcYmd(cellDate),
      inMonth:
        cellDate.getUTCFullYear() === normalizedYear &&
        cellDate.getUTCMonth() === normalizedMonth,
      dayOfMonth: cellDate.getUTCDate(),
      monthNumber: cellDate.getUTCMonth() + 1,
      isWeekend: dow === 0 || dow === 6,
    });
  }

  return cells;
}

/**
 * 仅保留月视图中的周一至周五；若整周在当月无任何工作日则裁掉该行。
 */
export function filterMonthGridWeekdays(
  cells: MonthGridCell[],
): MonthGridCell[] {
  const result: MonthGridCell[] = [];
  for (let i = 0; i < cells.length; i += 7) {
    const weekdays = cells.slice(i, i + 7).filter((cell) => !cell.isWeekend);
    if (weekdays.some((cell) => cell.inMonth)) {
      result.push(...weekdays);
    }
  }
  return result;
}

/**
 * 已完成任务置顶；组内支持手动 sortOrder 排序，未手动排序的新完成项置顶、新进行中项排在已排序项之后，再按默认规则排序。
 */
export function sortTasksCompletedFirst<
  T extends Pick<
    TodoView,
    "status" | "completedAt" | "priority" | "createdAt"
  > & { sortOrder?: number | null },
>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const aDone = a.status === "COMPLETED" ? 1 : 0;
    const bDone = b.status === "COMPLETED" ? 1 : 0;
    if (aDone !== bDone) return bDone - aDone;

    const aOrder = a.sortOrder ?? null;
    const bOrder = b.sortOrder ?? null;

    if (aDone === 1 && bDone === 1) {
      if (aOrder === null && bOrder !== null) return -1;
      if (aOrder !== null && bOrder === null) return 1;
      if (aOrder !== null && bOrder !== null && aOrder !== bOrder) {
        return aOrder - bOrder;
      }

      const completedOrder = compareStringAsc(
        b.completedAt ?? "",
        a.completedAt ?? "",
      );
      if (completedOrder !== 0) return completedOrder;
      return compareStringAsc(a.createdAt, b.createdAt);
    }

    if (aOrder !== null && bOrder === null) return -1;
    if (aOrder === null && bOrder !== null) return 1;
    if (aOrder !== null && bOrder !== null && aOrder !== bOrder) {
      return aOrder - bOrder;
    }

    const aWeight = a.priority ? PRIORITY_WEIGHT[a.priority] : 0;
    const bWeight = b.priority ? PRIORITY_WEIGHT[b.priority] : 0;
    if (aWeight !== bWeight) return bWeight - aWeight;

    return compareStringAsc(a.createdAt, b.createdAt);
  });
}

/**
 * 判断今日是否至少有一项待办且已全部完成。
 */
export function isTodayAllCompleted(
  todos: ReadonlyArray<Pick<TodoView, "dueDate" | "status">>,
  todayYmd: string,
): boolean {
  const todayTodos = todos.filter((todo) => todo.dueDate === todayYmd);
  return (
    todayTodos.length > 0 &&
    todayTodos.every((todo) => todo.status === "COMPLETED")
  );
}
