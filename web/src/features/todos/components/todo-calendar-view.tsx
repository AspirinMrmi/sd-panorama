"use client";

import { useDraggable, useDroppable } from "@dnd-kit/core";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import Link from "next/link";
import { computeDayOffset } from "@/features/project-timeline/timeline-domain";
import {
  addDaysYmd,
  filterMonthGridWeekdays,
  formatWeekdayCn,
  getMondayOfWeek,
  getMonthGridDates,
  sortTasksCompletedFirst,
  type MonthGridCell,
  type TodoPriority,
  type TodoView,
} from "@/features/todos/todo-domain";
import { cn } from "@/lib/utils";
import {
  PRIORITY_UI,
  TodoCircleButton,
  TodoPriorityBadge,
  TodoRolledIndicator,
} from "./todo-circle-button";
import { TodoInlineCreate } from "./todo-inline-create";
import { TodoTitle } from "./todo-title";

export type CalendarInlineScope = "month" | "week" | "unscheduled";

export type WorkspaceInlineCreateState = {
  scope: "month" | "week" | "unscheduled" | "list-group";
  targetDate: string | null;
} | null;

type TodoCalendarViewProps = {
  todayYmd: string;
  cursorDate: string;
  calendarMode: "month" | "week";
  hideWeekends: boolean;
  showUnscheduledPanel: boolean;
  todos: TodoView[];
  inlineCreate: WorkspaceInlineCreateState;
  flashedIds: ReadonlySet<string>;
  isDragging: boolean;
  allowPastCreate?: boolean;
  onShiftPeriod: (dir: -1 | 1) => void;
  onGoToToday: () => void;
  onSetCalendarMode: (mode: "month" | "week") => void;
  onToggleHideWeekends: () => void;
  onToggleUnscheduledPanel: () => void;
  onOpenInlineCreate: (
    scope: CalendarInlineScope,
    targetDate: string | null,
  ) => void;
  onCommitInlineCreate: (
    dueDate: string | null,
    title: string,
    priority: TodoPriority | null,
  ) => void;
  onCancelInlineCreate: () => void;
  onToggleTodo: (todo: TodoView) => void;
  onEditTodo: (todo: TodoView) => void;
  onOpenDaySheet: (ymd: string) => void;
};

const WEEKDAY_HEADERS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

function parseYmdParts(ymd: string): [number, number, number] {
  const [y, m, d] = ymd.split("-").map(Number);
  return [y, m, d];
}

function DraggableCalendarTask({
  todo,
  compact,
  flashed,
  onToggleTodo,
  onEditTodo,
}: {
  todo: TodoView;
  compact: boolean;
  flashed: boolean;
  onToggleTodo: (todo: TodoView) => void;
  onEditTodo: (todo: TodoView) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `todo:${todo.id}`,
    data: { todo },
    disabled: todo.id.startsWith("optimistic-"),
  });

  const done = todo.status === "COMPLETED";
  const priorityClass = todo.priority
    ? PRIORITY_UI[todo.priority].leftBorderClass
    : undefined;
  const timelineHref =
    todo.projectId && todo.projectCode
      ? `/projects/${todo.projectId}/timeline${todo.dueDate ? `?date=${todo.dueDate}&todoId=${todo.id}` : `?todoId=${todo.id}`}`
      : null;
  const dayOffset = todo.projectId
    ? computeDayOffset(todo.projectDay0Date, todo.dueDate)
    : null;
  const compactTooltip = [
    todo.projectCode ? `[${todo.projectCode}]` : null,
    dayOffset ? dayOffset.text : null,
    todo.title,
    todo.notes ? `· ${todo.notes}` : null,
  ]
    .filter(Boolean)
    .join(" ");

  if (compact) {
    return (
      <div
        ref={setNodeRef}
        data-todo-card="true"
        {...listeners}
        {...attributes}
        onClick={() => onEditTodo(todo)}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && e.key === "Enter") {
            onEditTodo(todo);
          }
        }}
        title={compactTooltip}
        className={cn(
          "group/pill flex cursor-grab items-center gap-1.5 rounded border border-border bg-surface-2 px-1.5 py-1 transition-colors hover:border-brand active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
          priorityClass,
          flashed && "sd-todo-flash",
          isDragging && "opacity-40",
        )}
      >
        <TodoCircleButton
          status={todo.status}
          title={todo.title}
          onClick={() => onToggleTodo(todo)}
        />
        <span
          className={cn(
            "min-w-0 flex-1 truncate text-xs",
            done ? "line-through text-muted-foreground" : "text-foreground",
          )}
        >
          <TodoTitle
            title={todo.title}
            titleRuns={todo.titleRuns}
            done={done}
          />
        </span>
        {timelineHref ? (
          <Link
            href={timelineHref}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            title={
              dayOffset
                ? `${todo.projectCode} · ${dayOffset.text}（进入 Timeline）`
                : `进入 ${todo.projectCode} Timeline`
            }
            className="inline-flex shrink-0 items-center rounded bg-brand-muted px-1 py-0.5 font-mono text-[10px] leading-none font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            {todo.projectCode}
          </Link>
        ) : (
          <TodoRolledIndicator
            rolledFrom={todo.rolledFrom}
            dueDate={todo.dueDate}
            status={todo.status}
          />
        )}
        <TodoPriorityBadge priority={todo.priority} />
      </div>
    );
  }

  const showCardMeta = Boolean(
    timelineHref ||
      dayOffset ||
      todo.priority ||
      (!todo.projectId && todo.rolledFrom && todo.status === "IN_PROGRESS"),
  );

  return (
    <div
      ref={setNodeRef}
      data-todo-card="true"
      {...listeners}
      {...attributes}
      onClick={() => onEditTodo(todo)}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && e.key === "Enter") {
          onEditTodo(todo);
        }
      }}
      className={cn(
        "cursor-grab rounded-md border border-border bg-surface-2 p-2.5 transition-colors hover:border-brand active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
        priorityClass,
        flashed && "sd-todo-flash",
        isDragging && "opacity-40",
      )}
    >
      <div className="flex items-start gap-2">
        <span className="mt-0.5">
          <TodoCircleButton
            status={todo.status}
            title={todo.title}
            onClick={() => onToggleTodo(todo)}
          />
        </span>
        <p
          className={cn(
            "min-w-0 flex-1 text-xs font-medium leading-snug",
            done ? "line-through text-muted-foreground" : "text-foreground",
          )}
        >
          <TodoTitle
            title={todo.title}
            titleRuns={todo.titleRuns}
            done={done}
          />
        </p>
      </div>
      {showCardMeta ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 pl-6">
          {timelineHref ? (
            <Link
              href={timelineHref}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              title={
                todo.projectName
                  ? `进入 ${todo.projectCode} · ${todo.projectName} Timeline`
                  : `进入 ${todo.projectCode} Timeline`
              }
              className="inline-flex items-center rounded bg-brand-muted px-1.5 py-0.5 font-mono text-[10px] leading-none font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              {todo.projectCode}
            </Link>
          ) : null}
          {dayOffset ? (
            <span className="inline-flex items-center rounded border border-border bg-surface-1 px-1 py-0.5 font-mono text-[10px] leading-none font-medium text-muted-foreground">
              {dayOffset.text}
            </span>
          ) : null}
          <TodoPriorityBadge priority={todo.priority} />
          {!todo.projectId ? (
            <TodoRolledIndicator
              rolledFrom={todo.rolledFrom}
              dueDate={todo.dueDate}
              status={todo.status}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function UnscheduledToolbarButton({
  count,
  active,
  isDragging,
  onClick,
}: {
  count: number;
  active: boolean;
  isDragging: boolean;
  onClick: () => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: "unscheduled-toolbar",
    data: { dueDate: null },
  });

  return (
    <button
      ref={setNodeRef}
      type="button"
      onClick={onClick}
      title="展开待排期面板，或直接将日历任务拖到此处清空日期"
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
        isDragging && isOver
          ? "border-brand bg-brand-muted/70 text-brand outline-2 outline-dashed outline-brand -outline-offset-2"
          : active
            ? "border-brand bg-brand-muted text-brand"
            : "border-border bg-surface-2 text-foreground hover:bg-muted",
      )}
    >
      待排期 ({count})
    </button>
  );
}

function MonthDayCell({
  cell,
  todayYmd,
  dayTasks,
  isInlineOpenHere,
  flashedIds,
  isDragging,
  allowPastCreate,
  onOpenInlineCreate,
  onCommitInlineCreate,
  onCancelInlineCreate,
  onToggleTodo,
  onEditTodo,
  onOpenDaySheet,
}: {
  cell: MonthGridCell;
  todayYmd: string;
  dayTasks: TodoView[];
  isInlineOpenHere: boolean;
  flashedIds: ReadonlySet<string>;
  isDragging: boolean;
  allowPastCreate: boolean;
  onOpenInlineCreate: (scope: "month", targetDate: string) => void;
  onCommitInlineCreate: (
    dueDate: string | null,
    title: string,
    priority: TodoPriority | null,
  ) => void;
  onCancelInlineCreate: () => void;
  onToggleTodo: (todo: TodoView) => void;
  onEditTodo: (todo: TodoView) => void;
  onOpenDaySheet: (ymd: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `date:${cell.ymd}`,
    data: { dueDate: cell.ymd },
  });

  const isToday = cell.ymd === todayYmd;
  const isPast = cell.ymd < todayYmd;
  const canCreateHere = !isPast || allowPastCreate;
  const maxShow = isInlineOpenHere ? 3 : 4;
  const visibleTasks = dayTasks.slice(0, maxShow);
  const overflowCount = dayTasks.length - visibleTasks.length;

  return (
    <div
      ref={setNodeRef}
      data-day-cell={cell.ymd}
      onDoubleClick={(e) => {
        if (!canCreateHere) return;
        const target = e.target as HTMLElement | null;
        if (
          target?.closest?.("[data-todo-card], button, .sd-inline-create")
        ) {
          return;
        }
        onOpenInlineCreate("month", cell.ymd);
      }}
      className={cn(
        "group/day flex min-h-[126px] flex-col gap-1 border-r border-b border-border p-1.5 transition-colors",
        isDragging && isOver
          ? "bg-brand-muted/70 outline-2 outline-dashed outline-brand -outline-offset-2"
          : isToday
            ? "bg-brand-muted/35"
            : cell.isWeekend
              ? "bg-surface-1"
              : "bg-surface-2",
        isToday && "ring-1 ring-inset ring-brand",
      )}
    >
      <div className="flex items-center justify-between gap-1">
        <button
          type="button"
          onClick={() => onOpenDaySheet(cell.ymd)}
          title={`查看 ${cell.ymd} 当日任务`}
          aria-label={`查看 ${cell.ymd} 当日任务`}
          className={cn(
            "font-mono text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
            isToday
              ? "inline-flex size-6 items-center justify-center rounded-full bg-brand font-semibold text-brand-fg"
              : cn(
                  "inline-flex items-center justify-center rounded px-1.5 py-0.5 font-medium hover:bg-muted",
                  cell.inMonth
                    ? isPast
                      ? "text-muted-foreground"
                      : "text-foreground"
                    : "text-muted-foreground opacity-45",
                ),
          )}
        >
          {cell.dayOfMonth === 1
            ? `${cell.monthNumber}/${cell.dayOfMonth}`
            : cell.dayOfMonth}
        </button>

        {canCreateHere ? (
          <button
            type="button"
            data-inline-trigger="true"
            onClick={() => onOpenInlineCreate("month", cell.ymd)}
            title={`在 ${cell.ymd} 行内新建`}
            aria-label={`在 ${cell.ymd} 行内新建`}
            className="flex size-5 items-center justify-center rounded text-muted-foreground opacity-100 transition-opacity hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/day:opacity-100 [@media(hover:hover)]:group-focus-within/day:opacity-100"
          >
            <Plus className="size-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {isInlineOpenHere ? (
          <TodoInlineCreate
            compact
            onSubmit={(title, priority) =>
              onCommitInlineCreate(cell.ymd, title, priority)
            }
            onCancel={onCancelInlineCreate}
          />
        ) : null}

        {visibleTasks.map((t) => (
          <DraggableCalendarTask
            key={t.id}
            todo={t}
            compact
            flashed={flashedIds.has(t.id)}
            onToggleTodo={onToggleTodo}
            onEditTodo={onEditTodo}
          />
        ))}

        {overflowCount > 0 ? (
          <button
            type="button"
            onClick={() => onOpenDaySheet(cell.ymd)}
            className="w-full rounded px-1.5 py-0.5 text-left text-xs font-medium text-brand transition-colors hover:bg-brand-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            +{overflowCount} 更多
          </button>
        ) : null}
      </div>
    </div>
  );
}

function WeekDayColumn({
  ymd,
  isWeekend,
  todayYmd,
  dayTasks,
  isInlineOpenHere,
  flashedIds,
  isDragging,
  allowPastCreate,
  onOpenInlineCreate,
  onCommitInlineCreate,
  onCancelInlineCreate,
  onToggleTodo,
  onEditTodo,
  onOpenDaySheet,
}: {
  ymd: string;
  isWeekend: boolean;
  todayYmd: string;
  dayTasks: TodoView[];
  isInlineOpenHere: boolean;
  flashedIds: ReadonlySet<string>;
  isDragging: boolean;
  allowPastCreate: boolean;
  onOpenInlineCreate: (scope: "week", targetDate: string) => void;
  onCommitInlineCreate: (
    dueDate: string | null,
    title: string,
    priority: TodoPriority | null,
  ) => void;
  onCancelInlineCreate: () => void;
  onToggleTodo: (todo: TodoView) => void;
  onEditTodo: (todo: TodoView) => void;
  onOpenDaySheet: (ymd: string) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `date:${ymd}`,
    data: { dueDate: ymd },
  });

  const [, month, day] = parseYmdParts(ymd);
  const isToday = ymd === todayYmd;
  const isPast = ymd < todayYmd;
  const canCreateHere = !isPast || allowPastCreate;

  return (
    <div
      ref={setNodeRef}
      data-week-col={ymd}
      className={cn(
        "flex min-h-[420px] flex-col border-r border-border transition-colors last:border-r-0",
        isDragging && isOver
          ? "bg-brand-muted/70 outline-2 outline-dashed outline-brand -outline-offset-2"
          : isWeekend
            ? "bg-surface-1"
            : "bg-surface-2",
        isToday && "ring-1 ring-inset ring-brand",
      )}
    >
      <div
        className={cn(
          "flex items-center justify-between border-b border-border px-2.5 py-2",
          isToday && "bg-brand-muted/40",
        )}
      >
        <button
          type="button"
          onClick={() => onOpenDaySheet(ymd)}
          aria-label={`查看 ${ymd} 当日任务`}
          className="flex items-center gap-1.5 text-xs font-medium text-foreground hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <span>{formatWeekdayCn(ymd)}</span>
          <span
            className={cn(
              "font-mono",
              isToday
                ? "inline-flex size-5 items-center justify-center rounded-full bg-brand text-brand-fg"
                : "text-muted-foreground",
            )}
          >
            {month}/{day}
          </span>
        </button>
        <span className="font-mono text-xs text-muted-foreground">
          {dayTasks.length}
        </span>
      </div>

      <div className="flex-1 space-y-2 p-2">
        {isInlineOpenHere ? (
          <TodoInlineCreate
            compact
            onSubmit={(title, priority) =>
              onCommitInlineCreate(ymd, title, priority)
            }
            onCancel={onCancelInlineCreate}
          />
        ) : null}

        {dayTasks.length > 0 ? (
          dayTasks.map((t) => (
            <DraggableCalendarTask
              key={t.id}
              todo={t}
              compact={false}
              flashed={flashedIds.has(t.id)}
              onToggleTodo={onToggleTodo}
              onEditTodo={onEditTodo}
            />
          ))
        ) : !isInlineOpenHere ? (
          <div className="py-8 text-center text-xs text-muted-foreground">
            暂无待办
          </div>
        ) : null}
      </div>

      {canCreateHere && !isInlineOpenHere ? (
        <div className="border-t border-border p-2">
          <button
            type="button"
            data-inline-trigger="true"
            onClick={() => onOpenInlineCreate("week", ymd)}
            className="h-7 w-full rounded border border-dashed border-border text-xs text-muted-foreground transition-colors hover:border-brand hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            + 添加
          </button>
        </div>
      ) : null}
    </div>
  );
}

function UnscheduledPanel({
  todos,
  isInlineOpenHere,
  flashedIds,
  isDragging,
  onOpenInlineCreate,
  onCommitInlineCreate,
  onCancelInlineCreate,
  onToggleTodo,
  onEditTodo,
}: {
  todos: TodoView[];
  isInlineOpenHere: boolean;
  flashedIds: ReadonlySet<string>;
  isDragging: boolean;
  onOpenInlineCreate: () => void;
  onCommitInlineCreate: (
    dueDate: string | null,
    title: string,
    priority: TodoPriority | null,
  ) => void;
  onCancelInlineCreate: () => void;
  onToggleTodo: (todo: TodoView) => void;
  onEditTodo: (todo: TodoView) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: "unscheduled-panel",
    data: { dueDate: null },
  });

  return (
    <aside
      ref={setNodeRef}
      aria-label="待排期任务面板"
      className={cn(
        "flex w-full shrink-0 flex-col self-start rounded-lg border border-border transition-colors lg:w-[260px]",
        isDragging && isOver
          ? "bg-brand-muted/70 outline-2 outline-dashed outline-brand -outline-offset-2"
          : "bg-surface-2",
      )}
    >
      <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5">
        <div>
          <h3 className="text-xs font-semibold text-foreground">待排期</h3>
          <p className="text-xs text-muted-foreground">可拖入日历指定日期</p>
        </div>
        <button
          type="button"
          data-inline-trigger="true"
          onClick={onOpenInlineCreate}
          title="在待排期下新建"
          aria-label="在待排期下新建"
          className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <Plus className="size-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="max-h-[540px] space-y-2 overflow-y-auto p-2.5">
        {isInlineOpenHere ? (
          <TodoInlineCreate
            compact
            onSubmit={(title, priority) =>
              onCommitInlineCreate(null, title, priority)
            }
            onCancel={onCancelInlineCreate}
          />
        ) : null}

        {todos.length > 0 ? (
          todos.map((t) => (
            <DraggableCalendarTask
              key={t.id}
              todo={t}
              compact={false}
              flashed={flashedIds.has(t.id)}
              onToggleTodo={onToggleTodo}
              onEditTodo={onEditTodo}
            />
          ))
        ) : !isInlineOpenHere ? (
          <p className="py-6 text-center text-xs text-muted-foreground">
            暂无待排期任务，可将日历任务拖到这里
          </p>
        ) : null}
      </div>
    </aside>
  );
}

/**
 * 待办清单日历视图：支持月视图（默认）与周视图、可折叠待排期面板、原地行内新建及跨天拖拽改期。
 */
export function TodoCalendarView({
  todayYmd,
  cursorDate,
  calendarMode,
  hideWeekends,
  showUnscheduledPanel,
  todos,
  inlineCreate,
  flashedIds,
  isDragging,
  allowPastCreate = false,
  onShiftPeriod,
  onGoToToday,
  onSetCalendarMode,
  onToggleHideWeekends,
  onToggleUnscheduledPanel,
  onOpenInlineCreate,
  onCommitInlineCreate,
  onCancelInlineCreate,
  onToggleTodo,
  onEditTodo,
  onOpenDaySheet,
}: TodoCalendarViewProps) {
  const [cursorYear, cursorMonth] = parseYmdParts(cursorDate);
  const monYmd = getMondayOfWeek(cursorDate);
  const weekEndYmd = addDaysYmd(monYmd, hideWeekends ? 4 : 6);
  const [monY, monM, monD] = parseYmdParts(monYmd);
  const [endY, endM, endD] = parseYmdParts(weekEndYmd);

  const periodTitle =
    calendarMode === "month"
      ? `${cursorYear}年 ${cursorMonth}月`
      : `${monY}年 ${monM}月${monD}日 – ${
          endY !== monY ? `${endY}年 ` : ""
        }${endM}月${endD}日`;

  const byDate = new Map<string, TodoView[]>();
  const unscheduled: TodoView[] = [];
  for (const t of todos) {
    if (!t.dueDate) {
      unscheduled.push(t);
    } else {
      const list = byDate.get(t.dueDate);
      if (list) list.push(t);
      else byDate.set(t.dueDate, [t]);
    }
  }
  const sortedUnscheduled = sortTasksCompletedFirst(unscheduled);

  const allMonthCells =
    calendarMode === "month"
      ? getMonthGridDates(cursorYear, cursorMonth - 1)
      : [];
  const monthCells = hideWeekends
    ? filterMonthGridWeekdays(allMonthCells)
    : allMonthCells;
  const visibleHeaders = hideWeekends
    ? WEEKDAY_HEADERS.slice(0, 5)
    : WEEKDAY_HEADERS;

  const weekDates =
    calendarMode === "week"
      ? Array.from({ length: hideWeekends ? 5 : 7 }, (_, idx) =>
          addDaysYmd(monYmd, idx),
        )
      : [];

  const hiddenWeekendTaskCount =
    calendarMode === "month"
      ? allMonthCells.reduce(
          (sum, cell) =>
            sum +
            (cell.isWeekend && cell.inMonth
              ? (byDate.get(cell.ymd)?.length ?? 0)
              : 0),
          0,
        )
      : (byDate.get(addDaysYmd(monYmd, 5))?.length ?? 0) +
        (byDate.get(addDaysYmd(monYmd, 6))?.length ?? 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-2 px-4 py-2.5 sm:px-5">
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center overflow-hidden rounded-md border border-border bg-surface-2">
            <button
              type="button"
              onClick={() => onShiftPeriod(-1)}
              aria-label="上一周期"
              className="flex size-7 items-center justify-center border-r border-border text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <ChevronLeft className="size-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onShiftPeriod(1)}
              aria-label="下一周期"
              className="flex size-7 items-center justify-center text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <ChevronRight className="size-3.5" aria-hidden="true" />
            </button>
          </div>
          <h2 className="px-1 font-mono text-sm font-semibold text-foreground">
            {periodTitle}
          </h2>
          <button
            type="button"
            onClick={onGoToToday}
            className="h-7 rounded-md border border-border bg-surface-2 px-2.5 text-xs font-medium text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            今天
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="hidden items-center gap-1 text-xs text-muted-foreground lg:inline-flex">
            点日期格「+」直接新建 · 拖拽任务可跨天改期
          </span>

          <UnscheduledToolbarButton
            count={sortedUnscheduled.length}
            active={showUnscheduledPanel}
            isDragging={isDragging}
            onClick={onToggleUnscheduledPanel}
          />

          <button
            type="button"
            aria-pressed={hideWeekends}
            onClick={onToggleHideWeekends}
            title={
              hideWeekends && hiddenWeekendTaskCount > 0
                ? `当前周期周末有 ${hiddenWeekendTaskCount} 项待办，点击显示周六和周日`
                : hideWeekends
                  ? "点击显示周六和周日"
                  : "隐藏周六和周日"
            }
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
              hideWeekends
                ? "border-brand bg-brand-muted text-brand"
                : "border-border bg-surface-2 text-foreground hover:bg-muted",
            )}
          >
            {hideWeekends && hiddenWeekendTaskCount > 0 ? (
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-brand"
              />
            ) : null}
            隐藏周末
          </button>

          <div
            className="inline-flex rounded-md border border-border bg-muted p-0.5"
            role="group"
            aria-label="日历粒度"
          >
            <button
              type="button"
              aria-pressed={calendarMode === "month"}
              onClick={() => onSetCalendarMode("month")}
              className={cn(
                "rounded px-2.5 py-0.5 text-xs font-medium transition-colors",
                calendarMode === "month"
                  ? "bg-surface-2 text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              月
            </button>
            <button
              type="button"
              aria-pressed={calendarMode === "week"}
              onClick={() => onSetCalendarMode("week")}
              className={cn(
                "rounded px-2.5 py-0.5 text-xs font-medium transition-colors",
                calendarMode === "week"
                  ? "bg-surface-2 text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              周
            </button>
          </div>
        </div>
      </div>

      <div className="flex flex-col items-start gap-4 p-4 sm:p-5 lg:flex-row">
        {calendarMode === "month" ? (
          <div className="min-w-0 flex-1 overflow-x-auto">
            <div
              className={cn(
                "overflow-hidden rounded-lg border border-border bg-surface-2",
                hideWeekends ? "min-w-[600px]" : "min-w-[780px]",
              )}
            >
              <div
                className={cn(
                  "grid",
                  hideWeekends ? "grid-cols-5" : "grid-cols-7",
                )}
              >
                {visibleHeaders.map((w, idx) => (
                  <div
                    key={w}
                    className={cn(
                      "border-r border-b border-border px-2.5 py-2 text-xs font-medium text-muted-foreground last:border-r-0",
                      !hideWeekends && idx >= 5
                        ? "bg-surface-1"
                        : "bg-surface-2",
                    )}
                  >
                    {w}
                  </div>
                ))}
              </div>
              <div
                className={cn(
                  "grid",
                  hideWeekends
                    ? "grid-cols-5 [&>*:nth-child(5n)]:border-r-0"
                    : "grid-cols-7 [&>*:nth-child(7n)]:border-r-0",
                )}
              >
                {monthCells.map((cell) => {
                  const dayTasks = sortTasksCompletedFirst(
                    byDate.get(cell.ymd) ?? [],
                  );
                  const isInlineOpenHere = Boolean(
                    inlineCreate &&
                      inlineCreate.scope === "month" &&
                      inlineCreate.targetDate === cell.ymd,
                  );
                  return (
                    <MonthDayCell
                      key={cell.ymd}
                      cell={cell}
                      todayYmd={todayYmd}
                      dayTasks={dayTasks}
                      isInlineOpenHere={isInlineOpenHere}
                      flashedIds={flashedIds}
                      isDragging={isDragging}
                      allowPastCreate={allowPastCreate}
                      onOpenInlineCreate={onOpenInlineCreate}
                      onCommitInlineCreate={onCommitInlineCreate}
                      onCancelInlineCreate={onCancelInlineCreate}
                      onToggleTodo={onToggleTodo}
                      onEditTodo={onEditTodo}
                      onOpenDaySheet={onOpenDaySheet}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="min-w-0 flex-1 overflow-x-auto">
            <div
              className={cn(
                "grid overflow-hidden rounded-lg border border-border bg-surface-2",
                hideWeekends
                  ? "min-w-[640px] grid-cols-5"
                  : "min-w-[840px] grid-cols-7",
              )}
            >
              {weekDates.map((ymd, idx) => {
                const dayTasks = sortTasksCompletedFirst(
                  byDate.get(ymd) ?? [],
                );
                const isInlineOpenHere = Boolean(
                  inlineCreate &&
                    inlineCreate.scope === "week" &&
                    inlineCreate.targetDate === ymd,
                );
                return (
                  <WeekDayColumn
                    key={ymd}
                    ymd={ymd}
                    isWeekend={idx >= 5}
                    todayYmd={todayYmd}
                    dayTasks={dayTasks}
                    isInlineOpenHere={isInlineOpenHere}
                    flashedIds={flashedIds}
                    isDragging={isDragging}
                    allowPastCreate={allowPastCreate}
                    onOpenInlineCreate={onOpenInlineCreate}
                    onCommitInlineCreate={onCommitInlineCreate}
                    onCancelInlineCreate={onCancelInlineCreate}
                    onToggleTodo={onToggleTodo}
                    onEditTodo={onEditTodo}
                    onOpenDaySheet={onOpenDaySheet}
                  />
                );
              })}
            </div>
          </div>
        )}

        {showUnscheduledPanel ? (
          <UnscheduledPanel
            todos={sortedUnscheduled}
            isInlineOpenHere={Boolean(
              inlineCreate && inlineCreate.scope === "unscheduled",
            )}
            flashedIds={flashedIds}
            isDragging={isDragging}
            onOpenInlineCreate={() => onOpenInlineCreate("unscheduled", null)}
            onCommitInlineCreate={onCommitInlineCreate}
            onCancelInlineCreate={onCancelInlineCreate}
            onToggleTodo={onToggleTodo}
            onEditTodo={onEditTodo}
          />
        ) : null}
      </div>
    </div>
  );
}
