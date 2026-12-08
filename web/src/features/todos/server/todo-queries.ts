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

export type TodoQueryErrorCode =
  | "TODO_NOT_FOUND"
  | "PAST_DATE_NOT_ALLOWED"
  | "PROJECT_NOT_FOUND";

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
  projectId?: string | null;
  timelineRow?: number | null;
};

export type UpdateTodoQueryInput = {
  id: string;
  title?: string;
  titleRuns?: TodoTitleRun[] | null;
  notes?: string | null;
  priority?: TodoPriority | null;
  dueDate?: string | null;
  status?: TodoStatus;
  projectId?: string | null;
  timelineRow?: number | null;
};

export type SelectedTodoRow = {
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
  projectId: string | null;
  timelineRow: number | null;
  project: {
    code: string;
    name: string;
    timeline: {
      day0Date: string | null;
    } | null;
  } | null;
  createdAt: Date;
};

export const todoSelect = {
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
  projectId: true,
  timelineRow: true,
  project: {
    select: {
      code: true,
      name: true,
      timeline: {
        select: {
          day0Date: true,
        },
      },
    },
  },
  createdAt: true,
} as const;

export function toTodoView(row: SelectedTodoRow): TodoView {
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
    projectId: row.projectId ?? null,
    projectCode: row.project?.code ?? null,
    projectName: row.project?.name ?? null,
    projectDay0Date: row.project?.timeline?.day0Date ?? null,
    timelineRow: row.timelineRow ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function resolveTeamTodayYmd(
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

const TIMELINE_ROW_CAPACITY = 10;

async function assertOwnedProject(
  actor: Actor,
  projectId: string,
): Promise<void> {
  const { db } = await import("@/lib/db");
  const project = await db.project.findFirst({
    where: {
      id: projectId,
      ownerId: actor.id,
      teamId: actor.teamId,
    },
    select: { id: true },
  });
  if (!project) {
    throw new TodoQueryError("PROJECT_NOT_FOUND");
  }
}

async function findFirstFreeTimelineRow(
  actor: Actor,
  projectId: string,
  dueDate: string,
  excludeTodoId?: string,
): Promise<number | null> {
  const { db } = await import("@/lib/db");
  const siblings = await db.todoItem.findMany({
    where: {
      ownerId: actor.id,
      teamId: actor.teamId,
      projectId,
      dueDate,
    },
    select: { id: true, timelineRow: true },
  });
  const used = new Set<number>();
  for (const row of siblings) {
    if (excludeTodoId && row.id === excludeTodoId) continue;
    if (typeof row.timelineRow === "number") {
      used.add(row.timelineRow);
    }
  }
  for (let r = 0; r < TIMELINE_ROW_CAPACITY; r++) {
    if (!used.has(r)) return r;
  }
  return null;
}

/**
 * 过 0 点幂等顺延：仅将早于 todayYmd 的未完成个人待办（projectId 为 null）顺延至今日或最近工作日。
 * 绑定项目的待办固定在实验日，不随过 0 点顺延。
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
      projectId: null,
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
          projectId: null,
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
          projectId: null,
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
 * 创建待办事项（仅限本人）。个人未完成任务禁止排到今天之前；绑定本人项目时允许排到过去实验日。
 */
export async function createTodo(
  actor: Actor,
  input: CreateTodoQueryInput,
  now: Date = new Date(),
): Promise<TodoView> {
  const { db } = await import("@/lib/db");
  const projectId = input.projectId ?? null;
  const dueDate = input.dueDate ?? null;

  if (projectId !== null) {
    await assertOwnedProject(actor, projectId);
  }

  const todayYmd = await resolveTeamTodayYmd(actor.teamId, now);

  if (projectId === null && dueDate !== null && dueDate < todayYmd) {
    throw new TodoQueryError("PAST_DATE_NOT_ALLOWED");
  }

  let timelineRow: number | null = null;
  if (projectId !== null) {
    if (input.timelineRow !== undefined) {
      timelineRow = input.timelineRow;
    } else if (dueDate !== null) {
      timelineRow = await findFirstFreeTimelineRow(actor, projectId, dueDate);
    }
  }

  const created = await db.todoItem.create({
    data: {
      ownerId: actor.id,
      teamId: actor.teamId,
      title: input.title,
      notes: input.notes ?? null,
      status: "IN_PROGRESS",
      priority: input.priority ?? null,
      dueDate,
      rolledFrom: null,
      completedAt: null,
      sortOrder: null,
      projectId,
      timelineRow,
    },
    select: todoSelect,
  });

  return toTodoView(created);
}

/**
 * 更新待办事项，处理完成时间、重新打开历史个人任务时的自动顺延、项目绑定校验与显式改期校验。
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

  const hasExplicitProjectId = input.projectId !== undefined;
  const nextProjectId: string | null = hasExplicitProjectId
    ? (input.projectId ?? null)
    : existing.projectId;
  const projectChanged = nextProjectId !== existing.projectId;

  if (hasExplicitProjectId && nextProjectId !== null) {
    await assertOwnedProject(actor, nextProjectId);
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
    nextProjectId === null &&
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
    nextProjectId === null &&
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

  let nextTimelineRow: number | null = existing.timelineRow;
  if (nextProjectId === null) {
    nextTimelineRow = null;
  } else if (input.timelineRow !== undefined) {
    nextTimelineRow = input.timelineRow;
  } else if (nextDueDate === null) {
    nextTimelineRow = null;
  } else if (projectChanged || dueDateChanged) {
    nextTimelineRow = await findFirstFreeTimelineRow(
      actor,
      nextProjectId,
      nextDueDate,
      existing.id,
    );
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
    projectId?: string | null;
    timelineRow?: number | null;
  } = {
    status: nextStatus,
    dueDate: nextDueDate,
    rolledFrom: nextRolledFrom,
    completedAt: nextCompletedAt,
  };

  if (projectChanged) {
    updateData.projectId = nextProjectId;
  }
  if (nextTimelineRow !== existing.timelineRow) {
    updateData.timelineRow = nextTimelineRow;
  }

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
