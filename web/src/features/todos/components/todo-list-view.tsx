"use client";

import { useState, type RefObject } from "react";
import { FileText, Pencil, Plus, Trash2 } from "lucide-react";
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
import type { WorkspaceInlineCreateState } from "./todo-calendar-view";

type TodoListViewProps = {
  todayYmd: string;
  todos: TodoView[];
  listGroupBy: "date" | "none";
  showCompleted: boolean;
  isTodayAllDone: boolean;
  inlineCreate: WorkspaceInlineCreateState;
  flashedIds: ReadonlySet<string>;
  quickInputRef: RefObject<HTMLInputElement | null>;
  onSetListGroupBy: (group: "date" | "none") => void;
  onSetShowCompleted: (checked: boolean) => void;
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
  title: string | null;
  items: TodoView[];
  badgeTone?: "brand" | null;
  groupTargetDate: string | null;
  allowInlineAdd: boolean;
  extraBadgeText?: string | null;
  todayYmd: string;
  inlineCreate: WorkspaceInlineCreateState;
  flashedIds: ReadonlySet<string>;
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

function ListSection({
  title,
  items,
  badgeTone = null,
  groupTargetDate,
  allowInlineAdd,
  extraBadgeText = null,
  todayYmd,
  inlineCreate,
  flashedIds,
  onOpenInlineCreate,
  onCommitInlineCreate,
  onCancelInlineCreate,
  onToggleTodo,
  onChangePriority,
  onEditTodo,
  onRequestDelete,
}: ListSectionProps) {
  const sortedItems = sortTasksCompletedFirst(items);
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
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead className="border-b border-border bg-surface-1 text-xs font-medium text-muted-foreground">
              <tr>
                <th className="w-10 px-3 py-2" aria-label="完成状态" />
                <th className="px-3 py-2">待办事项</th>
                <th className="w-28 px-3 py-2">优先级</th>
                <th className="w-36 px-3 py-2">日期</th>
                <th className="w-20 px-3 py-2 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {sortedItems.map((t) => {
                const done = t.status === "COMPLETED";
                const isToday = t.dueDate === todayYmd;
                return (
                  <tr
                    key={t.id}
                    className={cn(
                      "group transition-colors hover:bg-surface-1",
                      flashedIds.has(t.id) && "sd-todo-flash",
                    )}
                  >
                    <td
                      className={cn(
                        "w-10 px-3 py-2.5 align-middle",
                        t.priority && PRIORITY_UI[t.priority].leftBorderClass,
                      )}
                    >
                      <TodoCircleButton
                        status={t.status}
                        title={t.title}
                        onClick={() => onToggleTodo(t)}
                      />
                    </td>
                    <td className="min-w-[240px] px-3 py-2.5 align-middle">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onEditTodo(t)}
                          className={cn(
                            "text-left text-sm transition-colors hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
                            done
                              ? "line-through text-muted-foreground"
                              : "font-medium text-foreground",
                          )}
                        >
                          {t.title}
                        </button>
                        <TodoRolledIndicator
                          rolledFrom={t.rolledFrom}
                          dueDate={t.dueDate}
                          status={t.status}
                        />
                        {t.notes ? (
                          <span
                            title={t.notes}
                            aria-label={`备注：${t.notes}`}
                            className="inline-flex shrink-0 items-center text-muted-foreground"
                          >
                            <FileText className="size-3.5" aria-hidden="true" />
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="w-28 px-3 py-2.5 align-middle">
                      <Select
                        value={t.priority ?? "NONE"}
                        onValueChange={(val) =>
                          onChangePriority(
                            t,
                            val === "NONE" ? null : (val as TodoPriority),
                          )
                        }
                      >
                        <SelectTrigger
                          type="button"
                          size="sm"
                          aria-label={`设置 ${t.title} 优先级`}
                          className={cn(
                            "h-7 min-w-20 rounded-md bg-surface-2 px-2 text-xs",
                            t.priority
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
                      {!t.dueDate ? (
                        <span className="text-xs text-muted-foreground">
                          待排期
                        </span>
                      ) : isToday ? (
                        <span className="font-mono text-xs font-medium text-brand">
                          今天 · {t.dueDate.slice(5)}
                        </span>
                      ) : (
                        <span className="font-mono text-xs text-muted-foreground">
                          {t.dueDate}
                        </span>
                      )}
                    </td>
                    <td className="w-20 px-3 py-2.5 text-right align-middle">
                      <div className="inline-flex items-center gap-1 opacity-100 transition-opacity [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100">
                        <button
                          type="button"
                          onClick={() => onEditTodo(t)}
                          title="编辑"
                          aria-label={`编辑 ${t.title}`}
                          className="flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRequestDelete(t)}
                          title="删除"
                          aria-label={`删除 ${t.title}`}
                          className="flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-status-blocked-bg hover:text-status-blocked focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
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
  isTodayAllDone,
  inlineCreate,
  flashedIds,
  quickInputRef,
  onSetListGroupBy,
  onSetShowCompleted,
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
            title={null}
            items={todos}
            groupTargetDate={null}
            allowInlineAdd={false}
            todayYmd={todayYmd}
            inlineCreate={inlineCreate}
            flashedIds={flashedIds}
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
            title={`今天 · ${formatMonthDayCn(todayYmd)} ${formatWeekdayCn(todayYmd)}`}
            items={todayItems}
            badgeTone="brand"
            groupTargetDate={todayYmd}
            allowInlineAdd
            extraBadgeText={isTodayAllDone ? "今日已全部完成" : null}
            todayYmd={todayYmd}
            inlineCreate={inlineCreate}
            flashedIds={flashedIds}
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
              title={`${formatMonthDayCn(d)} ${formatWeekdayCn(d)}`}
              items={todos.filter((t) => t.dueDate === d)}
              groupTargetDate={d}
              allowInlineAdd
              todayYmd={todayYmd}
              inlineCreate={inlineCreate}
              flashedIds={flashedIds}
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
              title="待排期"
              items={unscheduledItems}
              groupTargetDate={null}
              allowInlineAdd
              todayYmd={todayYmd}
              inlineCreate={inlineCreate}
              flashedIds={flashedIds}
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
              title={`${formatMonthDayCn(d)} ${formatWeekdayCn(d)}（历史已完成）`}
              items={todos.filter((t) => t.dueDate === d)}
              groupTargetDate={d}
              allowInlineAdd={false}
              todayYmd={todayYmd}
              inlineCreate={inlineCreate}
              flashedIds={flashedIds}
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
