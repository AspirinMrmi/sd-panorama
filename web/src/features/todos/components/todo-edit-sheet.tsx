"use client";

import { useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import dynamic from "next/dynamic";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import {
  formatMonthDayCn,
  type TodoPriority,
  type TodoProjectOption,
  type TodoTitleRun,
  type TodoView,
} from "@/features/todos/todo-domain";
import { TODO_TITLE_MAX_LENGTH } from "@/features/todos/todo-title-rich";
import { cn } from "@/lib/utils";
import { TodoCircleButton } from "./todo-circle-button";

const TodoTitleEditor = dynamic(
  () => import("./todo-title-editor").then((mod) => mod.TodoTitleEditor),
  {
    ssr: false,
    loading: () => (
      <div className="h-[74px] rounded-md border border-input bg-surface-2" />
    ),
  },
);

const PRIORITY_SEGMENT_OPTIONS: Array<{
  value: TodoPriority | "";
  label: string;
}> = [
  { value: "", label: "无" },
  { value: "LOW", label: "低" },
  { value: "MEDIUM", label: "中" },
  { value: "HIGH", label: "高" },
];

type TodoEditPatch = {
  title: string;
  titleRuns: TodoTitleRun[] | null;
  dueDate: string | null;
  priority: TodoPriority | null;
  notes: string | null;
  projectId: string | null;
};

type TodoEditSheetProps = {
  todo: TodoView | null;
  todayYmd: string;
  projectOptions?: TodoProjectOption[];
  saving?: boolean;
  onClose: () => void;
  onToggleStatus: (todo: TodoView) => void;
  onSave: (todo: TodoView, patch: TodoEditPatch) => Promise<void>;
  onRequestDelete: (todo: TodoView) => void;
};

function TodoEditSheetBody({
  todo,
  todayYmd,
  projectOptions,
  saving,
  onClose,
  onToggleStatus,
  onSave,
  onRequestDelete,
}: {
  todo: TodoView;
  todayYmd: string;
  projectOptions: TodoProjectOption[];
  saving: boolean;
  onClose: () => void;
  onToggleStatus: (todo: TodoView) => void;
  onSave: (todo: TodoView, patch: TodoEditPatch) => Promise<void>;
  onRequestDelete: (todo: TodoView) => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [titleDraft, setTitleDraft] = useState<{
    title: string;
    titleRuns: TodoTitleRun[] | null;
  }>({
    title: todo.title,
    titleRuns: todo.titleRuns,
  });
  const [editedDueDate, setEditedDueDate] = useState<string | undefined>(
    undefined,
  );
  const [priority, setPriority] = useState<TodoPriority | "">(
    todo.priority ?? "",
  );
  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    todo.projectId ?? "NONE",
  );
  const [notes, setNotes] = useState(todo.notes ?? "");

  const dueDate =
    editedDueDate !== undefined ? editedDueDate : (todo.dueDate ?? "");
  const done = todo.status === "COMPLETED";
  const resolvedProjectId =
    selectedProjectId === "NONE" ? null : selectedProjectId;
  const isProjectBound = resolvedProjectId !== null;
  const mergedProjectOptions: TodoProjectOption[] =
    todo.projectId && !projectOptions.some((p) => p.id === todo.projectId)
      ? [
          {
            id: todo.projectId,
            code: todo.projectCode ?? todo.projectId,
            name: todo.projectName ?? "当前项目",
            day0Date: todo.projectDay0Date,
          },
          ...projectOptions,
        ]
      : projectOptions;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedTitle = titleDraft.title.trim();
    if (!trimmedTitle) {
      toast.error("待办内容不能为空");
      return;
    }
    if (trimmedTitle.length > TODO_TITLE_MAX_LENGTH) {
      toast.error(`待办内容不超过 ${TODO_TITLE_MAX_LENGTH} 个字`);
      return;
    }
    const nextDue = dueDate || null;
    if (
      nextDue &&
      todo.status === "IN_PROGRESS" &&
      !isProjectBound &&
      nextDue < todayYmd
    ) {
      toast.info("未完成任务不能排到今天之前");
      return;
    }
    await onSave(todo, {
      title: trimmedTitle,
      titleRuns: titleDraft.titleRuns,
      dueDate: nextDue,
      priority: priority || null,
      notes: notes.trim() || null,
      projectId: resolvedProjectId,
    });
  }

  return (
    <>
      <SheetHeader className="shrink-0 flex-row items-center gap-2.5 border-b border-border px-5 py-3.5 pr-11">
        <TodoCircleButton
          status={todo.status}
          title={todo.title}
          onClick={() => {
            setEditedDueDate(undefined);
            onToggleStatus(todo);
          }}
        />
        <div className="min-w-0 flex-1">
          <SheetTitle className="text-base font-semibold text-foreground">
            编辑待办
          </SheetTitle>
          <SheetDescription className="text-xs text-muted-foreground">
            {done
              ? "已完成 · 点击左侧圆圈可恢复"
              : "进行中 · 点击左侧圆圈直接完成"}
          </SheetDescription>
        </div>
      </SheetHeader>

      <form
        ref={formRef}
        id="todo-edit-form"
        onSubmit={(e) => void handleSubmit(e)}
        className="flex-1 space-y-4 overflow-y-auto p-5"
      >
        <div className="space-y-1.5">
          <span
            id="todo-edit-title-label"
            onClick={() => document.getElementById("todo-edit-title")?.focus()}
            className="block cursor-default text-xs font-medium text-muted-foreground"
          >
            待办内容 <span className="text-status-blocked">*</span>
          </span>
          <TodoTitleEditor
            id="todo-edit-title"
            labelId="todo-edit-title-label"
            initialTitle={todo.title}
            initialTitleRuns={todo.titleRuns}
            disabled={saving}
            onChange={setTitleDraft}
            onSubmitRequest={() => formRef.current?.requestSubmit()}
          />
        </div>

        <div className="space-y-1.5">
          <label
            id="todo-edit-project-label"
            htmlFor="todo-edit-project"
            className="block text-xs font-medium text-muted-foreground"
          >
            所属项目（可选）
          </label>
          <Select
            value={selectedProjectId}
            onValueChange={setSelectedProjectId}
            disabled={saving}
          >
            <SelectTrigger
              type="button"
              id="todo-edit-project"
              aria-labelledby="todo-edit-project-label"
              className="h-8 w-full rounded-md bg-surface-2 px-2.5 text-xs"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="NONE">不绑定（个人待办）</SelectItem>
              {mergedProjectOptions.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.code} · {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {isProjectBound ? (
            <p className="text-xs text-muted-foreground">
              已绑定项目排期，过 0 点不会自动顺延
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor="todo-edit-due-date"
              className="block text-xs font-medium text-muted-foreground"
            >
              日期
            </label>
            <button
              type="button"
              onClick={() => setEditedDueDate("")}
              className="text-xs text-brand hover:underline"
            >
              设为待排期
            </button>
          </div>
          <Input
            id="todo-edit-due-date"
            type="date"
            min={
              todo.status === "IN_PROGRESS" && !isProjectBound
                ? todayYmd
                : undefined
            }
            value={dueDate}
            onChange={(e) => setEditedDueDate(e.target.value)}
            className="h-8 rounded-md bg-surface-2 px-2.5 font-mono text-xs"
          />
          {!isProjectBound &&
          todo.rolledFrom &&
          todo.status === "IN_PROGRESS" ? (
            <p className="text-xs text-muted-foreground">
              原定 {formatMonthDayCn(todo.rolledFrom)} 未完成，过 0 点已顺延
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-muted-foreground">
            优先级（可选）
          </span>
          <div
            role="group"
            aria-label="优先级选择"
            className="grid grid-cols-4 gap-1 rounded-md border border-border bg-muted p-0.5"
          >
            {PRIORITY_SEGMENT_OPTIONS.map((opt) => {
              const active = priority === opt.value;
              return (
                <button
                  key={opt.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPriority(opt.value)}
                  className={cn(
                    "rounded py-1 text-xs font-medium transition-colors",
                    active
                      ? "bg-surface-2 text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="todo-edit-notes"
            className="block text-xs font-medium text-muted-foreground"
          >
            备注
          </label>
          <Textarea
            id="todo-edit-notes"
            rows={4}
            maxLength={300}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="补充说明…"
            className="resize-none rounded-md bg-surface-2 px-3 py-2 text-xs leading-relaxed"
          />
        </div>
      </form>

      <div className="shrink-0 flex items-center justify-between border-t border-border bg-surface-2 px-5 py-3.5">
        <Button
          type="button"
          variant="destructive"
          size="sm"
          disabled={saving}
          onClick={() => onRequestDelete(todo)}
          className="h-8 gap-1.5 rounded-md bg-status-blocked-bg px-3 text-xs font-medium text-status-blocked hover:opacity-85"
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
          删除
        </Button>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving}
            onClick={onClose}
            className="h-8 rounded-md px-3.5 text-xs"
          >
            取消
          </Button>
          <Button
            type="submit"
            form="todo-edit-form"
            size="sm"
            disabled={saving}
            className="h-8 rounded-md px-4 text-xs"
          >
            {saving ? "保存中…" : "保存"}
          </Button>
        </div>
      </div>
    </>
  );
}

/**
 * 右侧待办编辑抽屉：支持标题富文本编辑、日期（含设为待排期）、4 档优先级段选、备注、顶部完成切换及删除触发。
 */
export function TodoEditSheet({
  todo,
  todayYmd,
  projectOptions = [],
  saving = false,
  onClose,
  onToggleStatus,
  onSave,
  onRequestDelete,
}: TodoEditSheetProps) {
  return (
    <Sheet
      open={todo !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side="right"
        className="w-[380px]! max-w-full sm:max-w-[380px]! gap-0 bg-surface-3 p-0"
      >
        {todo ? (
          <TodoEditSheetBody
            key={todo.id}
            todo={todo}
            todayYmd={todayYmd}
            projectOptions={projectOptions}
            saving={saving}
            onClose={onClose}
            onToggleStatus={onToggleStatus}
            onSave={onSave}
            onRequestDelete={onRequestDelete}
          />
        ) : (
          <SheetHeader className="sr-only">
            <SheetTitle>编辑待办</SheetTitle>
            <SheetDescription>待办详情编辑</SheetDescription>
          </SheetHeader>
        )}
      </SheetContent>
    </Sheet>
  );
}
