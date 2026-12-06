"use client";

import { Check, CornerDownRight } from "lucide-react";
import {
  formatMonthDayCn,
  type TodoPriority,
  type TodoStatus,
} from "@/features/todos/todo-domain";
import { cn } from "@/lib/utils";

export const PRIORITY_UI: Record<
  TodoPriority,
  {
    label: string;
    leftBorderClass: string;
    badgeClass: string;
    inlineActiveClass: string;
  }
> = {
  HIGH: {
    label: "高",
    leftBorderClass: "border-l-[3px] border-l-status-blocked",
    badgeClass: "bg-status-blocked-bg text-status-blocked",
    inlineActiveClass:
      "border-status-blocked bg-status-blocked-bg text-status-blocked font-semibold",
  },
  MEDIUM: {
    label: "中",
    leftBorderClass: "border-l-[3px] border-l-warning",
    badgeClass: "bg-warning-bg text-amber-700 dark:text-warning",
    inlineActiveClass:
      "border-warning bg-warning-bg text-amber-700 dark:text-warning font-semibold",
  },
  LOW: {
    label: "低",
    leftBorderClass: "border-l-[3px] border-l-status-idle",
    badgeClass: "bg-status-idle-bg text-muted-foreground",
    inlineActiveClass:
      "border-status-idle bg-status-idle-bg text-muted-foreground font-semibold",
  },
};

export function TodoPriorityBadge({
  priority,
}: {
  priority: TodoPriority | null;
}) {
  if (!priority) return null;
  const meta = PRIORITY_UI[priority];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap leading-none",
        meta.badgeClass,
      )}
    >
      {meta.label}
    </span>
  );
}

export function TodoRolledIndicator({
  rolledFrom,
  dueDate,
  status,
}: {
  rolledFrom: string | null;
  dueDate: string | null;
  status: TodoStatus;
}) {
  if (!rolledFrom || status !== "IN_PROGRESS") return null;
  const tip = `原定 ${formatMonthDayCn(rolledFrom)} 未完成，已顺延至 ${
    dueDate ? formatMonthDayCn(dueDate) : "待排期"
  }`;
  return (
    <span
      title={tip}
      aria-label={tip}
      className="inline-flex shrink-0 items-center text-muted-foreground"
    >
      <CornerDownRight className="size-3" aria-hidden="true" />
    </span>
  );
}

type TodoCircleButtonProps = {
  status: TodoStatus;
  title: string;
  onClick: () => void;
  disabled?: boolean;
  className?: string;
};

/**
 * 待办任务完成状态切换圆圈按钮（进行中空心，已完成实心绿圆 + 白对勾）。
 */
export function TodoCircleButton({
  status,
  title,
  onClick,
  disabled = false,
  className,
}: TodoCircleButtonProps) {
  const done = status === "COMPLETED";
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={done}
      aria-label={done ? `恢复为进行中：${title}` : `完成：${title}`}
      title={done ? "点击恢复为进行中" : "点击完成"}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={cn(
        "inline-flex size-4 shrink-0 items-center justify-center rounded-full border-[1.5px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand disabled:pointer-events-none disabled:opacity-50",
        done
          ? "border-status-done bg-status-done text-white hover:opacity-90"
          : "border-status-idle bg-transparent text-transparent hover:scale-[1.06] hover:border-status-done hover:text-status-done",
        className,
      )}
    >
      <Check className="size-2.5" strokeWidth={3} aria-hidden="true" />
    </button>
  );
}
