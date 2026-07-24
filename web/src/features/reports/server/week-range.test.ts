import { describe, it, expect } from "vitest";
import { getCurrentWeekRange, formatWeekLabel } from "./week-range";

/** 用上海时区字符串构造时间，避免测试机时区影响。 */
function at(shanghai: string): Date {
  return new Date(shanghai);
}

describe("getCurrentWeekRange", () => {
  it("anchors Monday 00:00 ~ next Monday 00:00 and labels the Sunday", () => {
    const r = getCurrentWeekRange(at("2026-07-24T17:52:00+08:00"));
    expect(formatWeekLabel(r)).toBe("2026-07-20 ~ 2026-07-26");
  });

  it("does not depend on the current time-of-day", () => {
    const morning = getCurrentWeekRange(at("2026-07-24T09:00:00+08:00"));
    const night = getCurrentWeekRange(at("2026-07-24T23:59:00+08:00"));
    expect(formatWeekLabel(morning)).toBe(formatWeekLabel(night));
    expect(formatWeekLabel(morning)).toBe("2026-07-20 ~ 2026-07-26");
  });

  it("rolls the week for a Sunday vs Monday boundary", () => {
    const sunday = getCurrentWeekRange(at("2026-07-26T12:00:00+08:00"));
    expect(formatWeekLabel(sunday)).toBe("2026-07-20 ~ 2026-07-26");

    const monday = getCurrentWeekRange(at("2026-07-27T00:30:00+08:00"));
    expect(formatWeekLabel(monday)).toBe("2026-07-27 ~ 2026-08-02");
  });

  it("covers the full natural week (Mon 00:00 -> Sun 24:00) as data window", () => {
    const r = getCurrentWeekRange(at("2026-07-24T17:52:00+08:00"));
    const fmt = (d: Date) =>
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Shanghai",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(d);
    // 起：周一 00:00；止：下周一 00:00（闭区间即覆盖到本周日 24:00）
    expect(fmt(r.start)).toBe("2026-07-20");
    expect(fmt(r.end)).toBe("2026-07-27");
  });
});
