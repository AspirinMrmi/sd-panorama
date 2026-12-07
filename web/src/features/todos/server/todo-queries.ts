import type { Prisma } from "@/generated/prisma/client";
import type { Actor } from "@/lib/authorization";
import {
  DEFAULT_TEAM_TIMEZONE,
  getTodayYmd,
  nextWorkdayOnOrAfter,
  type TodoPriority,
  type TodoStatus,
  type TodoTitleRun,
  type TodoView,
} from "../todo-domain";
import {
  normalizeTodoTitleRuns,
  parseStoredTitleRuns,
} from "../todo-title-rich";

export type TodoQueryErrorCode = "TODO_NOT_FOUND" | "PAST_DATE_NOT_ALLOWED";

export class TodoQueryError extends Error {
  constructor(readonly code: TodoQueryErrorCode) {
    super(code);
    this.name = "TodoQueryError";
  }
}

export type CreateTodoQueryInput = {
  title: string;
  notes?: string | null;
  priority?: TodoPriority | null;
  dueDate?: string | null;
};

export type UpdateTodoQueryInput = {
  id: string;
  title?: string;
  titleRuns?: TodoTitleRun[] | null;
  notes?: string | null;
  priority?: TodoPriority | null;
  dueDate?: string | null;
  status?: TodoStatus;
};

type SelectedTodoRow = {
  id: string;
  title: string;
  titleRuns: unknown;
  notes: string | null;
  status: TodoStatus;
  priority: TodoPriority | null;
  dueDate: string | null;
  rolledFrom: string | null;
  completedAt: Date | null;
  sortOrder: number | null;
  createdAt: Date;
};

const todoSelect = {
  id: true,
  title: true,
  titleRuns: true,
  notes: true,
  status: true,
  priority: true,
  dueDate: true,
  rolledFrom: true,
  completedAt: true,
  sortOrder: true,
  createdAt: true,
} as const;

function toTodoView(row: SelectedTodoRow): TodoView {
  return {
    id: row.id,
    title: row.title,
    titleRuns: parseStoredTitleRuns(row.titleRuns),
    notes: row.notes,
    status: row.status,
    priority: row.priority,
    dueDate: row.dueDate,
    rolledFrom: row.rolledFrom,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    sortOrder: row.sortOrder ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

async function resolveTeamTodayYmd(
  teamId: string,
  now: Date,
): Promise<string> {
  const { db } = await import("@/lib/db");
  const teamClient = (
    db as unknown as {
      team?: {
        findUnique?: (args: {
          where: { id: string };
          select: { timezone: true };
        }) => Promise<{ timezone: string | null } | null>;
      };
    }
  ).team;

  const team = await teamClient?.findUnique?.({
    where: { id: teamId },
    select: { timezone: true },
  });

  return getTodayYmd(now, team?.timezone || DEFAULT_TEAM_TIMEZONE);
}

function isPrismaNotFoundError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2025"
  );
}

/**
 * 过 0 点幂等顺延：将早于 todayYmd 的未完成待办顺延至今日或最近工作日。
 * 首次顺延记录原定日期至 rolledFrom；已顺延过的任务保留原 rolledFrom，仅更新 dueDate。
 */
export async function rolloverUserTodos(
  actor: Actor,
  todayYmd: string,
): Promise<number> {
  const { db } = await import("@/lib/db");

  const staleTodos = await db.todoItem.findMany({
    where: {
      ownerId: actor.id,
      teamId: actor.teamId,
      status: "IN_PROGRESS",
      dueDate: { not: null, lt: todayYmd },
    },
    select: {
      id: true,
      dueDate: true,
      rolledFrom: true,
    },
  });

  if (staleTodos.length === 0) {
    return 0;
  }

  const targetYmd = nextWorkdayOnOrAfter(todayYmd);
  const withoutRolledFrom = staleTodos.filter(
    (row) => row.rolledFrom === null && row.dueDate !== null,
  );
  const withRolledFromIds = staleTodos
    .filter((row) => row.rolledFrom !== null)
    .map((row) => row.id);

  let updatedCount = 0;

  await db.$transaction(async (tx) => {
    for (const row of withoutRolledFrom) {
      if (!row.dueDate) continue;
      const res = await tx.todoItem.updateMany({
        where: {
          id: row.id,
          ownerId: actor.id,
          teamId: actor.teamId,
          status: "IN_PROGRESS",
          rolledFrom: null,
          dueDate: { not: null, lt: todayYmd },
        },
        data: {
          dueDate: targetYmd,
          rolledFrom: row.dueDate,
          sortOrder: null,
        },
      });
      updatedCount += res.count;
    }

    if (withRolledFromIds.length > 0) {
      const res = await tx.todoItem.updateMany({
        where: {
          id: { in: withRolledFromIds },
          ownerId: actor.id,
          teamId: actor.teamId,
          status: "IN_PROGRESS",
          dueDate: { not: null, lt: todayYmd },
        },
        data: {
          dueDate: targetYmd,
          sortOrder: null,
        },
      });
      updatedCount += res.count;
    }
  });

  return updatedCount;
}

/**
 * 列出当前登录用户的全部待办事项，并在读取前先执行过 0 点顺延。
 */
export async function listUserTodos(
  actor: Actor,
  now: Date = new Date(),
): Promise<{ todayYmd: string; todos: TodoView[] }> {
  const { db } = await import("@/lib/db");
  const todayYmd = await resolveTeamTodayYmd(actor.teamId, now);

  await rolloverUserTodos(actor, todayYmd);

  const rows = await db.todoItem.findMany({
    where: { ownerId: actor.id, teamId: actor.teamId },
    orderBy: [{ createdAt: "asc" }],
    select: todoSelect,
  });

  return {
    todayYmd,
    todos: rows.map(toTodoView),
  };
}

/**
 * 创建待办事项（仅限本人）。未完成任务禁止排到今天之前。
 */
export async function createTodo(
  actor: Actor,
  input: CreateTodoQueryInput,
  now: Date = new Date(),
): Promise<TodoView> {
  const { db } = await import("@/lib/db");
  const todayYmd = await resolveTeamTodayYmd(actor.teamId, now);

  if (input.dueDate && input.dueDate < todayYmd) {
    throw new TodoQueryError("PAST_DATE_NOT_ALLOWED");
  }

  const created = await db.todoItem.create({
    data: {
      ownerId: actor.id,
      teamId: actor.teamId,
      title: input.title,
      notes: input.notes ?? null,
      status: "IN_PROGRESS",
      priority: input.priority ?? null,
      dueDate: input.dueDate ?? null,
      rolledFrom: null,
      completedAt: null,
      sortOrder: null,
    },
    select: todoSelect,
  });

  return toTodoView(created);
}

/**
 * 更新待办事项，处理完成时间、重新打开历史任务时的自动顺延、以及显式改期校验。
 */
export async function updateTodo(
  actor: Actor,
  input: UpdateTodoQueryInput,
  now: Date = new Date(),
): Promise<{ todo: TodoView; autoRolledTo: string | null }> {
  const { db } = await import("@/lib/db");
  const { Prisma } = await import("@/generated/prisma/client");

  const existing = await db.todoItem.findFirst({
    where: { id: input.id, ownerId: actor.id, teamId: actor.teamId },
    select: todoSelect,
  });

  if (!existing) {
    throw new TodoQueryError("TODO_NOT_FOUND");
  }

  const todayYmd = await resolveTeamTodayYmd(actor.teamId, now);
  const nextStatus: TodoStatus = input.status ?? existing.status;
  const hasExplicitDueDate = input.dueDate !== undefined;
  const dueDateChanged =
    hasExplicitDueDate && input.dueDate !== existing.dueDate;

  if (
    input.dueDate !== undefined &&
    input.dueDate !== null &&
    nextStatus === "IN_PROGRESS" &&
    input.dueDate < todayYmd
  ) {
    throw new TodoQueryError("PAST_DATE_NOT_ALLOWED");
  }

  let nextDueDate: string | null = hasExplicitDueDate
    ? (input.dueDate ?? null)
    : existing.dueDate;
  let nextRolledFrom: string | null = existing.rolledFrom;
  let autoRolledTo: string | null = null;

  if (
    existing.status === "COMPLETED" &&
    nextStatus === "IN_PROGRESS" &&
    nextDueDate !== null &&
    nextDueDate < todayYmd
  ) {
    const targetYmd = nextWorkdayOnOrAfter(todayYmd);
    nextRolledFrom = existing.rolledFrom ?? existing.dueDate;
    nextDueDate = targetYmd;
    autoRolledTo = targetYmd;
  } else if (dueDateChanged) {
    nextRolledFrom = null;
  }

  let nextCompletedAt: Date | null = existing.completedAt;
  if (existing.status === "IN_PROGRESS" && nextStatus === "COMPLETED") {
    nextCompletedAt = now;
  } else if (existing.status === "COMPLETED" && nextStatus === "IN_PROGRESS") {
    nextCompletedAt = null;
  }

  const updateData: {
    title?: string;
    titleRuns?: Prisma.InputJsonValue | typeof Prisma.DbNull;
    notes?: string | null;
    status: TodoStatus;
    priority?: TodoPriority | null;
    dueDate: string | null;
    rolledFrom: string | null;
    completedAt: Date | null;
    sortOrder?: number | null;
  } = {
    status: nextStatus,
    dueDate: nextDueDate,
    rolledFrom: nextRolledFrom,
    completedAt: nextCompletedAt,
  };

  if (nextStatus !== existing.status || dueDateChanged || autoRolledTo !== null) {
    updateData.sortOrder = null;
  }
  if (input.titleRuns !== undefined) {
    if (input.titleRuns === null) {
      updateData.titleRuns = Prisma.DbNull;
      if (input.title !== undefined) updateData.title = input.title;
    } else {
      const normalized = normalizeTodoTitleRuns(input.titleRuns);
      updateData.title = normalized.title;
      updateData.titleRuns = normalized.titleRuns
        ? (normalized.titleRuns as unknown as Prisma.InputJsonValue)
        : Prisma.DbNull;
    }
  } else if (input.title !== undefined) {
    updateData.title = input.title;
    if (input.title !== existing.title) {
      updateData.titleRuns = Prisma.DbNull;
    }
  }
  if (input.notes !== undefined) updateData.notes = input.notes;
  if (input.priority !== undefined) updateData.priority = input.priority;

  try {
    const updated = await db.todoItem.update({
      where: { id: input.id, ownerId: actor.id, teamId: actor.teamId },
      data: updateData,
      select: todoSelect,
    });

    return {
      todo: toTodoView(updated),
      autoRolledTo,
    };
  } catch (error) {
    if (isPrismaNotFoundError(error)) {
      throw new TodoQueryError("TODO_NOT_FOUND");
    }
    throw error;
  }
}

/**
 * 删除待办事项（仅限本人）。
 */
export async function deleteTodo(actor: Actor, id: string): Promise<void> {
  const { db } = await import("@/lib/db");

  const deleted = await db.todoItem.deleteMany({
    where: { id, ownerId: actor.id, teamId: actor.teamId },
  });
  if (deleted.count === 0) {
    throw new TodoQueryError("TODO_NOT_FOUND");
  }
}

/**
 * 批量保存用户待办的手动拖拽顺序（仅限本人且同团队），按传入数组索引写入 sortOrder。
 */
export async function reorderTodos(
  actor: Actor,
  orderedIds: string[],
): Promise<void> {
  if (
    orderedIds.length === 0 ||
    new Set(orderedIds).size !== orderedIds.length
  ) {
    throw new TodoQueryError("TODO_NOT_FOUND");
  }

  const { db } = await import("@/lib/db");

  const owned = await db.todoItem.findMany({
    where: {
      id: { in: orderedIds },
      ownerId: actor.id,
      teamId: actor.teamId,
    },
    select: { id: true },
  });

  if (owned.length !== orderedIds.length) {
    throw new TodoQueryError("TODO_NOT_FOUND");
  }

  await db.$transaction(async (tx) => {
    for (let index = 0; index < orderedIds.length; index++) {
      const res = await tx.todoItem.updateMany({
        where: {
          id: orderedIds[index],
          ownerId: actor.id,
          teamId: actor.teamId,
        },
        data: { sortOrder: index },
      });
      if (res.count !== 1) {
        throw new TodoQueryError("TODO_NOT_FOUND");
      }
    }
  });
}
