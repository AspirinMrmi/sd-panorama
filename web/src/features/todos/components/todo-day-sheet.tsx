"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { computeDayOffset } from "@/features/project-timeline/timeline-domain";
import {
  formatReadableDateCn,
  sortTasksCompletedFirst,
  type TodoView,
} from "@/features/todos/todo-domain";
import { cn } from "@/lib/utils";
import {
  PRIORITY_UI,
  TodoCircleButton,
  TodoPriorityBadge,
  TodoRolledIndicator,
} from "./todo-circle-button";
import { TodoTitle } from "./todo-title";

type TodoDaySheetProps = {
  dateYmd: string | null;
  todayYmd: string;
  todos: TodoView[];
  flashedIds: ReadonlySet<string>;
  onClose: () => void;
  onToggleTodo: (todo: TodoView) => void;
  onEditTodo: (todo: TodoView) => void;
  onQuickCreate: (dueDate: string, title: string) => void;
};

function TodoDaySheetBody({
  dateYmd,
  todayYmd,
  todos,
  flashedIds,
  onToggleTodo,
  onEditTodo,
  onQuickCreate,
}: {
  dateYmd: string;
  todayYmd: string;
  todos: TodoView[];
  flashedIds: ReadonlySet<string>;
  onToggleTodo: (todo: TodoView) => void;
  onEditTodo: (todo: TodoView) => void;
  onQuickCreate: (dueDate: string, title: string) => void;
}) {
  const [quickTitle, setQuickTitle] = useState("");
  const dayTasks = sortTasksCompletedFirst(
    todos.filter((t) => t.dueDate === dateYmd),
  );
  const isPast = dateYmd < todayYmd;

  function handleQuickSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPast) return;
    const trimmed = quickTitle.trim();
    if (!trimmed) return;
    onQuickCreate(dateYmd, trimmed);
    setQuickTitle("");
  }

  return (
    <>
      <SheetHeader className="shrink-0 border-b border-border px-5 py-3.5 pr-11">
        <SheetTitle className="text-base font-semibold text-foreground">
          {formatReadableDateCn(dateYmd)}
        </SheetTitle>
        <SheetDescription className="mt-0.5 text-xs text-muted-foreground">
          当日共 {dayTasks.length} 项
        </SheetDescription>
      </SheetHeader>

      <div className="flex-1 space-y-2 overflow-y-auto p-4">
        {dayTasks.length === 0 ? (
          <div className="py-12 text-center text-xs text-muted-foreground">
            这一天暂无待办。
          </div>
        ) : (
          dayTasks.map((t) => {
            const done = t.status === "COMPLETED";
            const timelineHref =
              t.projectId && t.projectCode
                ? `/projects/${t.projectId}/timeline${t.dueDate ? `?date=${t.dueDate}&todoId=${t.id}` : `?todoId=${t.id}`}`
                : null;
            const dayOffset = t.projectId
              ? computeDayOffset(t.projectDay0Date, t.dueDate)
              : null;
            return (
              <div
                key={t.id}
                role="button"
                tabIndex={0}
                onClick={() => onEditTodo(t)}
                onKeyDown={(e) => {
                  if (e.target === e.currentTarget && e.key === "Enter") {
                    onEditTodo(t);
                  }
                }}
                className={cn(
                  "cursor-pointer rounded-md border border-border bg-surface-2 p-3 transition-colors hover:border-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
                  t.priority && PRIORITY_UI[t.priority].leftBorderClass,
                  flashedIds.has(t.id) && "sd-todo-flash",
                )}
              >
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5">
                    <TodoCircleButton
                      status={t.status}
                      title={t.title}
                      onClick={() => onToggleTodo(t)}
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p
                        className={cn(
                          "min-w-0 flex-1 text-sm",
                          done
                            ? "line-through text-muted-foreground"
                            : "font-medium text-foreground",
                        )}
                      >
                        <TodoTitle
                          title={t.title}
                          titleRuns={t.titleRuns}
                          done={done}
                        />
                      </p>
                      {!t.projectId ? (
                        <TodoRolledIndicator
                          rolledFrom={t.rolledFrom}
                          dueDate={t.dueDate}
                          status={t.status}
                        />
                      ) : null}
                      <TodoPriorityBadge priority={t.priority} />
                    </div>
                    {timelineHref ? (
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <Link
                          href={timelineHref}
                          onClick={(e) => e.stopPropagation()}
                          title={
                            t.projectName
                              ? `进入 ${t.projectCode} · ${t.projectName} Timeline`
                              : `进入 ${t.projectCode} Timeline`
                          }
                          className="inline-flex items-center rounded bg-brand-muted px-1.5 py-0.5 font-mono text-[11px] leading-none font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                        >
                          {t.projectCode}
                        </Link>
                        {dayOffset ? (
                          <span className="inline-flex items-center rounded border border-border bg-surface-1 px-1.5 py-0.5 font-mono text-[11px] leading-none font-medium text-muted-foreground">
                            {dayOffset.text}
                          </span>
                        ) : null}
                        <span
                          title="已绑定项目排期，过 0 点不会自动顺延"
                          className="inline-flex items-center rounded bg-muted px-1.5 py-0.5 text-[10px] leading-none text-muted-foreground"
                        >
                          不顺延
                        </span>
                      </div>
                    ) : null}
                    {t.notes ? (
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        {t.notes}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="shrink-0 border-t border-border bg-surface-2 p-4">
        {isPast ? (
          <p className="text-center text-xs text-muted-foreground">
            历史日期仅展示已完成记录，未完成任务已顺延至后续工作日
          </p>
        ) : (
          <form
            onSubmit={handleQuickSubmit}
            className="flex items-center gap-2"
          >
            <Input
              type="text"
              required
              maxLength={80}
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              aria-label="在此日期下快速添加待办"
              placeholder="直接在此日期下添加，回车生成…"
              className="h-8 flex-1 rounded-md bg-surface-2 px-3 text-xs"
            />
            <Button
              type="submit"
              size="sm"
              className="h-8 shrink-0 rounded-md px-3 text-xs"
            >
              添加
            </Button>
          </form>
        )}
      </div>
    </>
  );
}

/**
 * 右侧当日任务抽屉：展示选中日期的完整任务列表，非过去日期支持底部快速行内添加。
 */
export function TodoDaySheet({
  dateYmd,
  todayYmd,
  todos,
  flashedIds,
  onClose,
  onToggleTodo,
  onEditTodo,
  onQuickCreate,
}: TodoDaySheetProps) {
  return (
    <Sheet
      open={dateYmd !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side="right"
        className="w-[380px]! max-w-full sm:max-w-[380px]! gap-0 bg-surface-3 p-0"
      >
        {dateYmd ? (
          <TodoDaySheetBody
            key={dateYmd}
            dateYmd={dateYmd}
            todayYmd={todayYmd}
            todos={todos}
            flashedIds={flashedIds}
            onToggleTodo={onToggleTodo}
            onEditTodo={onEditTodo}
            onQuickCreate={onQuickCreate}
          />
        ) : (
          <SheetHeader className="sr-only">
            <SheetTitle>当日任务</SheetTitle>
            <SheetDescription>查看当日待办列表</SheetDescription>
          </SheetHeader>
        )}
      </SheetContent>
    </Sheet>
  );
}
