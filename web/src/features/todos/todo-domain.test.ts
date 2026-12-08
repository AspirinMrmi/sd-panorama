import {
  addDaysYmd,
  DEFAULT_TEAM_TIMEZONE,
  filterMonthGridWeekdays,
  formatMonthDayCn,
  formatReadableDateCn,
  formatWeekdayCn,
  getMondayOfWeek,
  getMonthGridDates,
  getTodayYmd,
  getWeekdayOfYmd,
  isTodayAllCompleted,
  isValidYmd,
  nextWorkdayOnOrAfter,
  sortTasksCompletedFirst,
  type TodoView,
} from "./todo-domain";
import {
  createTodoSchema,
  reorderTodosSchema,
  rescheduleTodoSchema,
  toggleTodoStatusSchema,
  updateTodoSchema,
} from "./todo-schemas";

function makeTodo(overrides: Partial<TodoView> = {}): TodoView {
  return {
    id: "todo-1",
    title: "默认待办",
    titleRuns: null,
    notes: null,
    status: "IN_PROGRESS",
    priority: null,
    dueDate: "2026-12-06",
    rolledFrom: null,
    completedAt: null,
    sortOrder: null,
    projectId: null,
    projectCode: null,
    projectName: null,
    projectDay0Date: null,
    timelineRow: null,
    createdAt: "2026-12-06T01:00:00.000Z",
    ...overrides,
  };
}

describe("todo-domain", () => {
  describe("isValidYmd", () => {
    it("accepts valid Gregorian dates including leap days", () => {
      expect(isValidYmd("2026-12-06")).toBe(true);
      expect(isValidYmd("2024-02-29")).toBe(true);
      expect(isValidYmd("2000-02-29")).toBe(true);
    });

    it("rejects malformed strings and impossible calendar dates", () => {
      expect(isValidYmd("")).toBe(false);
      expect(isValidYmd("2026-2-6")).toBe(false);
      expect(isValidYmd("2026/12/06")).toBe(false);
      expect(isValidYmd("2026-02-30")).toBe(false);
      expect(isValidYmd("2026-02-29")).toBe(false);
      expect(isValidYmd("2026-04-31")).toBe(false);
      expect(isValidYmd("2026-13-01")).toBe(false);
      expect(isValidYmd("2026-00-10")).toBe(false);
    });
  });

  describe("getTodayYmd", () => {
    it("uses Asia/Shanghai by default across UTC midnight boundary", () => {
      expect(DEFAULT_TEAM_TIMEZONE).toBe("Asia/Shanghai");
      expect(getTodayYmd(new Date("2026-12-05T15:59:59.999Z"))).toBe(
        "2026-12-05",
      );
      expect(getTodayYmd(new Date("2026-12-05T16:00:00.000Z"))).toBe(
        "2026-12-06",
      );
    });

    it("supports custom team timezones", () => {
      expect(
        getTodayYmd(new Date("2026-12-06T03:00:00.000Z"), "America/New_York"),
      ).toBe("2026-12-05");
    });
  });

  describe("addDaysYmd & weekday helpers", () => {
    it("adds and subtracts days purely in UTC across month/year/leap boundaries", () => {
      expect(addDaysYmd("2026-12-31", 1)).toBe("2027-01-01");
      expect(addDaysYmd("2026-01-01", -1)).toBe("2025-12-31");
      expect(addDaysYmd("2024-02-28", 1)).toBe("2024-02-29");
      expect(addDaysYmd("2026-02-28", 1)).toBe("2026-03-01");
      expect(() => addDaysYmd("2026-02-30", 1)).toThrow();
    });

    it("formats Chinese weekday, month-day, and readable date", () => {
      expect(getWeekdayOfYmd("2026-12-06")).toBe(0);
      expect(getWeekdayOfYmd("2026-12-07")).toBe(1);
      expect(formatWeekdayCn("2026-12-06")).toBe("周日");
      expect(formatWeekdayCn("2026-12-04")).toBe("周五");
      expect(formatMonthDayCn("2026-12-06")).toBe("12月6日");
      expect(formatMonthDayCn("2026-01-05")).toBe("1月5日");
      expect(formatReadableDateCn("2026-12-06")).toBe("2026年12月6日 周日");
    });

    it("skips Saturday and Sunday in nextWorkdayOnOrAfter", () => {
      expect(nextWorkdayOnOrAfter("2026-12-04")).toBe("2026-12-04");
      expect(nextWorkdayOnOrAfter("2026-12-05")).toBe("2026-12-07");
      expect(nextWorkdayOnOrAfter("2026-12-06")).toBe("2026-12-07");
      expect(nextWorkdayOnOrAfter("2026-12-07")).toBe("2026-12-07");
    });

    it("finds Monday of the week", () => {
      expect(getMondayOfWeek("2026-12-06")).toBe("2026-11-30");
      expect(getMondayOfWeek("2026-12-07")).toBe("2026-12-07");
      expect(getMondayOfWeek("2026-12-09")).toBe("2026-12-07");
    });
  });

  describe("getMonthGridDates", () => {
    it("builds a 5-week Monday-start grid for Dec 2026", () => {
      const cells = getMonthGridDates(2026, 11);
      expect(cells).toHaveLength(35);
      expect(cells[0]).toEqual({
        ymd: "2026-11-30",
        inMonth: false,
        dayOfMonth: 30,
        monthNumber: 11,
        isWeekend: false,
      });
      expect(cells[1]).toEqual({
        ymd: "2026-12-01",
        inMonth: true,
        dayOfMonth: 1,
        monthNumber: 12,
        isWeekend: false,
      });
      expect(cells[6]).toEqual({
        ymd: "2026-12-06",
        inMonth: true,
        dayOfMonth: 6,
        monthNumber: 12,
        isWeekend: true,
      });
      expect(cells[34]).toEqual({
        ymd: "2027-01-03",
        inMonth: false,
        dayOfMonth: 3,
        monthNumber: 1,
        isWeekend: true,
      });
    });

    it("builds a 6-week grid when a 31-day month starts on Saturday", () => {
      const cells = getMonthGridDates(2026, 7);
      expect(cells).toHaveLength(42);
      expect(cells[0].ymd).toBe("2026-07-27");
      expect(cells[41].ymd).toBe("2026-09-06");
      expect(cells.filter((c) => c.inMonth)).toHaveLength(31);
    });

    it("covers at least 5 weeks even for a 28-day Feb starting on Monday", () => {
      const cells = getMonthGridDates(2027, 1);
      expect(cells).toHaveLength(35);
      expect(cells[0].ymd).toBe("2027-02-01");
      expect(cells.filter((c) => c.inMonth)).toHaveLength(28);
    });

    it("filters weekends in filterMonthGridWeekdays and drops pure out-of-month boundary rows", () => {
      const decWeekdays = filterMonthGridWeekdays(getMonthGridDates(2026, 11));
      expect(decWeekdays).toHaveLength(25);
      expect(decWeekdays.every((c) => !c.isWeekend)).toBe(true);
      expect(decWeekdays[0].ymd).toBe("2026-11-30");
      expect(decWeekdays[24].ymd).toBe("2027-01-01");

      // 2026-08 starts on Saturday (row 0 weekdays are all July), so row 0 is dropped
      const augWeekdays = filterMonthGridWeekdays(getMonthGridDates(2026, 7));
      expect(augWeekdays).toHaveLength(25);
      expect(augWeekdays[0].ymd).toBe("2026-08-03");
      expect(augWeekdays.some((c) => c.ymd === "2026-07-31")).toBe(false);

      // 2027-02 ends on Sunday 2027-02-28 (row 4 weekdays are all March), leaving 4 weekday rows
      const febWeekdays = filterMonthGridWeekdays(getMonthGridDates(2027, 1));
      expect(febWeekdays).toHaveLength(20);
      expect(febWeekdays[0].ymd).toBe("2027-02-01");
      expect(febWeekdays[19].ymd).toBe("2027-02-26");
    });
  });

  describe("sortTasksCompletedFirst", () => {
    it("puts COMPLETED first (latest completedAt first), then IN_PROGRESS by priority then createdAt", () => {
      const items = [
        makeTodo({
          id: "low-late",
          priority: "LOW",
          createdAt: "2026-12-06T03:00:00.000Z",
        }),
        makeTodo({
          id: "none-early",
          priority: null,
          createdAt: "2026-12-06T01:00:00.000Z",
        }),
        makeTodo({
          id: "done-old",
          status: "COMPLETED",
          completedAt: "2026-12-06T02:00:00.000Z",
        }),
        makeTodo({
          id: "high-2",
          priority: "HIGH",
          createdAt: "2026-12-06T02:00:00.000Z",
        }),
        makeTodo({
          id: "high-1",
          priority: "HIGH",
          createdAt: "2026-12-06T01:00:00.000Z",
        }),
        makeTodo({
          id: "done-new",
          status: "COMPLETED",
          completedAt: "2026-12-06T05:00:00.000Z",
        }),
        makeTodo({
          id: "med",
          priority: "MEDIUM",
          createdAt: "2026-12-06T00:30:00.000Z",
        }),
      ];

      const sorted = sortTasksCompletedFirst(items);
      expect(sorted.map((item) => item.id)).toEqual([
        "done-new",
        "done-old",
        "high-1",
        "high-2",
        "med",
        "low-late",
        "none-early",
      ]);
      // Does not mutate input
      expect(items[0].id).toBe("low-late");
    });

    it("respects manual sortOrder within each status while keeping newly completed on top and unordered IN_PROGRESS trailing", () => {
      const items = [
        makeTodo({
          id: "todo-high-unordered",
          priority: "HIGH",
          sortOrder: null,
          createdAt: "2026-12-06T01:00:00.000Z",
        }),
        makeTodo({
          id: "todo-ordered-2",
          priority: "MEDIUM",
          sortOrder: 1,
          createdAt: "2026-12-06T02:00:00.000Z",
        }),
        makeTodo({
          id: "todo-ordered-1",
          priority: "LOW",
          sortOrder: 0,
          createdAt: "2026-12-06T03:00:00.000Z",
        }),
        makeTodo({
          id: "done-ordered-1",
          status: "COMPLETED",
          sortOrder: 0,
          completedAt: "2026-12-06T08:00:00.000Z",
        }),
        makeTodo({
          id: "done-ordered-2",
          status: "COMPLETED",
          sortOrder: 1,
          completedAt: "2026-12-06T09:00:00.000Z",
        }),
        makeTodo({
          id: "done-fresh",
          status: "COMPLETED",
          sortOrder: null,
          completedAt: "2026-12-06T07:00:00.000Z",
        }),
      ];

      expect(sortTasksCompletedFirst(items).map((item) => item.id)).toEqual([
        "done-fresh",
        "done-ordered-1",
        "done-ordered-2",
        "todo-ordered-1",
        "todo-ordered-2",
        "todo-high-unordered",
      ]);
    });
  });

  describe("isTodayAllCompleted", () => {
    it("returns true only when today has at least one todo and all are completed", () => {
      expect(isTodayAllCompleted([], "2026-12-06")).toBe(false);
      expect(
        isTodayAllCompleted(
          [makeTodo({ dueDate: "2026-12-07", status: "COMPLETED" })],
          "2026-12-06",
        ),
      ).toBe(false);
      expect(
        isTodayAllCompleted(
          [
            makeTodo({ dueDate: "2026-12-06", status: "COMPLETED" }),
            makeTodo({ dueDate: "2026-12-06", status: "IN_PROGRESS" }),
          ],
          "2026-12-06",
        ),
      ).toBe(false);
      expect(
        isTodayAllCompleted(
          [
            makeTodo({ dueDate: "2026-12-06", status: "COMPLETED" }),
            makeTodo({ dueDate: null, status: "IN_PROGRESS" }),
          ],
          "2026-12-06",
        ),
      ).toBe(true);
    });
  });

  describe("todo-schemas", () => {
    it("validates and normalizes create/update/toggle/reschedule payloads", () => {
      const created = createTodoSchema.parse({
        title: "  完成周报  ",
        notes: "   ",
        priority: "HIGH",
        dueDate: "2026-12-06",
      });
      expect(created).toEqual({
        title: "完成周报",
        notes: null,
        priority: "HIGH",
        dueDate: "2026-12-06",
      });

      expect(
        createTodoSchema.safeParse({ title: "   " }).success,
      ).toBe(false);
      expect(
        createTodoSchema.safeParse({ title: "a".repeat(81) }).success,
      ).toBe(false);
      expect(
        createTodoSchema.safeParse({
          title: "ok",
          notes: "n".repeat(301),
        }).success,
      ).toBe(false);
      expect(
        createTodoSchema.safeParse({
          title: "ok",
          dueDate: "2026-02-30",
        }).success,
      ).toBe(false);

      expect(
        updateTodoSchema.parse({ id: "t1", notes: "  补充说明  " }),
      ).toEqual({ id: "t1", notes: "补充说明" });
      expect(
        toggleTodoStatusSchema.parse({ id: "t1", status: "COMPLETED" }),
      ).toEqual({ id: "t1", status: "COMPLETED" });
      expect(
        rescheduleTodoSchema.parse({ id: "t1", dueDate: null }),
      ).toEqual({ id: "t1", dueDate: null });

      expect(
        reorderTodosSchema.parse({ orderedIds: ["t2", "t1"] }),
      ).toEqual({ orderedIds: ["t2", "t1"] });
      expect(reorderTodosSchema.safeParse({ orderedIds: [] }).success).toBe(
        false,
      );
      expect(
        reorderTodosSchema.safeParse({ orderedIds: ["t1", "t1"] }).success,
      ).toBe(false);
      expect(reorderTodosSchema.safeParse({ orderedIds: ["  "] }).success).toBe(
        false,
      );

      expect(
        createTodoSchema.parse({
          title: "首次给药",
          dueDate: "2026-12-14",
          projectId: "  proj-1  ",
          timelineRow: 2,
        }),
      ).toEqual({
        title: "首次给药",
        dueDate: "2026-12-14",
        projectId: "proj-1",
        timelineRow: 2,
      });
      expect(
        createTodoSchema.safeParse({ title: "ok", projectId: "  " }).success,
      ).toBe(false);
      expect(
        createTodoSchema.safeParse({ title: "ok", timelineRow: -1 }).success,
      ).toBe(false);
      expect(
        createTodoSchema.safeParse({ title: "ok", timelineRow: 10 }).success,
      ).toBe(false);
      expect(
        updateTodoSchema.parse({
          id: "t1",
          projectId: null,
          timelineRow: null,
        }),
      ).toEqual({ id: "t1", projectId: null, timelineRow: null });
    });
  });
});
