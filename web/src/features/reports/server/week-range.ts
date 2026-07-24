const TIME_ZONE = process.env.APP_TIMEZONE ?? "Asia/Shanghai";

type ZonedParts = { wallMs: number; weekday: string };

function zonedParts(date: Date): ZonedParts {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const map: Record<string, string> = {};
  for (const part of formatter.formatToParts(date)) {
    if (part.type !== "literal") map[part.type] = part.value;
  }

  const hour = map.hour === "24" ? 0 : Number(map.hour);
  const wallMs = Date.UTC(
    Number(map.year),
    Number(map.month) - 1,
    Number(map.day),
    hour,
    Number(map.minute),
    Number(map.second),
  );

  return { wallMs, weekday: map.weekday };
}

export type WeekRange = { start: Date; end: Date };

/**
 * 当前周区间：周一 00:00 ~ 本周日 24:00（即下周一 00:00），按 APP_TIMEZONE 计算。
 * 团队时区固定为 Asia/Shanghai（无夏令时），以周一为一周起点，周日结束。
 * 数据覆盖完整自然周（周一至周日）；formatWeekLabel 显示的结束日为该周日。
 */
export function getCurrentWeekRange(now: Date = new Date()): WeekRange {
  const { wallMs, weekday } = zonedParts(now);
  const order = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const daysFromMonday = (order.indexOf(weekday) + 6) % 7;
  // wallMs 是「把 now 的墙钟时间当 UTC 编码」的合成值；先对一天取模归零时分秒，
  // 得到当天 00:00 的墙钟，再回退到本周一 00:00。否则区间会带上 now 的当前时刻
  // （如 17:52），导致结束日落到下周一的同一时刻，标签被错算成下周一。
  const dayWallMs = wallMs - (wallMs % 86_400_000);
  const mondayWallMs = dayWallMs - daysFromMonday * 86_400_000;
  const offsetMs = wallMs - now.getTime();
  const start = new Date(mondayWallMs - offsetMs);
  const end = new Date(mondayWallMs + 7 * 86_400_000 - offsetMs);
  return { start, end };
}

function formatInTimeZone(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** 形如 "2026-07-20 ~ 2026-07-26"（闭区间结束日为本周日）。 */
export function formatWeekLabel(range: WeekRange): string {
  // end 是「下周一 00:00（上海时区）」这一排他上界。上海时区下周一 00:00 对应 UTC 16:00，
  // 若只减 1ms 仍落在同一上海日期（07-27），必须减去整整一天才能落到周日（07-26）。
  const endInclusive = new Date(range.end.getTime() - 86_400_000);
  return `${formatInTimeZone(range.start)} ~ ${formatInTimeZone(endInclusive)}`;
}
