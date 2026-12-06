"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import type { TodoPriority } from "@/features/todos/todo-domain";
import { cn } from "@/lib/utils";
import { PRIORITY_UI } from "./todo-circle-button";

const PRIORITY_CHOICES: Array<{ value: TodoPriority; label: string }> = [
  { value: "LOW", label: "低" },
  { value: "MEDIUM", label: "中" },
  { value: "HIGH", label: "高" },
];

type TodoInlineCreateProps = {
  compact?: boolean;
  onSubmit: (title: string, priority: TodoPriority | null) => void;
  onCancel: () => void;
};

/**
 * 无弹窗行内新建待办输入框：支持可选优先级切换、中文输入法回车确认、Esc 取消，
 * 以及点击外部时非空自动保存 / 空内容自动收起（使用 document mousedown 规避 blur 竞态）。
 */
export function TodoInlineCreate({
  compact = true,
  onSubmit,
  onCancel,
}: TodoInlineCreateProps) {
  const [title, setTitle] = useState("");
  const [priority, setPriority] = useState<TodoPriority | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const titleRef = useRef(title);
  const priorityRef = useRef(priority);
  const closedRef = useRef(false);
  const onSubmitRef = useRef(onSubmit);
  const onCancelRef = useRef(onCancel);

  useEffect(() => {
    onSubmitRef.current = onSubmit;
    onCancelRef.current = onCancel;
  }, [onSubmit, onCancel]);

  const commitOrCancel = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    const trimmed = titleRef.current.trim();
    if (!trimmed) {
      onCancelRef.current();
      return;
    }
    onSubmitRef.current(trimmed, priorityRef.current);
  }, []);

  const cancel = useCallback(() => {
    if (closedRef.current) return;
    closedRef.current = true;
    onCancelRef.current();
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    function handleDocumentMouseDown(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest?.(".sd-inline-create, [data-inline-trigger]")) {
        return;
      }
      commitOrCancel();
    }

    function handleDocumentKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        cancel();
      }
    }

    document.addEventListener("mousedown", handleDocumentMouseDown);
    document.addEventListener("keydown", handleDocumentKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleDocumentMouseDown);
      document.removeEventListener("keydown", handleDocumentKeyDown);
    };
  }, [cancel, commitOrCancel]);

  function togglePriority(val: TodoPriority) {
    const next = priorityRef.current === val ? null : val;
    priorityRef.current = next;
    setPriority(next);
    inputRef.current?.focus();
  }

  return (
    <div
      className={cn(
        "sd-inline-create space-y-1.5 rounded-md border border-brand bg-surface-2 shadow-sm",
        compact ? "p-1.5" : "p-2.5",
      )}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <input
        ref={inputRef}
        type="text"
        maxLength={80}
        value={title}
        aria-label="新建待办内容"
        placeholder="输入待办，回车生成…"
        onChange={(e) => {
          titleRef.current = e.target.value;
          setTitle(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            commitOrCancel();
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            cancel();
          }
        }}
        className="w-full bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground"
      />
      <div className="flex items-center justify-between gap-1.5">
        <div
          className="flex items-center gap-1"
          title="可选优先级（再次点击可取消）"
        >
          {PRIORITY_CHOICES.map((opt) => {
            const active = priority === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => togglePriority(opt.value)}
                className={cn(
                  "rounded border px-1.5 py-0.5 text-xs leading-none transition-colors",
                  active
                    ? PRIORITY_UI[opt.value].inlineActiveClass
                    : "border-border bg-surface-1 text-muted-foreground hover:text-foreground",
                )}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={commitOrCancel}
            title="确认生成 (Enter)"
            aria-label="确认生成"
            className="flex size-6 items-center justify-center rounded bg-brand text-brand-fg hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <Check className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={cancel}
            title="取消 (Esc)"
            aria-label="取消"
            className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
