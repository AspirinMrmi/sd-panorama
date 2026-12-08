import type { Actor } from "@/lib/authorization";
import type { TodoTitleRun } from "../todo-domain";
import {
  createTodo,
  deleteTodo,
  listUserTodos,
  reorderTodos,
  rolloverUserTodos,
  TodoQueryError,
  updateTodo,
} from "./todo-queries";

type StoredTodo = {
  id: string;
  teamId: string;
  ownerId: string;
  title: string;
  titleRuns: TodoTitleRun[] | null;
  notes: string | null;
  status: "IN_PROGRESS" | "COMPLETED";
  priority: "HIGH" | "MEDIUM" | "LOW" | null;
  dueDate: string | null;
  rolledFrom: string | null;
  completedAt: Date | null;
  sortOrder: number | null;
  projectId: string | null;
  timelineRow: number | null;
  createdAt: Date;
  updatedAt: Date;
};

type StoredProject = {
  id: string;
  code: string;
  name: string;
  ownerId: string;
  teamId: string;
  day0Date: string | null;
};

type WhereFilter = {
  id?: string | { in: string[] };
  ownerId?: string;
  teamId?: string;
  projectId?: string | null;
  status?: "IN_PROGRESS" | "COMPLETED";
  rolledFrom?: string | null;
  dueDate?: string | null | { not?: null; lt?: string };
};

function matchesWhere(row: StoredTodo, where: WhereFilter): boolean {
  if (where.id !== undefined) {
    if (typeof where.id === "string") {
      if (row.id !== where.id) return false;
    } else if (!where.id.in.includes(row.id)) {
      return false;
    }
  }
  if (where.ownerId !== undefined && row.ownerId !== where.ownerId) {
    return false;
  }
  if (where.teamId !== undefined && row.teamId !== where.teamId) {
    return false;
  }
  if (where.projectId !== undefined && row.projectId !== where.projectId) {
    return false;
  }
  if (where.status !== undefined && row.status !== where.status) {
    return false;
  }
  if (where.rolledFrom !== undefined && row.rolledFrom !== where.rolledFrom) {
    return false;
  }
  if (where.dueDate !== undefined) {
    if (where.dueDate === null || typeof where.dueDate === "string") {
      if (row.dueDate !== where.dueDate) return false;
    } else {
      if (where.dueDate.not === null && row.dueDate === null) return false;
      if (
        where.dueDate.lt !== undefined &&
        (row.dueDate === null || !(row.dueDate < where.dueDate.lt))
      ) {
        return false;
      }
    }
  }
  return true;
}

const database = vi.hoisted(() => {
  const state = {
    teams: new Map<string, { id: string; timezone: string }>(),
    projects: new Map<string, StoredProject>(),
    todos: [] as StoredTodo[],
    nextId: 1,
  };

  function selectFields(row: StoredTodo, select?: Record<string, unknown>) {
    if (!select) return structuredClone(row);
    const result: Record<string, unknown> = {};
    for (const [key, enabled] of Object.entries(select)) {
      if (!enabled) continue;
      if (key === "project") {
        const proj = row.projectId ? state.projects.get(row.projectId) : undefined;
        result.project = proj
          ? {
              code: proj.code,
              name: proj.name,
              timeline: proj.day0Date ? { day0Date: proj.day0Date } : null,
            }
          : null;
      } else {
        result[key] = row[key as keyof StoredTodo];
      }
    }
    return structuredClone(result);
  }

  const todoItemOps = {
    findMany: vi.fn(
      async ({
        where,
        orderBy,
        select,
      }: {
        where: WhereFilter;
        orderBy?: Array<{ createdAt?: "asc" | "desc" }>;
        select?: Record<string, unknown>;
      }) => {
        const matched = state.todos.filter((row) => matchesWhere(row, where));
        if (orderBy?.some((o) => o.createdAt === "asc")) {
          matched.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
        }
        return matched.map((row) => selectFields(row, select));
      },
    ),
    findFirst: vi.fn(
      async ({
        where,
        select,
      }: {
        where: WhereFilter;
        select?: Record<string, unknown>;
      }) => {
        const found = state.todos.find((row) => matchesWhere(row, where));
        return found ? selectFields(found, select) : null;
      },
    ),
    create: vi.fn(
      async ({
        data,
        select,
      }: {
        data: Omit<StoredTodo, "id" | "titleRuns" | "createdAt" | "updatedAt"> & {
          titleRuns?: TodoTitleRun[] | null;
        };
        select?: Record<string, unknown>;
      }) => {
        const now = new Date("2026-12-06T02:00:00.000Z");
        const created: StoredTodo = {
          id: `todo-${state.nextId++}`,
          titleRuns: null,
          ...data,
          createdAt: now,
          updatedAt: now,
        };
        state.todos.push(created);
        return selectFields(created, select);
      },
    ),
    update: vi.fn(
      async ({
        where,
        data,
        select,
      }: {
        where: WhereFilter;
        data: Partial<Omit<StoredTodo, "titleRuns">> & { titleRuns?: unknown };
        select?: Record<string, unknown>;
      }) => {
        const index = state.todos.findIndex((row) => matchesWhere(row, where));
        if (index === -1) {
          throw Object.assign(new Error("Record not found"), { code: "P2025" });
        }
        const { titleRuns: rawTitleRuns, ...restData } = data;
        const nextTitleRuns =
          "titleRuns" in data
            ? Array.isArray(rawTitleRuns)
              ? (rawTitleRuns as TodoTitleRun[])
              : null
            : state.todos[index].titleRuns;
        const updated: StoredTodo = {
          ...state.todos[index],
          ...restData,
          titleRuns: nextTitleRuns,
          updatedAt: new Date(),
        };
        state.todos[index] = updated;
        return selectFields(updated, select);
      },
    ),
    updateMany: vi.fn(
      async ({
        where,
        data,
      }: {
        where: WhereFilter;
        data: Partial<StoredTodo>;
      }) => {
        let count = 0;
        state.todos = state.todos.map((row) => {
          if (!matchesWhere(row, where)) return row;
          count += 1;
          return { ...row, ...data, updatedAt: new Date() };
        });
        return { count };
      },
    ),
    deleteMany: vi.fn(async ({ where }: { where: WhereFilter }) => {
      const before = state.todos.length;
      state.todos = state.todos.filter((row) => !matchesWhere(row, where));
      return { count: before - state.todos.length };
    }),
  };

  const fakeDb = {
    team: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        return state.teams.get(where.id) ?? null;
      }),
    },
    project: {
      findFirst: vi.fn(
        async ({
          where,
        }: {
          where: { id: string; ownerId: string; teamId: string };
        }) => {
          const proj = state.projects.get(where.id);
          if (
            !proj ||
            proj.ownerId !== where.ownerId ||
            proj.teamId !== where.teamId
          ) {
            return null;
          }
          return { id: proj.id };
        },
      ),
    },
    todoItem: todoItemOps,
    $transaction: vi.fn(
      async <T>(
        callback: (client: { todoItem: typeof todoItemOps }) => Promise<T>,
      ) => {
        const snapshot = structuredClone(state.todos);
        try {
          return await callback({ todoItem: todoItemOps });
        } catch (error) {
          state.todos = snapshot;
          throw error;
        }
      },
    ),
  };

  return { state, fakeDb };
});

vi.mock("@/lib/db", () => ({ db: database.fakeDb }));

const actorA: Actor = { id: "user-a", role: "MEMBER", teamId: "team-1" };
const actorB: Actor = { id: "user-b", role: "SUPERVISOR", teamId: "team-1" };
const actorOtherTeam: Actor = {
  id: "user-a",
  role: "ADMIN",
  teamId: "team-2",
};

function seedTodo(overrides: Partial<StoredTodo> = {}): StoredTodo {
  return {
    id: `todo-${database.state.nextId++}`,
    teamId: "team-1",
    ownerId: "user-a",
    title: "示例待办",
    titleRuns: null,
    notes: null,
    status: "IN_PROGRESS",
    priority: null,
    dueDate: "2026-12-06",
    rolledFrom: null,
    completedAt: null,
    sortOrder: null,
    projectId: null,
    timelineRow: null,
    createdAt: new Date("2026-12-05T08:00:00.000Z"),
    updatedAt: new Date("2026-12-05T08:00:00.000Z"),
    ...overrides,
  };
}

describe("todo-queries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    database.state.teams = new Map([
      ["team-1", { id: "team-1", timezone: "Asia/Shanghai" }],
      ["team-2", { id: "team-2", timezone: "America/New_York" }],
    ]);
    database.state.projects = new Map([
      [
        "proj-a",
        {
          id: "proj-a",
          code: "SD-2027-018",
          name: "双抗药效研究",
          ownerId: "user-a",
          teamId: "team-1",
          day0Date: "2026-12-14",
        },
      ],
      [
        "proj-b",
        {
          id: "proj-b",
          code: "SD-2027-024",
          name: "他人项目",
          ownerId: "user-b",
          teamId: "team-1",
          day0Date: null,
        },
      ],
      [
        "proj-team2",
        {
          id: "proj-team2",
          code: "SD-2027-099",
          name: "跨团队项目",
          ownerId: "user-a",
          teamId: "team-2",
          day0Date: null,
        },
      ],
    ]);
    database.state.todos = [];
    database.state.nextId = 1;
  });

  describe("rolloverUserTodos & listUserTodos", () => {
    it("rolls past IN_PROGRESS todos to next workday skipping weekends and stays idempotent", async () => {
      database.state.todos.push(
        seedTodo({ id: "t-fri", dueDate: "2026-12-04", rolledFrom: null }),
        seedTodo({
          id: "t-done",
          dueDate: "2026-12-04",
          status: "COMPLETED",
          completedAt: new Date("2026-12-04T10:00:00.000Z"),
        }),
        seedTodo({ id: "t-unscheduled", dueDate: null }),
        seedTodo({ id: "t-other-user", ownerId: "user-b", dueDate: "2026-12-03" }),
      );

      // Saturday 2026-12-05 -> target Monday 2026-12-07
      const moved = await rolloverUserTodos(actorA, "2026-12-05");
      expect(moved).toBe(1);
      expect(database.state.todos.find((t) => t.id === "t-fri")).toMatchObject({
        dueDate: "2026-12-07",
        rolledFrom: "2026-12-04",
      });
      expect(database.state.todos.find((t) => t.id === "t-done")?.dueDate).toBe(
        "2026-12-04",
      );
      expect(
        database.state.todos.find((t) => t.id === "t-other-user")?.dueDate,
      ).toBe("2026-12-03");

      // Idempotent on same day or Sunday 2026-12-06
      expect(await rolloverUserTodos(actorA, "2026-12-05")).toBe(0);
      expect(await rolloverUserTodos(actorA, "2026-12-06")).toBe(0);
      expect(database.fakeDb.$transaction).toHaveBeenCalledTimes(1);

      // Later rollover on Tuesday 2026-12-08 preserves original rolledFrom
      const movedLater = await rolloverUserTodos(actorA, "2026-12-08");
      expect(movedLater).toBe(1);
      expect(database.state.todos.find((t) => t.id === "t-fri")).toMatchObject({
        dueDate: "2026-12-08",
        rolledFrom: "2026-12-04",
      });
    });

    it("resolves team timezone, performs rollover, and isolates list results", async () => {
      database.state.todos.push(
        seedTodo({ id: "t-a", dueDate: "2026-12-05" }),
        seedTodo({ id: "t-b", ownerId: "user-b", dueDate: "2026-12-06" }),
        seedTodo({ id: "t-team2", teamId: "team-2", dueDate: "2026-12-05" }),
      );

      // 2026-12-05T16:30:00Z is 2026-12-06 00:30 in Asia/Shanghai (Sunday -> Monday 2026-12-07)
      const resA = await listUserTodos(
        actorA,
        new Date("2026-12-05T16:30:00.000Z"),
      );
      expect(resA.todayYmd).toBe("2026-12-06");
      expect(resA.todos).toHaveLength(1);
      expect(resA.todos[0]).toMatchObject({
        id: "t-a",
        dueDate: "2026-12-07",
        rolledFrom: "2026-12-05",
      });

      // Same instant is 2026-12-05 11:30 in America/New_York
      const resOtherTeam = await listUserTodos(
        actorOtherTeam,
        new Date("2026-12-05T16:30:00.000Z"),
      );
      expect(resOtherTeam.todayYmd).toBe("2026-12-05");
      expect(resOtherTeam.todos).toHaveLength(1);
      expect(resOtherTeam.todos[0].dueDate).toBe("2026-12-05");
    });
  });

  describe("createTodo", () => {
    it("creates IN_PROGRESS todo for today/future/unscheduled and rejects past dates", async () => {
      const now = new Date("2026-12-06T02:00:00.000Z"); // 2026-12-06 Shanghai

      const created = await createTodo(
        actorA,
        { title: "整理文档", notes: "备注", priority: "HIGH", dueDate: "2026-12-06" },
        now,
      );
      expect(created).toMatchObject({
        title: "整理文档",
        notes: "备注",
        status: "IN_PROGRESS",
        priority: "HIGH",
        dueDate: "2026-12-06",
        rolledFrom: null,
        completedAt: null,
      });

      const unscheduled = await createTodo(
        actorA,
        { title: "待排期任务", dueDate: null },
        now,
      );
      expect(unscheduled.dueDate).toBeNull();

      await expect(
        createTodo(actorA, { title: "过去日期", dueDate: "2026-12-05" }, now),
      ).rejects.toMatchObject({
        name: "TodoQueryError",
        code: "PAST_DATE_NOT_ALLOWED",
      });
    });
  });

  describe("updateTodo", () => {
    it("enforces owner and team isolation", async () => {
      database.state.todos.push(seedTodo({ id: "t-a", ownerId: "user-a" }));

      await expect(
        updateTodo(actorB, { id: "t-a", title: "越权修改" }),
      ).rejects.toBeInstanceOf(TodoQueryError);
      await expect(
        updateTodo(actorOtherTeam, { id: "t-a", title: "跨团队修改" }),
      ).rejects.toMatchObject({ code: "TODO_NOT_FOUND" });
    });

    it("sets completedAt on completion and auto-rolls historical completed todo when reopened", async () => {
      const t1 = new Date("2026-12-06T02:00:00.000Z"); // Sunday 2026-12-06
      database.state.todos.push(
        seedTodo({
          id: "t-hist",
          status: "COMPLETED",
          dueDate: "2026-12-03",
          rolledFrom: null,
          completedAt: new Date("2026-12-03T09:00:00.000Z"),
        }),
        seedTodo({
          id: "t-curr",
          status: "IN_PROGRESS",
          dueDate: "2026-12-06",
        }),
      );

      // Complete IN_PROGRESS todo
      const completed = await updateTodo(
        actorA,
        { id: "t-curr", status: "COMPLETED" },
        t1,
      );
      expect(completed.autoRolledTo).toBeNull();
      expect(completed.todo.completedAt).toBe(t1.toISOString());

      // Reopen historical COMPLETED todo on Sunday -> auto-rolls to Monday 2026-12-07
      const reopened = await updateTodo(
        actorA,
        { id: "t-hist", status: "IN_PROGRESS" },
        t1,
      );
      expect(reopened.autoRolledTo).toBe("2026-12-07");
      expect(reopened.todo).toMatchObject({
        status: "IN_PROGRESS",
        dueDate: "2026-12-07",
        rolledFrom: "2026-12-03",
        completedAt: null,
      });
    });

    it("clears rolledFrom only when dueDate is explicitly changed without auto-rollover", async () => {
      const now = new Date("2026-12-07T02:00:00.000Z");
      database.state.todos.push(
        seedTodo({
          id: "t-rolled",
          dueDate: "2026-12-07",
          rolledFrom: "2026-12-04",
        }),
      );

      // Editing title without changing dueDate preserves rolledFrom
      const titleEdit = await updateTodo(
        actorA,
        { id: "t-rolled", title: "修改标题", dueDate: "2026-12-07" },
        now,
      );
      expect(titleEdit.todo.rolledFrom).toBe("2026-12-04");

      // Explicitly rescheduling to a past date rejects
      await expect(
        updateTodo(actorA, { id: "t-rolled", dueDate: "2026-12-05" }, now),
      ).rejects.toMatchObject({ code: "PAST_DATE_NOT_ALLOWED" });

      // Explicitly rescheduling to a future date clears rolledFrom
      const rescheduled = await updateTodo(
        actorA,
        { id: "t-rolled", dueDate: "2026-12-09" },
        now,
      );
      expect(rescheduled.autoRolledTo).toBeNull();
      expect(rescheduled.todo.dueDate).toBe("2026-12-09");
      expect(rescheduled.todo.rolledFrom).toBeNull();
    });
  });

  describe("deleteTodo", () => {
    it("deletes own todo and throws TODO_NOT_FOUND for others or missing", async () => {
      database.state.todos.push(seedTodo({ id: "t-a", ownerId: "user-a" }));

      await expect(deleteTodo(actorB, "t-a")).rejects.toMatchObject({
        code: "TODO_NOT_FOUND",
      });
      await expect(deleteTodo(actorOtherTeam, "t-a")).rejects.toMatchObject({
        code: "TODO_NOT_FOUND",
      });

      await deleteTodo(actorA, "t-a");
      expect(database.state.todos).toHaveLength(0);

      await expect(deleteTodo(actorA, "t-a")).rejects.toMatchObject({
        code: "TODO_NOT_FOUND",
      });
    });
  });

  describe("reorderTodos & sortOrder lifecycle", () => {
    it("persists sequential sortOrder for own todos and rejects foreign, cross-team, duplicate, or missing IDs", async () => {
      database.state.todos.push(
        seedTodo({ id: "t-1", ownerId: "user-a", sortOrder: null }),
        seedTodo({ id: "t-2", ownerId: "user-a", sortOrder: null }),
        seedTodo({ id: "t-other-user", ownerId: "user-b", sortOrder: null }),
        seedTodo({ id: "t-other-team", teamId: "team-2", sortOrder: null }),
      );

      await reorderTodos(actorA, ["t-2", "t-1"]);
      expect(database.state.todos.find((t) => t.id === "t-2")?.sortOrder).toBe(0);
      expect(database.state.todos.find((t) => t.id === "t-1")?.sortOrder).toBe(1);

      await expect(reorderTodos(actorA, [])).rejects.toMatchObject({
        code: "TODO_NOT_FOUND",
      });
      await expect(reorderTodos(actorA, ["t-1", "t-1"])).rejects.toMatchObject({
        code: "TODO_NOT_FOUND",
      });
      await expect(
        reorderTodos(actorA, ["t-1", "t-other-user"]),
      ).rejects.toMatchObject({ code: "TODO_NOT_FOUND" });
      await expect(
        reorderTodos(actorA, ["t-1", "t-other-team"]),
      ).rejects.toMatchObject({ code: "TODO_NOT_FOUND" });
      await expect(
        reorderTodos(actorA, ["t-1", "missing"]),
      ).rejects.toMatchObject({ code: "TODO_NOT_FOUND" });
    });

    it("preserves sortOrder on title/priority edit and resets sortOrder on status toggle, dueDate move, and rollover", async () => {
      const now = new Date("2026-12-06T02:00:00.000Z");
      database.state.todos.push(
        seedTodo({
          id: "t-edit",
          dueDate: "2026-12-06",
          priority: "LOW",
          sortOrder: 3,
        }),
        seedTodo({
          id: "t-roll",
          dueDate: "2026-12-04",
          sortOrder: 1,
        }),
      );

      const edited = await updateTodo(
        actorA,
        { id: "t-edit", title: "仅改标题", priority: "HIGH" },
        now,
      );
      expect(edited.todo.sortOrder).toBe(3);

      const completed = await updateTodo(
        actorA,
        { id: "t-edit", status: "COMPLETED" },
        now,
      );
      expect(completed.todo.sortOrder).toBeNull();

      await reorderTodos(actorA, ["t-edit"]);
      expect(
        database.state.todos.find((t) => t.id === "t-edit")?.sortOrder,
      ).toBe(0);

      const moved = await updateTodo(
        actorA,
        { id: "t-edit", dueDate: "2026-12-08" },
        now,
      );
      expect(moved.todo.sortOrder).toBeNull();

      await rolloverUserTodos(actorA, "2026-12-06");
      expect(
        database.state.todos.find((t) => t.id === "t-roll")?.sortOrder,
      ).toBeNull();
    });

    it("persists, preserves, and clears titleRuns cleanly across updates", async () => {
      const now = new Date("2026-12-06T02:00:00.000Z");
      database.state.todos.push(
        seedTodo({ id: "t-rich", title: "原标题", dueDate: "2026-12-06" }),
      );

      // 写入富文本 titleRuns 时派生 title 并落库
      const withRuns = await updateTodo(
        actorA,
        {
          id: "t-rich",
          titleRuns: [
            { text: "加粗", bold: true },
            { text: "高亮", color: "red", bg: "yellow" },
          ],
        },
        now,
      );
      expect(withRuns.todo.title).toBe("加粗高亮");
      expect(withRuns.todo.titleRuns).toEqual([
        { text: "加粗", bold: true },
        { text: "高亮", color: "red", bg: "yellow" },
      ]);

      // 仅修改优先级或状态时不丢失已有富文本格式
      const prioUpdated = await updateTodo(
        actorA,
        { id: "t-rich", priority: "HIGH", status: "COMPLETED" },
        now,
      );
      expect(prioUpdated.todo.titleRuns).toEqual([
        { text: "加粗", bold: true },
        { text: "高亮", color: "red", bg: "yellow" },
      ]);

      // 传入 titleRuns: null 清除格式
      const cleared = await updateTodo(
        actorA,
        { id: "t-rich", title: "加粗高亮", titleRuns: null },
        now,
      );
      expect(cleared.todo.titleRuns).toBeNull();

      // 仅以新纯文本 title 更新且未传 titleRuns 时自动清掉旧格式
      await updateTodo(
        actorA,
        {
          id: "t-rich",
          titleRuns: [{ text: "临时加粗", bold: true }],
        },
        now,
      );
      const plainReplaced = await updateTodo(
        actorA,
        { id: "t-rich", title: "全新纯文本" },
        now,
      );
      expect(plainReplaced.todo.title).toBe("全新纯文本");
      expect(plainReplaced.todo.titleRuns).toBeNull();
    });
  });

  describe("project timeline binding rules", () => {
    it("skips project-bound todos in rolloverUserTodos and does not auto-roll them on reopen", async () => {
      const now = new Date("2026-12-08T02:00:00.000Z"); // 2026-12-08 Shanghai
      database.state.todos.push(
        seedTodo({
          id: "t-personal-past",
          dueDate: "2026-12-04",
          projectId: null,
        }),
        seedTodo({
          id: "t-proj-past",
          dueDate: "2026-12-04",
          projectId: "proj-a",
          timelineRow: 0,
        }),
        seedTodo({
          id: "t-proj-done-past",
          status: "COMPLETED",
          completedAt: new Date("2026-12-04T09:00:00.000Z"),
          dueDate: "2026-12-04",
          projectId: "proj-a",
          timelineRow: 1,
        }),
      );

      const moved = await rolloverUserTodos(actorA, "2026-12-08");
      expect(moved).toBe(1);
      expect(
        database.state.todos.find((t) => t.id === "t-personal-past")?.dueDate,
      ).toBe("2026-12-08");
      expect(
        database.state.todos.find((t) => t.id === "t-proj-past"),
      ).toMatchObject({
        dueDate: "2026-12-04",
        rolledFrom: null,
      });

      const reopened = await updateTodo(
        actorA,
        { id: "t-proj-done-past", status: "IN_PROGRESS" },
        now,
      );
      expect(reopened.autoRolledTo).toBeNull();
      expect(reopened.todo).toMatchObject({
        dueDate: "2026-12-04",
        rolledFrom: null,
        status: "IN_PROGRESS",
        timelineRow: 1,
      });
    });

    it("enforces project owner and team validation and allows past dates only for project todos", async () => {
      const now = new Date("2026-12-08T02:00:00.000Z");

      // Non-owned, cross-team, and missing project all reject with PROJECT_NOT_FOUND
      await expect(
        createTodo(
          actorA,
          { title: "越权绑定", dueDate: "2026-12-08", projectId: "proj-b" },
          now,
        ),
      ).rejects.toMatchObject({ code: "PROJECT_NOT_FOUND" });
      await expect(
        createTodo(
          actorA,
          { title: "跨团队绑定", dueDate: "2026-12-08", projectId: "proj-team2" },
          now,
        ),
      ).rejects.toMatchObject({ code: "PROJECT_NOT_FOUND" });
      await expect(
        createTodo(
          actorA,
          { title: "不存在项目", dueDate: "2026-12-08", projectId: "missing" },
          now,
        ),
      ).rejects.toMatchObject({ code: "PROJECT_NOT_FOUND" });

      // Past date is allowed for owned project todo and enriches project metadata
      const created = await createTodo(
        actorA,
        { title: "历史实验日检疫", dueDate: "2026-12-02", projectId: "proj-a" },
        now,
      );
      expect(created).toMatchObject({
        dueDate: "2026-12-02",
        projectId: "proj-a",
        projectCode: "SD-2027-018",
        projectName: "双抗药效研究",
        projectDay0Date: "2026-12-14",
        timelineRow: 0,
      });

      // Moving an existing bound todo to an earlier past date is also allowed
      const moved = await updateTodo(
        actorA,
        { id: created.id, dueDate: "2026-12-01" },
        now,
      );
      expect(moved.todo.dueDate).toBe("2026-12-01");

      // Personal todo still rejects past date
      const personal = await createTodo(
        actorA,
        { title: "个人任务", dueDate: "2026-12-08" },
        now,
      );
      await expect(
        updateTodo(actorA, { id: personal.id, dueDate: "2026-12-01" }, now),
      ).rejects.toMatchObject({ code: "PAST_DATE_NOT_ALLOWED" });
      await expect(
        updateTodo(actorA, { id: personal.id, projectId: "proj-b" }, now),
      ).rejects.toMatchObject({ code: "PROJECT_NOT_FOUND" });
    });

    it("auto-assigns first free timelineRow 0..9 (or null when full), respects explicit row, and clears row on unbind", async () => {
      const now = new Date("2026-12-08T02:00:00.000Z");

      // Explicit row 1 occupied first -> auto-assign picks 0, then 2
      const r1 = await createTodo(
        actorA,
        {
          title: "指定第2行",
          dueDate: "2026-12-10",
          projectId: "proj-a",
          timelineRow: 1,
        },
        now,
      );
      expect(r1.timelineRow).toBe(1);

      const r0 = await createTodo(
        actorA,
        { title: "自动第1行", dueDate: "2026-12-10", projectId: "proj-a" },
        now,
      );
      expect(r0.timelineRow).toBe(0);

      const r2 = await createTodo(
        actorA,
        { title: "自动第3行", dueDate: "2026-12-10", projectId: "proj-a" },
        now,
      );
      expect(r2.timelineRow).toBe(2);

      // Fill rows 3..9 so all 10 slots are taken
      for (let row = 3; row < 10; row++) {
        const created = await createTodo(
          actorA,
          { title: `占行 ${row}`, dueDate: "2026-12-10", projectId: "proj-a" },
          now,
        );
        expect(created.timelineRow).toBe(row);
      }

      const overflow = await createTodo(
        actorA,
        { title: "溢出第11条", dueDate: "2026-12-10", projectId: "proj-a" },
        now,
      );
      expect(overflow.timelineRow).toBeNull();

      // Unbinding clears timelineRow to null
      const unbound = await updateTodo(
        actorA,
        { id: r1.id, projectId: null },
        now,
      );
      expect(unbound.todo).toMatchObject({
        projectId: null,
        projectCode: null,
        projectName: null,
        projectDay0Date: null,
        timelineRow: null,
      });

      // Re-binding a personal todo reuses the now-free row 1
      const rebound = await updateTodo(
        actorA,
        { id: unbound.todo.id, projectId: "proj-a" },
        now,
      );
      expect(rebound.todo.timelineRow).toBe(1);

      // Editing title alone preserves existing absolute dueDate and timelineRow
      const renamed = await updateTodo(
        actorA,
        { id: rebound.todo.id, title: "重命名" },
        now,
      );
      expect(renamed.todo.dueDate).toBe("2026-12-10");
      expect(renamed.todo.timelineRow).toBe(1);
    });
  });
});
