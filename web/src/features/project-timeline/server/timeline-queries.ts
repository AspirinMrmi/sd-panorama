import type { Prisma } from "@/generated/prisma/client";
import type { Actor } from "@/lib/authorization";
import type { TodoProjectOption } from "@/features/todos/todo-domain";
import {
  resolveTeamTodayYmd,
  todoSelect,
  toTodoView,
} from "@/features/todos/server/todo-queries";
import {
  createDefaultTimelineView,
  getTimelineWeekdayIndex,
  parseCustomHolidays,
  parseRowMeta,
  type ProjectTimelinePageData,
  type ProjectTimelineView,
} from "../timeline-domain";
import type { UpdateProjectTimelineInput } from "../timeline-schemas";

export type TimelineQueryErrorCode = "PROJECT_NOT_FOUND" | "FORBIDDEN";

export class TimelineQueryError extends Error {
  constructor(readonly code: TimelineQueryErrorCode) {
    super(code);
    this.name = "TimelineQueryError";
  }
}

type SelectedTimelineRow = {
  projectId: string;
  anchorWeekIdx: number;
  anchorDayIdx: number;
  anchorDate: string;
  fillMode: string;
  weeksCount: number;
  rowsPerWeek: number;
  day0Date: string | null;
  minNegativeDay: number | null;
  dateFormat: string;
  rowMeta: unknown;
  customHolidays: unknown;
};

const timelineSelect = {
  projectId: true,
  anchorWeekIdx: true,
  anchorDayIdx: true,
  anchorDate: true,
  fillMode: true,
  weeksCount: true,
  rowsPerWeek: true,
  day0Date: true,
  minNegativeDay: true,
  dateFormat: true,
  rowMeta: true,
  customHolidays: true,
} as const;

function toTimelineView(row: SelectedTimelineRow): ProjectTimelineView {
  return {
    projectId: row.projectId,
    anchorWeekIdx: row.anchorWeekIdx,
    anchorDayIdx: row.anchorDayIdx,
    anchorDate: row.anchorDate,
    fillMode: row.fillMode === "both" ? "both" : "forward",
    weeksCount: row.weeksCount,
    rowsPerWeek: row.rowsPerWeek,
    day0Date: row.day0Date ?? null,
    minNegativeDay: row.minNegativeDay ?? null,
    dateFormat: row.dateFormat === "dot" ? "dot" : "dash",
    rowMeta: parseRowMeta(row.rowMeta),
    customHolidays: parseCustomHolidays(row.customHolidays),
  };
}

/**
 * 列出当前登录用户本人负责的进行中项目，供 Todo 绑定与 Timeline 顶部切换下拉使用。
 */
export async function listOwnedProjectOptions(
  actor: Actor,
): Promise<TodoProjectOption[]> {
  const { db } = await import("@/lib/db");

  const rows = await db.project.findMany({
    where: {
      ownerId: actor.id,
      teamId: actor.teamId,
      status: "ACTIVE",
    },
    orderBy: [{ updatedAt: "desc" }],
    select: {
      id: true,
      code: true,
      name: true,
      timeline: {
        select: { day0Date: true },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    name: row.name,
    day0Date: row.timeline?.day0Date ?? null,
  }));
}

/**
 * 读取指定项目的 Timeline 页面数据（同团队隔离）。
 * 仅项目负责人可编辑；ADMIN / SUPERVISOR 可只读查看同团队他人项目；其他成员抛出 FORBIDDEN。
 * 若尚未落库 ProjectTimeline 记录，则返回懒加载默认视图（不隐式写入）。
 */
export async function getProjectTimelinePageData(
  actor: Actor,
  projectId: string,
  now: Date = new Date(),
): Promise<ProjectTimelinePageData> {
  const { db } = await import("@/lib/db");

  const project = await db.project.findFirst({
    where: {
      id: projectId,
      teamId: actor.teamId,
    },
    select: {
      id: true,
      code: true,
      name: true,
      customer: true,
      ownerId: true,
      owner: { select: { name: true } },
      timeline: { select: timelineSelect },
    },
  });

  if (!project) {
    throw new TimelineQueryError("PROJECT_NOT_FOUND");
  }

  const canEdit = project.ownerId === actor.id;
  if (!canEdit && actor.role !== "ADMIN" && actor.role !== "SUPERVISOR") {
    throw new TimelineQueryError("FORBIDDEN");
  }

  const [todayYmd, todoRows, projectOptions] = await Promise.all([
    resolveTeamTodayYmd(actor.teamId, now),
    db.todoItem.findMany({
      where: {
        projectId: project.id,
        ownerId: project.ownerId,
        teamId: actor.teamId,
      },
      orderBy: [{ dueDate: "asc" }, { timelineRow: "asc" }, { createdAt: "asc" }],
      select: todoSelect,
    }),
    listOwnedProjectOptions(actor),
  ]);

  const timeline = project.timeline
    ? toTimelineView(project.timeline)
    : createDefaultTimelineView(project.id, todayYmd);

  return {
    todayYmd,
    project: {
      id: project.id,
      code: project.code,
      name: project.name,
      customer: project.customer,
      ownerId: project.ownerId,
      ownerName: project.owner.name,
    },
    canEdit,
    timeline,
    todos: todoRows.map(toTodoView),
    projectOptions,
  };
}

/**
 * 创建或局部更新项目 Timeline 配置（仅限同团队项目负责人）。
 * 不会移动或修改已有 TodoItem.dueDate——所有项目待办保持绑定在绝对日期上。
 */
export async function upsertProjectTimeline(
  actor: Actor,
  input: UpdateProjectTimelineInput,
  now: Date = new Date(),
): Promise<ProjectTimelineView> {
  const { db } = await import("@/lib/db");
  const { Prisma } = await import("@/generated/prisma/client");

  const project = await db.project.findFirst({
    where: {
      id: input.projectId,
      teamId: actor.teamId,
    },
    select: { id: true, ownerId: true },
  });

  if (!project) {
    throw new TimelineQueryError("PROJECT_NOT_FOUND");
  }
  if (project.ownerId !== actor.id) {
    throw new TimelineQueryError("FORBIDDEN");
  }

  const todayYmd = await resolveTeamTodayYmd(actor.teamId, now);
  const defaults = createDefaultTimelineView(project.id, todayYmd);

  const rowMetaJson =
    input.rowMeta !== undefined
      ? (() => {
          const cleaned = parseRowMeta(input.rowMeta);
          return Object.keys(cleaned).length > 0
            ? (cleaned as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull;
        })()
      : undefined;

  const customHolidaysJson =
    input.customHolidays !== undefined
      ? (() => {
          const cleaned = parseCustomHolidays(input.customHolidays);
          return cleaned.length > 0
            ? (cleaned as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull;
        })()
      : undefined;

  const updateData: Prisma.ProjectTimelineUpdateInput = {};
  if (input.anchorWeekIdx !== undefined) {
    updateData.anchorWeekIdx = input.anchorWeekIdx;
  }
  if (input.anchorDayIdx !== undefined) {
    updateData.anchorDayIdx = input.anchorDayIdx;
  }
  if (input.anchorDate !== undefined) {
    updateData.anchorDate = input.anchorDate;
    updateData.anchorDayIdx = getTimelineWeekdayIndex(input.anchorDate);
  }
  if (input.fillMode !== undefined) {
    updateData.fillMode = input.fillMode;
  }
  if (input.weeksCount !== undefined) {
    updateData.weeksCount = input.weeksCount;
  }
  if (input.rowsPerWeek !== undefined) {
    updateData.rowsPerWeek = input.rowsPerWeek;
  }
  if (input.day0Date !== undefined) {
    updateData.day0Date = input.day0Date;
  }
  if (input.minNegativeDay !== undefined) {
    updateData.minNegativeDay = input.minNegativeDay;
  }
  if (input.dateFormat !== undefined) {
    updateData.dateFormat = input.dateFormat;
  }
  if (rowMetaJson !== undefined) {
    updateData.rowMeta = rowMetaJson;
  }
  if (customHolidaysJson !== undefined) {
    updateData.customHolidays = customHolidaysJson;
  }

  const saved = await db.projectTimeline.upsert({
    where: { projectId: project.id },
    create: {
      projectId: project.id,
      anchorWeekIdx: input.anchorWeekIdx ?? defaults.anchorWeekIdx,
      anchorDayIdx: input.anchorDate
        ? getTimelineWeekdayIndex(input.anchorDate)
        : (input.anchorDayIdx ?? defaults.anchorDayIdx),
      anchorDate: input.anchorDate ?? defaults.anchorDate,
      fillMode: input.fillMode ?? defaults.fillMode,
      weeksCount: input.weeksCount ?? defaults.weeksCount,
      rowsPerWeek: input.rowsPerWeek ?? defaults.rowsPerWeek,
      day0Date: input.day0Date ?? defaults.day0Date,
      minNegativeDay: input.minNegativeDay ?? defaults.minNegativeDay,
      dateFormat: input.dateFormat ?? defaults.dateFormat,
      rowMeta: rowMetaJson ?? Prisma.DbNull,
      customHolidays: customHolidaysJson ?? Prisma.DbNull,
    },
    update: updateData,
    select: timelineSelect,
  });

  return toTimelineView(saved);
}
