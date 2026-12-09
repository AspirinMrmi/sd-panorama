import {
  ADJUSTED_WORKDAYS_2027,
  STATUTORY_HOLIDAYS_2027,
} from "./holidays-2027";
import {
  computeDayOffset,
  computeTimelineCellDate,
  createDefaultTimelineView,
  diffDaysYmd,
  formatTimelineDate,
  getDefaultTimelineAnchorDate,
  getTimelineWeekdayIndex,
  parseCustomHolidays,
  parseDayInput,
  parseRowMeta,
  TIMELINE_MAX_ROWS,
  TIMELINE_MAX_WEEKS,
  TIMELINE_MIN_ROWS,
  TIMELINE_MIN_WEEKS,
  TIMELINE_PERIOD_PRESETS,
  TIMELINE_WEEKDAYS,
} from "./timeline-domain";
import { updateProjectTimelineSchema } from "./timeline-schemas";

describe("holidays-2027", () => {
  it("contains all 29 statutory holidays and 5 adjusted workdays without duplicate dates", () => {
    expect(STATUTORY_HOLIDAYS_2027).toHaveLength(29);
    expect(new Set(STATUTORY_HOLIDAYS_2027.map((h) => h.date)).size).toBe(29);
    expect(STATUTORY_HOLIDAYS_2027[0]).toEqual({
      date: "2027-01-01",
      weekday: "周五",
      cn: "元旦",
      en: "New Year Holiday",
    });
    expect(STATUTORY_HOLIDAYS_2027[3]).toEqual({
      date: "2027-02-05",
      weekday: "周五",
      cn: "春节",
      en: "Spring Festival Holiday",
    });
    expect(STATUTORY_HOLIDAYS_2027[28]).toEqual({
      date: "2027-10-07",
      weekday: "周四",
      cn: "国庆节",
      en: "National Day Holiday",
    });

    expect(ADJUSTED_WORKDAYS_2027).toHaveLength(5);
    expect(ADJUSTED_WORKDAYS_2027.map((w) => w.date)).toEqual([
      "2027-01-31",
      "2027-02-14",
      "2027-05-08",
      "2027-09-26",
      "2027-10-09",
    ]);
  });
});

describe("timeline-domain", () => {
  it("exports expected bounds, presets, and weekday labels", () => {
    expect(TIMELINE_MIN_WEEKS).toBe(1);
    expect(TIMELINE_MAX_WEEKS).toBe(53);
    expect(TIMELINE_MIN_ROWS).toBe(1);
    expect(TIMELINE_MAX_ROWS).toBe(10);
    expect(TIMELINE_PERIOD_PRESETS.map((p) => p.weeks)).toEqual([6, 14, 27, 53]);
    expect(TIMELINE_WEEKDAYS).toEqual([
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ]);
  });

  it("computes default anchor date as Monday of the week containing the 1st of month", () => {
    // 2026-12-01 is Tuesday -> Monday 2026-11-30
    expect(getDefaultTimelineAnchorDate("2026-12-08")).toBe("2026-11-30");
    // 2027-02-01 is Monday -> 2027-02-01
    expect(getDefaultTimelineAnchorDate("2027-02-19")).toBe("2027-02-01");
    // 2026-11-01 is Sunday -> Monday 2026-10-26
    expect(getDefaultTimelineAnchorDate("2026-11-15")).toBe("2026-10-26");
    expect(() => getDefaultTimelineAnchorDate("2026-02-30")).toThrow();

    expect(createDefaultTimelineView("proj-1", "2026-12-08")).toEqual({
      projectId: "proj-1",
      anchorWeekIdx: 0,
      anchorDayIdx: 0,
      anchorDate: "2026-11-30",
      fillMode: "forward",
      weeksCount: 6,
      rowsPerWeek: 2,
      day0Date: null,
      minNegativeDay: null,
      dateFormat: "dash",
      rowMeta: {},
      customHolidays: [],
    });
  });

  it("computes cell dates for forward vs both fill modes", () => {
    const forward = {
      anchorWeekIdx: 1,
      anchorDayIdx: 2, // Wednesday of week 1 (linear index 9)
      anchorDate: "2026-12-09",
      fillMode: "forward" as const,
    };
    expect(computeTimelineCellDate(forward, 0, 0)).toBeNull();
    expect(computeTimelineCellDate(forward, 1, 1)).toBeNull();
    expect(computeTimelineCellDate(forward, 1, 2)).toBe("2026-12-09");
    expect(computeTimelineCellDate(forward, 1, 6)).toBe("2026-12-13");
    expect(computeTimelineCellDate(forward, 2, 0)).toBe("2026-12-14");

    const both = { ...forward, fillMode: "both" as const };
    expect(computeTimelineCellDate(both, 0, 0)).toBe("2026-11-30");
    expect(computeTimelineCellDate(both, 1, 1)).toBe("2026-12-08");
    expect(computeTimelineCellDate(both, 1, 2)).toBe("2026-12-09");

    expect(
      computeTimelineCellDate({ ...forward, anchorDate: "invalid" }, 1, 2),
    ).toBeNull();
  });

  it("aligns cell dates to Monday..Sunday weekday columns even when anchorDayIdx is stale", () => {
    expect(getTimelineWeekdayIndex("2027-01-04")).toBe(0); // Monday
    expect(getTimelineWeekdayIndex("2027-01-05")).toBe(1); // Tuesday
    expect(getTimelineWeekdayIndex("2027-01-09")).toBe(5); // Saturday
    expect(getTimelineWeekdayIndex("2027-01-10")).toBe(6); // Sunday

    // Simulate legacy misaligned record: Tuesday 2027-01-05 saved with anchorDayIdx: 0
    const staleForward = {
      anchorWeekIdx: 0,
      anchorDayIdx: 0,
      anchorDate: "2027-01-05",
      fillMode: "forward" as const,
    };
    expect(computeTimelineCellDate(staleForward, 0, 0)).toBeNull();
    expect(computeTimelineCellDate(staleForward, 0, 1)).toBe("2027-01-05");
    expect(computeTimelineCellDate(staleForward, 0, 5)).toBe("2027-01-09");
    expect(computeTimelineCellDate(staleForward, 0, 6)).toBe("2027-01-10");
    expect(computeTimelineCellDate(staleForward, 1, 0)).toBe("2027-01-11");

    const staleBoth = { ...staleForward, fillMode: "both" as const };
    expect(computeTimelineCellDate(staleBoth, 0, 0)).toBe("2027-01-04");
    expect(computeTimelineCellDate(staleBoth, 0, 1)).toBe("2027-01-05");
  });

  it("computes day offsets and honors minNegativeDay cutoff", () => {
    expect(diffDaysYmd("2027-01-01", "2026-12-31")).toBe(1);
    expect(diffDaysYmd("2026-12-09", "2026-12-14")).toBe(-5);

    expect(computeDayOffset(null, "2026-12-14")).toBeNull();
    expect(computeDayOffset("2026-12-14", null)).toBeNull();
    expect(computeDayOffset("2026-12-14", "2026-12-14")).toEqual({
      offset: 0,
      text: "Day 0",
    });
    expect(computeDayOffset("2026-12-14", "2026-12-17")).toEqual({
      offset: 3,
      text: "Day 3",
    });
    expect(computeDayOffset("2026-12-14", "2026-12-09", -5)).toEqual({
      offset: -5,
      text: "Day -5",
    });
    expect(computeDayOffset("2026-12-14", "2026-12-08", -5)).toBeNull();
    expect(computeDayOffset("2026-12-14", "2026-12-08", null)).toEqual({
      offset: -6,
      text: "Day -6",
    });
  });

  it("parses inline Day input and rejects invalid or out-of-range values", () => {
    expect(parseDayInput("0")).toBe(0);
    expect(parseDayInput("-0")).toBe(0);
    expect(parseDayInput("day0")).toBe(0);
    expect(parseDayInput("Day 0")).toBe(0);
    expect(parseDayInput("  DAY   12 ")).toBe(12);
    expect(parseDayInput("-5")).toBe(-5);
    expect(parseDayInput("day-5")).toBe(-5);
    expect(parseDayInput("Day -5")).toBe(-5);
    expect(parseDayInput("Day 3")).toBe(3);
    expect(parseDayInput("+2")).toBe(2);
    expect(parseDayInput("3650")).toBe(3650);
    expect(parseDayInput("-3650")).toBe(-3650);

    expect(parseDayInput("")).toBeNull();
    expect(parseDayInput("day")).toBeNull();
    expect(parseDayInput("1.5")).toBeNull();
    expect(parseDayInput("Day 3.2")).toBeNull();
    expect(parseDayInput("3651")).toBeNull();
    expect(parseDayInput("-3651")).toBeNull();
    expect(parseDayInput("abc")).toBeNull();
  });

  it("formats dates and sanitizes stored rowMeta / customHolidays JSON", () => {
    expect(formatTimelineDate("2027-01-01", "dash")).toBe("2027-01-01");
    expect(formatTimelineDate("2027-01-01", "dot")).toBe("2027.01.01");
    expect(formatTimelineDate(null, "dot")).toBe("");

    expect(parseRowMeta(null)).toEqual({});
    expect(parseRowMeta(["bad"])).toEqual({});
    expect(
      parseRowMeta({
        "0-0": { group: " G1-G4 ", note: " 首次给药 " },
        "0-1": { group: "   ", note: "" },
        badKey: { group: "x", note: "y" },
      }),
    ).toEqual({
      "0-0": { group: "G1-G4", note: "首次给药" },
    });

    expect(parseCustomHolidays("bad")).toEqual([]);
    expect(
      parseCustomHolidays([
        { date: "2027-03-10", cn: " 年会假 ", en: " Company Holiday " },
        { date: "2027-02-30", cn: "无效", en: "Invalid" },
        { date: "2027-03-11", cn: "  ", en: "Empty CN" },
      ]),
    ).toEqual([
      { date: "2027-03-10", cn: "年会假", en: "Company Holiday" },
    ]);
  });
});

describe("timeline-schemas", () => {
  it("validates updateProjectTimelineSchema bounds and formats", () => {
    const valid = updateProjectTimelineSchema.parse({
      projectId: "  proj-1  ",
      anchorWeekIdx: 0,
      anchorDayIdx: 6,
      anchorDate: "2026-12-28",
      fillMode: "both",
      weeksCount: 14,
      rowsPerWeek: 3,
      day0Date: "2027-01-11",
      minNegativeDay: -5,
      dateFormat: "dot",
      rowMeta: { "0-0": { group: " G1 ", note: " 备注 " } },
      customHolidays: [
        { date: "2027-03-10", cn: " 年会假 ", en: " Company Holiday " },
      ],
    });
    expect(valid.projectId).toBe("proj-1");
    expect(valid.rowMeta).toEqual({ "0-0": { group: "G1", note: "备注" } });
    expect(valid.customHolidays).toEqual([
      { date: "2027-03-10", cn: "年会假", en: "Company Holiday" },
    ]);

    expect(
      updateProjectTimelineSchema.safeParse({
        projectId: "proj-1",
        day0Date: null,
        minNegativeDay: null,
      }).success,
    ).toBe(true);

    expect(
      updateProjectTimelineSchema.safeParse({ projectId: "  " }).success,
    ).toBe(false);
    expect(
      updateProjectTimelineSchema.safeParse({
        projectId: "proj-1",
        anchorWeekIdx: 53,
      }).success,
    ).toBe(false);
    expect(
      updateProjectTimelineSchema.safeParse({
        projectId: "proj-1",
        anchorDayIdx: 7,
      }).success,
    ).toBe(false);
    expect(
      updateProjectTimelineSchema.safeParse({
        projectId: "proj-1",
        anchorDate: "2027-02-29",
      }).success,
    ).toBe(false);
    expect(
      updateProjectTimelineSchema.safeParse({
        projectId: "proj-1",
        weeksCount: 0,
      }).success,
    ).toBe(false);
    expect(
      updateProjectTimelineSchema.safeParse({
        projectId: "proj-1",
        weeksCount: 54,
      }).success,
    ).toBe(false);
    expect(
      updateProjectTimelineSchema.safeParse({
        projectId: "proj-1",
        rowsPerWeek: 11,
      }).success,
    ).toBe(false);
    expect(
      updateProjectTimelineSchema.safeParse({
        projectId: "proj-1",
        minNegativeDay: 1,
      }).success,
    ).toBe(false);
    expect(
      updateProjectTimelineSchema.safeParse({
        projectId: "proj-1",
        minNegativeDay: -3651,
      }).success,
    ).toBe(false);

    const tooManyMeta: Record<string, { group: string; note: string }> = {};
    for (let i = 0; i < 601; i++) {
      tooManyMeta[`${i}-0`] = { group: "G", note: "" };
    }
    expect(
      updateProjectTimelineSchema.safeParse({
        projectId: "proj-1",
        rowMeta: tooManyMeta,
      }).success,
    ).toBe(false);

    const tooManyHolidays = Array.from({ length: 101 }, () => ({
      date: "2027-03-01",
      cn: "假",
      en: "Holiday",
    }));
    expect(
      updateProjectTimelineSchema.safeParse({
        projectId: "proj-1",
        customHolidays: tooManyHolidays,
      }).success,
    ).toBe(false);
  });
});
