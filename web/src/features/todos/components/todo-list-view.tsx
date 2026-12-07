"use client";

import { useState, type CSSProperties, type RefObject } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { FileText, GripVertical, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  formatMonthDayCn,
  formatWeekdayCn,
  sortTasksCompletedFirst,
  type TodoPriority,
  type TodoView,
} from "@/features/todos/todo-domain";
import { cn } from "@/lib/utils";
import {
  PRIORITY_UI,
  TodoCircleButton,
  TodoRolledIndicator,
} from "./todo-circle-button";
import { TodoInlineCreate } from "./todo-inline-create";
import { TodoTitle } from "./todo-title";
import type { WorkspaceInlineCreateState } from "./todo-calendar-view";

type TodoListViewProps = {
  todayYmd: string;
  todos: TodoView[];
  listGroupBy: "date" | "none";
  showCompleted: boolean;
  canReorder: boolean;
  isTodayAllDone: boolean;
  inlineCreate: WorkspaceInlineCreateState;
  flashedIds: ReadonlySet<string>;
  quickInputRef: RefObject<HTMLInputElement | null>;
  onSetListGroupBy: (group: "date" | "none") => void;
  onSetShowCompleted: (checked: boolean) => void;
  onReorderTodos: (orderedIds: string[]) => void;
  onQuickCreate: (
    title: string,
    priority: TodoPriority | null,
    dueDate: string | null,
  ) => void;
  onOpenInlineCreate: (scope: "list-group", targetDate: string | null) => void;
  onCommitInlineCreate: (
    dueDate: string | null,
    title: string,
    priority: TodoPriority | null,
  ) => void;
  onCancelInlineCreate: () => void;
  onToggleTodo: (todo: TodoView) => void;
  onChangePriority: (todo: TodoView, priority: TodoPriority | null) => void;
  onEditTodo: (todo: TodoView) => void;
  onRequestDelete: (todo: TodoView) => void;
};

type ListSectionProps = {
  dndId: string;
  title: string | null;
  items: TodoView[];
  badgeTone?: "brand" | null;
  groupTargetDate: string | null;
  allowInlineAdd: boolean;
  canReorder: boolean;
  extraBadgeText?: string | null;
  todayYmd: string;
  inlineCreate: WorkspaceInlineCreateState;
  flashedIds: ReadonlySet<string>;
  onReorderTodos: (orderedIds: string[]) => void;
  onOpenInlineCreate: (scope: "list-group", targetDate: string | null) => void;
  onCommitInlineCreate: (
    dueDate: string | null,
    title: string,
    priority: TodoPriority | null,
  ) => void;
  onCancelInlineCreate: () => void;
  onToggleTodo: (todo: TodoView) => void;
  onChangePriority: (todo: TodoView, priority: TodoPriority | null) => void;
  onEditTodo: (todo: TodoView) => void;
  onRequestDelete: (todo: TodoView) => void;
};

function SortableTodoRow({
  todo,
  rowNumber,
  todayYmd,
  flashed,
  canReorder,
  sameStatusCount,
  onToggleTodo,
  onChangePriority,
  onEditTodo,
  onRequestDelete,
}: {
  todo: TodoView;
  rowNumber: number;
  todayYmd: string;
  flashed: boolean;
  canReorder: boolean;
  sameStatusCount: number;
  onToggleTodo: (todo: TodoView) => void;
  onChangePriority: (todo: TodoView, priority: TodoPriority | null) => void;
  onEditTodo: (todo: TodoView) => void;
  onRequestDelete: (todo: TodoView) => void;
}) {
  const rowDragDisabled =
    !canReorder || todo.id.startsWith("optimistic-") || sameStatusCount < 2;
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: todo.id, disabled: rowDragDisabled });

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    ...(isDragging ? { zIndex: 20, position: "relative" } : {}),
  };

  const done = todo.status === "COMPLETED";
  const isToday = todo.dueDate === todayYmd;
  const dragTitle = !canReorder
    ? "筛选状态下暂不支持拖拽排序，请先重置筛选"
    : sameStatusCount < 2
      ? "同状态至少 2 项时可拖拽排序"
      : "拖动排序";

  return (
    <tr
      ref={setNodeRef}
      style={style}
      data-todo-row={todo.id}
      className={cn(
        "group transition-colors hover:bg-surface-1",
        isDragging && "bg-muted/80 shadow-sm",
        flashed && "sd-todo-flash",
      )}
    >
      <td
        className={cn(
          "w-9 px-2 py-2.5 align-middle",
          todo.priority && PRIORITY_UI[todo.priority].leftBorderClass,
        )}
      >
        <button
          type="button"
          disabled={rowDragDisabled}
          aria-label={`拖动排序 ${todo.title}`}
          title={dragTitle}
          className={cn(
            "flex size-6 items-center justify-center rounded text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
            rowDragDisabled
              ? "cursor-not-allowed opacity-30"
              : "cursor-grab touch-none hover:bg-muted hover:text-foreground active:cursor-grabbing",
          )}
          {...(rowDragDisabled ? {} : attributes)}
          {...(rowDragDisabled ? {} : listeners)}
        >
          <GripVertical className="size-3.5" aria-hidden="true" />
        </button>
      </td>
      <td className="w-12 px-2 py-2.5 text-center align-middle">
        <span
          data-todo-index={rowNumber}
          className="font-mono text-xs tabular-nums text-muted-foreground"
        >
          {rowNumber}
        </span>
      </td>
      <td className="w-10 px-2 py-2.5 align-middle">
        <TodoCircleButton
          status={todo.status}
          title={todo.title}
          onClick={() => onToggleTodo(todo)}
        />
      </td>
      <td className="min-w-[220px] px-3 py-2.5 align-middle">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onEditTodo(todo)}
            className={cn(
              "text-left text-sm transition-colors hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
              done
                ? "line-through text-muted-foreground"
                : "font-medium text-foreground",
            )}
          >
            <TodoTitle
              title={todo.title}
              titleRuns={todo.titleRuns}
              done={done}
            />
          </button>
          <TodoRolledIndicator
            rolledFrom={todo.rolledFrom}
            dueDate={todo.dueDate}
            status={todo.status}
          />
          {todo.notes ? (
            <span
              title={todo.notes}
              aria-label={`备注：${todo.notes}`}
              className="inline-flex shrink-0 items-center text-muted-foreground"
            >
              <FileText className="size-3.5" aria-hidden="true" />
            </span>
          ) : null}
        </div>
      </td>
      <td className="w-28 px-3 py-2.5 align-middle">
        <Select
          value={todo.priority ?? "NONE"}
          onValueChange={(val) =>
            onChangePriority(
              todo,
              val === "NONE" ? null : (val as TodoPriority),
            )
          }
        >
          <SelectTrigger
            type="button"
            size="sm"
            aria-label={`设置 ${todo.title} 优先级`}
            className={cn(
              "h-7 min-w-20 rounded-md bg-surface-2 px-2 text-xs",
              todo.priority
                ? "font-medium text-foreground"
                : "text-muted-foreground",
            )}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="NONE">—</SelectItem>
            <SelectItem value="HIGH">高</SelectItem>
            <SelectItem value="MEDIUM">中</SelectItem>
            <SelectItem value="LOW">低</SelectItem>
          </SelectContent>
        </Select>
      </td>
      <td className="w-36 px-3 py-2.5 align-middle">
        {!todo.dueDate ? (
          <span className="text-xs text-muted-foreground">待排期</span>
        ) : isToday ? (
          <span className="font-mono text-xs font-medium text-brand">
            今天 · {todo.dueDate.slice(5)}
          </span>
        ) : (
          <span className="font-mono text-xs text-muted-foreground">
            {todo.dueDate}
          </span>
        )}
      </td>
      <td className="w-20 px-3 py-2.5 text-right align-middle">
        <div className="inline-flex items-center gap-1 opacity-100 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100">
          <button
            type="button"
            onClick={() => onEditTodo(todo)}
            title="编辑"
            aria-label={`编辑 ${todo.title}`}
            className="flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <Pencil className="size-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onRequestDelete(todo)}
            title="删除"
            aria-label={`删除 ${todo.title}`}
            className="flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-status-blocked-bg hover:text-status-blocked focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </td>
    </tr>
  );
}

function ListSection({
  dndId,
  title,
  items,
  badgeTone = null,
  groupTargetDate,
  allowInlineAdd,
  canReorder,
  extraBadgeText = null,
  todayYmd,
  inlineCreate,
  flashedIds,
  onReorderTodos,
  onOpenInlineCreate,
  onCommitInlineCreate,
  onCancelInlineCreate,
  onToggleTodo,
  onChangePriority,
  onEditTodo,
  onRequestDelete,
}: ListSectionProps) {
  const sortedItems = sortTasksCompletedFirst(items);
  const completedCount = sortedItems.filter(
    (item) => item.status === "COMPLETED",
  ).length;
  const inProgressCount = sortedItems.length - completedCount;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!canReorder || !over || active.id === over.id) return;

    const activeItem = sortedItems.find((item) => item.id === active.id);
    const overItem = sortedItems.find((item) => item.id === over.id);
    if (!activeItem || !overItem || activeItem.id.startsWith("optimistic-")) {
      return;
    }

    const band = sortedItems.filter((item) => item.status === activeItem.status);
    if (band.length < 2) return;

    const fromIdx = band.findIndex((item) => item.id === activeItem.id);
    let toIdx = -1;
    let clampedNotice: string | null = null;

    if (overItem.status === activeItem.status) {
      toIdx = band.findIndex((item) => item.id === overItem.id);
    } else if (activeItem.status === "IN_PROGRESS") {
      toIdx = 0;
      if (fromIdx === 0) {
        toast.info("已完成任务默认置顶");
        return;
      }
      clampedNotice = "已完成任务保持置顶，已移至进行中首位";
    } else {
      toIdx = band.length - 1;
      if (fromIdx === band.length - 1) {
        toast.info("已完成任务默认置顶");
        return;
      }
    }

    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;

    const reorderedIds = arrayMove(band, fromIdx, toIdx).map((item) => item.id);
    if (clampedNotice) {
      toast.info(clampedNotice);
    }
    onReorderTodos(reorderedIds);
  }

  const isInlineHere = Boolean(
    allowInlineAdd &&
      inlineCreate &&
      inlineCreate.scope === "list-group" &&
      (inlineCreate.targetDate ?? null) === (groupTargetDate ?? null),
  );

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-surface-2">
      {title ? (
        <div className="flex items-center justify-between border-b border-border bg-muted px-4 py-2">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                "text-xs font-semibold",
                badgeTone === "brand" ? "text-brand" : "text-foreground",
              )}
            >
              {title}
            </span>
            {extraBadgeText ? (
              <span className="rounded bg-status-done-bg px-1.5 py-0.5 text-xs font-medium text-status-done">
                {extraBadgeText}
              </span>
            ) : null}
          </div>
          <span className="font-mono text-xs text-muted-foreground">
            {sortedItems.length}
          </span>
        </div>
      ) : null}

      {sortedItems.length > 0 ? (
        <div className="overflow-x-auto">
          <DndContext
            id={dndId}
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <table className="w-full min-w-[700px] border-collapse text-left">
              <thead className="border-b border-border bg-surface-1 text-xs font-medium text-muted-foreground">
                <tr>
                  <th className="w-9 px-2 py-2" aria-label="拖拽排序" />
                  <th className="w-12 px-2 py-2 text-center">编号</th>
                  <th className="w-10 px-2 py-2" aria-label="完成状态" />
                  <th className="px-3 py-2">待办事项</th>
                  <th className="w-28 px-3 py-2">优先级</th>
                  <th className="w-36 px-3 py-2">日期</th>
                  <th className="w-20 px-3 py-2 text-right">操作</th>
                </tr>
              </thead>
              <SortableContext
                items={sortedItems.map((item) => item.id)}
                strategy={verticalListSortingStrategy}
              >
                <tbody className="divide-y divide-border">
                  {sortedItems.map((t, index) => (
                    <SortableTodoRow
                      key={t.id}
                      todo={t}
                      rowNumber={index + 1}
                      todayYmd={todayYmd}
                      flashed={flashedIds.has(t.id)}
                      canReorder={canReorder}
                      sameStatusCount={
                        t.status === "COMPLETED"
                          ? completedCount
                          : inProgressCount
                      }
                      onToggleTodo={onToggleTodo}
                      onChangePriority={onChangePriority}
                      onEditTodo={onEditTodo}
                      onRequestDelete={onRequestDelete}
                    />
                  ))}
                </tbody>
              </SortableContext>
            </table>
          </DndContext>
        </div>
      ) : (
        <p className="px-4 py-4 text-xs text-muted-foreground">
          暂无待办，可直接点击下方新建。
        </p>
      )}

      {allowInlineAdd ? (
        isInlineHere ? (
          <div className="border-t border-border bg-surface-1 p-2.5">
            <TodoInlineCreate
              compact={false}
              onSubmit={(itemTitle, priority) =>
                onCommitInlineCreate(groupTargetDate, itemTitle, priority)
              }
              onCancel={onCancelInlineCreate}
            />
          </div>
        ) : (
          <div className="border-t border-border bg-surface-2 px-3 py-2">
            <button
              type="button"
              data-inline-trigger="true"
              onClick={() => onOpenInlineCreate("list-group", groupTargetDate)}
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              {groupTargetDate ? "在此日期下新建待办" : "新建待排期任务"}
            </button>
          </div>
        )
      ) : null}
    </div>
  );
}

/**
 * 待办清单列表视图：含顶部快捷行内添加栏、按日期分组 / 全部列表切换、显示已完成开关及行内优先级修改。
 */
export function TodoListView({
  todayYmd,
  todos,
  listGroupBy,
  showCompleted,
  canReorder,
  isTodayAllDone,
  inlineCreate,
  flashedIds,
  quickInputRef,
  onSetListGroupBy,
  onSetShowCompleted,
  onReorderTodos,
  onQuickCreate,
  onOpenInlineCreate,
  onCommitInlineCreate,
  onCancelInlineCreate,
  onToggleTodo,
  onChangePriority,
  onEditTodo,
  onRequestDelete,
}: TodoListViewProps) {
  const [quickTitle, setQuickTitle] = useState("");
  const [quickPriority, setQuickPriority] = useState<string>("NONE");
  const [editedQuickDate, setEditedQuickDate] = useState<string | null>(null);

  const quickDate = editedQuickDate !== null ? editedQuickDate : todayYmd;

  function handleQuickSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = quickTitle.trim();
    if (!trimmed) return;
    const targetDate = quickDate || null;
    if (targetDate && targetDate < todayYmd) {
      toast.info("未完成任务不能排到今天之前");
      return;
    }
    const prio =
      quickPriority === "NONE" ? null : (quickPriority as TodoPriority);
    onQuickCreate(trimmed, prio, targetDate);
    setQuickTitle("");
  }

  const todayItems = todos.filter((t) => t.dueDate === todayYmd);
  const futureDates = Array.from(
    new Set(
      todos
        .filter((t) => t.dueDate && t.dueDate > todayYmd)
        .map((t) => t.dueDate as string),
    ),
  ).sort();
  const pastDates = Array.from(
    new Set(
      todos
        .filter((t) => t.dueDate && t.dueDate < todayYmd)
        .map((t) => t.dueDate as string),
    ),
  )
    .sort()
    .reverse();
  const unscheduledItems = todos.filter((t) => !t.dueDate);
  const showUnscheduledGroup =
    unscheduledItems.length > 0 ||
    Boolean(
      inlineCreate &&
        inlineCreate.scope === "list-group" &&
        inlineCreate.targetDate === null,
    );

  return (
    <div className="space-y-4 p-4 sm:p-5">
      <form
        onSubmit={handleQuickSubmit}
        className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2.5"
      >
        <span
          className="ml-0.5 size-4 shrink-0 rounded-full border-[1.5px] border-status-idle"
          aria-hidden="true"
        />
        <Input
          ref={quickInputRef}
          id="list-quick-title"
          type="text"
          required
          maxLength={80}
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          aria-label="快捷新建待办"
          placeholder="输入待办到指定日期，回车直接生成…"
          className="h-8 min-w-[180px] flex-1 rounded-md bg-surface-2 px-3 text-xs"
        />
        <Select value={quickPriority} onValueChange={setQuickPriority}>
          <SelectTrigger
            type="button"
            aria-label="快捷新建优先级"
            className="h-8 min-w-24 rounded-md bg-surface-2 px-2 text-xs"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="NONE">无优先级</SelectItem>
            <SelectItem value="HIGH">高</SelectItem>
            <SelectItem value="MEDIUM">中</SelectItem>
            <SelectItem value="LOW">低</SelectItem>
          </SelectContent>
        </Select>
        <Input
          type="date"
          min={todayYmd}
          value={quickDate}
          onChange={(e) => setEditedQuickDate(e.target.value)}
          aria-label="快捷新建日期"
          className="h-8 w-auto rounded-md bg-surface-2 px-2 font-mono text-xs"
        />
        <Button
          type="submit"
          size="sm"
          className="h-8 rounded-md px-3.5 text-xs"
        >
          添加
        </Button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex rounded-md border border-border bg-muted p-0.5"
          role="group"
          aria-label="列表分组"
        >
          <button
            type="button"
            aria-pressed={listGroupBy === "date"}
            onClick={() => onSetListGroupBy("date")}
            className={cn(
              "rounded px-2.5 py-1 text-xs font-medium transition-colors",
              listGroupBy === "date"
                ? "bg-surface-2 text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            按日期分组
          </button>
          <button
            type="button"
            aria-pressed={listGroupBy === "none"}
            onClick={() => onSetListGroupBy("none")}
            className={cn(
              "rounded px-2.5 py-1 text-xs font-medium transition-colors",
              listGroupBy === "none"
                ? "bg-surface-2 text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            全部列表
          </button>
        </div>

        <label className="inline-flex cursor-pointer select-none items-center gap-1.5 text-xs text-foreground">
          <input
            type="checkbox"
            checked={showCompleted}
            onChange={(e) => onSetShowCompleted(e.target.checked)}
            className="size-3.5 cursor-pointer rounded accent-brand"
          />
          <span>显示已完成</span>
        </label>
      </div>

      {listGroupBy === "none" ? (
        todos.length === 0 ? (
          <div className="flex flex-col items-center rounded-lg border border-border bg-surface-2 px-6 py-14 text-center">
            <p className="text-sm font-medium text-foreground">
              暂无符合条件的待办
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              可在上方直接行内添加新任务，或清空筛选条件。
            </p>
          </div>
        ) : (
          <ListSection
            dndId="todo-list-dnd-all"
            title={null}
            items={todos}
            groupTargetDate={null}
            allowInlineAdd={false}
            canReorder={canReorder}
            todayYmd={todayYmd}
            inlineCreate={inlineCreate}
            flashedIds={flashedIds}
            onReorderTodos={onReorderTodos}
            onOpenInlineCreate={onOpenInlineCreate}
            onCommitInlineCreate={onCommitInlineCreate}
            onCancelInlineCreate={onCancelInlineCreate}
            onToggleTodo={onToggleTodo}
            onChangePriority={onChangePriority}
            onEditTodo={onEditTodo}
            onRequestDelete={onRequestDelete}
          />
        )
      ) : (
        <div className="space-y-4">
          <ListSection
            dndId={`todo-list-dnd-${todayYmd}`}
            title={`今天 · ${formatMonthDayCn(todayYmd)} ${formatWeekdayCn(todayYmd)}`}
            items={todayItems}
            badgeTone="brand"
            groupTargetDate={todayYmd}
            allowInlineAdd
            canReorder={canReorder}
            extraBadgeText={isTodayAllDone ? "今日已全部完成" : null}
            todayYmd={todayYmd}
            inlineCreate={inlineCreate}
            flashedIds={flashedIds}
            onReorderTodos={onReorderTodos}
            onOpenInlineCreate={onOpenInlineCreate}
            onCommitInlineCreate={onCommitInlineCreate}
            onCancelInlineCreate={onCancelInlineCreate}
            onToggleTodo={onToggleTodo}
            onChangePriority={onChangePriority}
            onEditTodo={onEditTodo}
            onRequestDelete={onRequestDelete}
          />

          {futureDates.map((d) => (
            <ListSection
              key={d}
              dndId={`todo-list-dnd-${d}`}
              title={`${formatMonthDayCn(d)} ${formatWeekdayCn(d)}`}
              items={todos.filter((t) => t.dueDate === d)}
              groupTargetDate={d}
              allowInlineAdd
              canReorder={canReorder}
              todayYmd={todayYmd}
              inlineCreate={inlineCreate}
              flashedIds={flashedIds}
              onReorderTodos={onReorderTodos}
              onOpenInlineCreate={onOpenInlineCreate}
              onCommitInlineCreate={onCommitInlineCreate}
              onCancelInlineCreate={onCancelInlineCreate}
              onToggleTodo={onToggleTodo}
              onChangePriority={onChangePriority}
              onEditTodo={onEditTodo}
              onRequestDelete={onRequestDelete}
            />
          ))}

          {showUnscheduledGroup ? (
            <ListSection
              dndId="todo-list-dnd-unscheduled"
              title="待排期"
              items={unscheduledItems}
              groupTargetDate={null}
              allowInlineAdd
              canReorder={canReorder}
              todayYmd={todayYmd}
              inlineCreate={inlineCreate}
              flashedIds={flashedIds}
              onReorderTodos={onReorderTodos}
              onOpenInlineCreate={onOpenInlineCreate}
              onCommitInlineCreate={onCommitInlineCreate}
              onCancelInlineCreate={onCancelInlineCreate}
              onToggleTodo={onToggleTodo}
              onChangePriority={onChangePriority}
              onEditTodo={onEditTodo}
              onRequestDelete={onRequestDelete}
            />
          ) : null}

          {pastDates.map((d) => (
            <ListSection
              key={d}
              dndId={`todo-list-dnd-${d}`}
              title={`${formatMonthDayCn(d)} ${formatWeekdayCn(d)}（历史已完成）`}
              items={todos.filter((t) => t.dueDate === d)}
              groupTargetDate={d}
              allowInlineAdd={false}
              canReorder={canReorder}
              todayYmd={todayYmd}
              inlineCreate={inlineCreate}
              flashedIds={flashedIds}
              onReorderTodos={onReorderTodos}
              onOpenInlineCreate={onOpenInlineCreate}
              onCommitInlineCreate={onCommitInlineCreate}
              onCancelInlineCreate={onCancelInlineCreate}
              onToggleTodo={onToggleTodo}
              onChangePriority={onChangePriority}
              onEditTodo={onEditTodo}
              onRequestDelete={onRequestDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}
