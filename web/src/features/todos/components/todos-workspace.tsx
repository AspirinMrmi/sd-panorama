"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CalendarDays, List, Plus, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
  isUnauthenticatedActionResult,
  redirectToLogin,
} from "@/features/auth/client/redirect-to-login";
import { TodoCelebrationOverlay } from "@/features/todos/components/todo-celebration-overlay";
import {
  createTodoAction,
  deleteTodoAction,
  reorderTodosAction,
  rescheduleTodoAction,
  toggleTodoStatusAction,
  updateTodoAction,
} from "@/features/todos/server/todo-actions";
import {
  addDaysYmd,
  formatMonthDayCn,
  getTodayYmd,
  getWeekdayOfYmd,
  isTodayAllCompleted,
  nextWorkdayOnOrAfter,
  type TodoPriority,
  type TodoProjectOption,
  type TodoStatus,
  type TodoTitleRun,
  type TodoView,
} from "@/features/todos/todo-domain";
import { cn } from "@/lib/utils";
import {
  TodoCalendarView,
  type WorkspaceInlineCreateState,
} from "./todo-calendar-view";
import { PRIORITY_UI, TodoPriorityBadge } from "./todo-circle-button";
import { TodoDaySheet } from "./todo-day-sheet";
import { TodoEditSheet } from "./todo-edit-sheet";
import { TodoListView, type TodoListGroupBy } from "./todo-list-view";
import { TodoTitle } from "./todo-title";

type PriorityFilter = "ALL" | "HIGH" | "MEDIUM" | "LOW" | "NONE";
type StatusFilter = "ALL" | TodoStatus;

const HIDE_WEEKENDS_STORAGE_KEY = "sd-panorama.todos.hide-weekends";
let hideWeekendsMemoryFallback = false;
const hideWeekendsListeners = new Set<() => void>();

function readHideWeekendsPreference(): boolean {
  try {
    return window.localStorage.getItem(HIDE_WEEKENDS_STORAGE_KEY) === "1";
  } catch {
    return hideWeekendsMemoryFallback;
  }
}

function writeHideWeekendsPreference(next: boolean): void {
  hideWeekendsMemoryFallback = next;
  try {
    window.localStorage.setItem(HIDE_WEEKENDS_STORAGE_KEY, next ? "1" : "0");
  } catch {
    // 存储受限时保留内存偏好并继续通知订阅组件
  }
  for (const listener of hideWeekendsListeners) {
    listener();
  }
}

function subscribeHideWeekends(listener: () => void): () => void {
  hideWeekendsListeners.add(listener);
  function onStorage(event: StorageEvent) {
    if (event.key === HIDE_WEEKENDS_STORAGE_KEY || event.key === null) {
      listener();
    }
  }
  window.addEventListener("storage", onStorage);
  return () => {
    hideWeekendsListeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function shiftMonthStart(ymd: string, deltaMonths: number): string {
  const [y, m] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  return `${ny}-${nm}-01`;
}

type TodosWorkspaceProps = {
  initialTodayYmd: string;
  initialTodos: TodoView[];
  initialProjectOptions?: TodoProjectOption[];
  initialProjectFilter?: string;
};

/**
 * 待办清单客户端工作台：协调日历/列表视图、无弹窗行内新建、跨天拖拽、编辑抽屉、
 * 当日抽屉、跨 0 点自动同步及今日全完成全屏礼花庆祝体验。
 */
export function TodosWorkspace({
  initialTodayYmd,
  initialTodos,
  initialProjectOptions = [],
  initialProjectFilter = "ALL",
}: TodosWorkspaceProps) {
  const router = useRouter();
  const todayYmd = initialTodayYmd;

  // 本地乐观状态覆盖层：当服务端 refresh 返回新的 initialTodos 引用时自动同步最新服务端数据
  const [todosOverride, setTodosOverride] = useState<{
    base: TodoView[];
    items: TodoView[];
  } | null>(null);
  const todos =
    todosOverride && todosOverride.base === initialTodos
      ? todosOverride.items
      : initialTodos;

  const setTodos = useCallback(
    (updater: TodoView[] | ((prev: TodoView[]) => TodoView[])) => {
      setTodosOverride((prev) => {
        const current =
          prev && prev.base === initialTodos ? prev.items : initialTodos;
        const next =
          typeof updater === "function" ? updater(current) : updater;
        return { base: initialTodos, items: next };
      });
    },
    [initialTodos],
  );

  const [cursorOverride, setCursorOverride] = useState<{
    baseToday: string;
    value: string;
  } | null>(null);
  const cursorDate =
    cursorOverride && cursorOverride.baseToday === todayYmd
      ? cursorOverride.value
      : todayYmd;

  function setCursorDate(nextDate: string) {
    setCursorOverride({ baseToday: todayYmd, value: nextDate });
  }

  const [mainView, setMainView] = useState<"calendar" | "list">("calendar");
  const [calendarMode, setCalendarMode] = useState<"month" | "week">("month");
  const hideWeekends = useSyncExternalStore(
    subscribeHideWeekends,
    readHideWeekendsPreference,
    () => false,
  );
  const [showUnscheduledPanel, setShowUnscheduledPanel] = useState(false);
  const [listGroupBy, setListGroupBy] = useState<TodoListGroupBy>("date");
  const [showCompleted, setShowCompleted] = useState(true);

  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [projectFilterOverride, setProjectFilterOverride] = useState<{
    base: string;
    value: string;
  } | null>(null);
  const projectFilter =
    projectFilterOverride && projectFilterOverride.base === initialProjectFilter
      ? projectFilterOverride.value
      : initialProjectFilter;

  function setProjectFilter(next: string) {
    setProjectFilterOverride({ base: initialProjectFilter, value: next });
  }

  const [inlineCreate, setInlineCreate] =
    useState<WorkspaceInlineCreateState>(null);
  const [activeDaySheetDate, setActiveDaySheetDate] = useState<string | null>(
    null,
  );
  const [editingTodoId, setEditingTodoId] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [pendingDeleteTodo, setPendingDeleteTodo] = useState<TodoView | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);

  const [activeDragTodo, setActiveDragTodo] = useState<TodoView | null>(null);
  const [flashedIds, setFlashedIds] = useState<Set<string>>(() => new Set());
  const flashTimerRef = useRef<number | null>(null);
  const optimisticSeqRef = useRef(0);
  const reorderSeqRef = useRef(0);
  const listQuickInputRef = useRef<HTMLInputElement | null>(null);

  const [celebrateOpen, setCelebrateOpen] = useState(false);
  const [celebrateCount, setCelebrateCount] = useState(0);
  const [celebrateTriggerKey, setCelebrateTriggerKey] = useState(0);

  const todayYmdRef = useRef(todayYmd);
  useEffect(() => {
    todayYmdRef.current = todayYmd;
  }, [todayYmd]);

  // 跨 0 点自动同步：页面重回可见或聚焦时检测日期是否变化
  useEffect(() => {
    function checkDayRollover() {
      if (document.visibilityState === "hidden") return;
      if (getTodayYmd() !== todayYmdRef.current) {
        router.refresh();
      }
    }

    document.addEventListener("visibilitychange", checkDayRollover);
    window.addEventListener("focus", checkDayRollover);
    return () => {
      document.removeEventListener("visibilitychange", checkDayRollover);
      window.removeEventListener("focus", checkDayRollover);
    };
  }, [router]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const triggerFlash = useCallback((id: string) => {
    setFlashedIds(new Set([id]));
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setFlashedIds(new Set());
      flashTimerRef.current = null;
    }, 700);
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
  );

  const counts = useMemo(() => {
    let inProgress = 0;
    let completed = 0;
    for (const t of todos) {
      if (t.status === "COMPLETED") completed += 1;
      else inProgress += 1;
    }
    return { inProgress, completed };
  }, [todos]);

  const todayAllDone = useMemo(
    () => isTodayAllCompleted(todos, todayYmd),
    [todos, todayYmd],
  );

  const filterProjectOptions = useMemo(() => {
    const map = new Map<string, TodoProjectOption>();
    for (const p of initialProjectOptions) {
      map.set(p.id, p);
    }
    for (const t of todos) {
      if (t.projectId && t.projectCode && !map.has(t.projectId)) {
        map.set(t.projectId, {
          id: t.projectId,
          code: t.projectCode,
          name: t.projectName ?? t.projectCode,
          day0Date: t.projectDay0Date,
        });
      }
    }
    return Array.from(map.values());
  }, [initialProjectOptions, todos]);

  const filteredTodos = useMemo(() => {
    const q = search.trim().toLowerCase();
    return todos.filter((t) => {
      if (
        mainView === "list" &&
        !showCompleted &&
        t.status === "COMPLETED" &&
        statusFilter !== "COMPLETED"
      ) {
        return false;
      }
      if (statusFilter !== "ALL" && t.status !== statusFilter) return false;
      if (priorityFilter === "NONE" && t.priority !== null) return false;
      if (
        priorityFilter !== "ALL" &&
        priorityFilter !== "NONE" &&
        t.priority !== priorityFilter
      ) {
        return false;
      }
      if (projectFilter === "NONE" && t.projectId !== null) return false;
      if (
        projectFilter !== "ALL" &&
        projectFilter !== "NONE" &&
        t.projectId !== projectFilter
      ) {
        return false;
      }
      if (q) {
        const hay =
          `${t.title} ${t.notes ?? ""} ${t.projectCode ?? ""} ${t.projectName ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    todos,
    mainView,
    showCompleted,
    statusFilter,
    priorityFilter,
    projectFilter,
    search,
  ]);

  const defaultCreateProjectId =
    projectFilter !== "ALL" && projectFilter !== "NONE" ? projectFilter : null;

  const hasFilter = Boolean(
    search.trim() ||
      priorityFilter !== "ALL" ||
      statusFilter !== "ALL" ||
      projectFilter !== "ALL",
  );
  const canReorderList =
    !search.trim() &&
    priorityFilter === "ALL" &&
    projectFilter === "ALL" &&
    listGroupBy !== "project";

  const editingTodo = useMemo(
    () =>
      editingTodoId
        ? (todos.find((t) => t.id === editingTodoId) ?? null)
        : null,
    [todos, editingTodoId],
  );

  function resetFilters() {
    setSearch("");
    setPriorityFilter("ALL");
    setStatusFilter("ALL");
    setProjectFilter("ALL");
  }

  function handleOpenInlineCreate(
    scope: "month" | "week" | "unscheduled" | "list-group",
    targetDate: string | null,
  ) {
    if (targetDate && targetDate < todayYmd && defaultCreateProjectId === null) {
      toast.info("未完成任务不能排到今天之前");
      return;
    }
    setInlineCreate({ scope, targetDate });
  }

  function handleToggleHideWeekends() {
    const next = !hideWeekends;
    writeHideWeekendsPreference(next);
    if (
      next &&
      inlineCreate &&
      (inlineCreate.scope === "month" || inlineCreate.scope === "week") &&
      inlineCreate.targetDate
    ) {
      const dow = getWeekdayOfYmd(inlineCreate.targetDate);
      if (dow === 0 || dow === 6) {
        setInlineCreate(null);
      }
    }
  }

  function handleQuickNewToday() {
    if (mainView === "calendar") {
      const dow = getWeekdayOfYmd(todayYmd);
      if (hideWeekends && (dow === 0 || dow === 6)) {
        const target = nextWorkdayOnOrAfter(todayYmd);
        setCursorDate(target);
        setInlineCreate({
          scope: calendarMode === "month" ? "month" : "week",
          targetDate: target,
        });
        toast.info(
          `当前已隐藏周末，已定位到下个工作日（${formatMonthDayCn(target)}）`,
        );
        return;
      }
      setCursorDate(todayYmd);
      setInlineCreate({
        scope: calendarMode === "month" ? "month" : "week",
        targetDate: todayYmd,
      });
      return;
    }

    if (listGroupBy === "date") {
      setInlineCreate({ scope: "list-group", targetDate: todayYmd });
    } else {
      listQuickInputRef.current?.focus();
    }
  }

  async function handleCreateTodo(
    dueDate: string | null,
    title: string,
    priority: TodoPriority | null,
    projectId?: string | null,
  ) {
    const resolvedProjectId =
      projectId !== undefined ? projectId : defaultCreateProjectId;

    if (dueDate && dueDate < todayYmd && resolvedProjectId === null) {
      toast.info("未完成任务不能排到今天之前");
      return;
    }

    const boundProject = resolvedProjectId
      ? (filterProjectOptions.find((p) => p.id === resolvedProjectId) ?? null)
      : null;

    setInlineCreate(null);
    const tempId = `optimistic-${++optimisticSeqRef.current}`;
    const optimisticTodo: TodoView = {
      id: tempId,
      title,
      titleRuns: null,
      notes: null,
      status: "IN_PROGRESS",
      priority,
      dueDate,
      rolledFrom: null,
      completedAt: null,
      sortOrder: null,
      createdAt: new Date().toISOString(),
      projectId: resolvedProjectId,
      projectCode: boundProject?.code ?? null,
      projectName: boundProject?.name ?? null,
      projectDay0Date: boundProject?.day0Date ?? null,
      timelineRow: null,
    };

    if (dueDate === todayYmd) {
      setCelebrateOpen(false);
    }
    setTodos((prev) => [...prev, optimisticTodo]);
    triggerFlash(tempId);

    const result = await createTodoAction(
      resolvedProjectId !== null
        ? {
            title,
            priority,
            dueDate,
            projectId: resolvedProjectId,
          }
        : {
            title,
            priority,
            dueDate,
          },
    );

    if (!result.ok) {
      setTodos((prev) => prev.filter((item) => item.id !== tempId));
      if (isUnauthenticatedActionResult(result)) {
        redirectToLogin();
        return;
      }
      toast.error(result.message);
      return;
    }

    const created = result.data;
    setTodos((prev) =>
      prev.map((item) => (item.id === tempId ? created : item)),
    );
    triggerFlash(created.id);
    const dest = created.dueDate ? formatMonthDayCn(created.dueDate) : "待排期";
    toast.success(`已在「${dest}」生成「${created.title}」`);
  }

  async function handleUndoToggle(
    prevTodo: TodoView,
    currentServerTodo: TodoView,
  ) {
    if (prevTodo.status !== "COMPLETED" && prevTodo.dueDate === todayYmd) {
      setCelebrateOpen(false);
    }

    setTodos((prev) =>
      prev.map((item) => (item.id === prevTodo.id ? prevTodo : item)),
    );
    triggerFlash(prevTodo.id);

    const result =
      prevTodo.dueDate !== currentServerTodo.dueDate
        ? await updateTodoAction({
            id: prevTodo.id,
            status: prevTodo.status,
            dueDate: prevTodo.dueDate,
          })
        : await toggleTodoStatusAction({
            id: prevTodo.id,
            status: prevTodo.status,
          });

    if (!result.ok) {
      setTodos((prev) =>
        prev.map((item) =>
          item.id === prevTodo.id ? currentServerTodo : item,
        ),
      );
      if (isUnauthenticatedActionResult(result)) {
        redirectToLogin();
        return;
      }
      toast.error(result.message);
      return;
    }

    setTodos((prev) =>
      prev.map((item) =>
        item.id === prevTodo.id ? result.data.todo : item,
      ),
    );
  }

  async function handleToggleTodo(todo: TodoView) {
    if (todo.id.startsWith("optimistic-")) return;

    const wasTodayAllDone = isTodayAllCompleted(todos, todayYmd);
    const prevTodo = todo;
    const nextStatus: TodoStatus =
      prevTodo.status === "COMPLETED" ? "IN_PROGRESS" : "COMPLETED";
    const willAutoRoll =
      nextStatus === "IN_PROGRESS" &&
      prevTodo.projectId === null &&
      Boolean(prevTodo.dueDate && prevTodo.dueDate < todayYmd);

    const optimisticTodo: TodoView = {
      ...prevTodo,
      status: nextStatus,
      completedAt:
        nextStatus === "COMPLETED" ? new Date().toISOString() : null,
      dueDate: willAutoRoll
        ? nextWorkdayOnOrAfter(todayYmd)
        : prevTodo.dueDate,
      rolledFrom: willAutoRoll
        ? (prevTodo.rolledFrom ?? prevTodo.dueDate)
        : prevTodo.rolledFrom,
      sortOrder: null,
    };

    const nextTodos = todos.map((item) =>
      item.id === prevTodo.id ? optimisticTodo : item,
    );
    setTodos(nextTodos);
    triggerFlash(prevTodo.id);

    let openedCelebration = false;
    if (nextStatus === "IN_PROGRESS" && prevTodo.dueDate === todayYmd) {
      setCelebrateOpen(false);
    } else if (
      nextStatus === "COMPLETED" &&
      optimisticTodo.dueDate === todayYmd &&
      !wasTodayAllDone &&
      isTodayAllCompleted(nextTodos, todayYmd)
    ) {
      const todayCount = nextTodos.filter(
        (item) => item.dueDate === todayYmd,
      ).length;
      setCelebrateCount(todayCount);
      setCelebrateTriggerKey((k) => k + 1);
      setCelebrateOpen(true);
      openedCelebration = true;
    }

    const result = await toggleTodoStatusAction({
      id: prevTodo.id,
      status: nextStatus,
    });

    if (!result.ok) {
      setTodos((prev) =>
        prev.map((item) => (item.id === prevTodo.id ? prevTodo : item)),
      );
      if (openedCelebration) setCelebrateOpen(false);
      if (isUnauthenticatedActionResult(result)) {
        redirectToLogin();
        return;
      }
      toast.error(result.message);
      return;
    }

    const updated = result.data.todo;
    setTodos((prev) =>
      prev.map((item) => (item.id === prevTodo.id ? updated : item)),
    );

    let toastMsg = "";
    if (nextStatus === "COMPLETED") {
      toastMsg = `已完成「${updated.title}」，已自动置顶`;
    } else if (result.data.autoRolledTo) {
      toastMsg = `已恢复为进行中，并自动顺延至 ${formatMonthDayCn(result.data.autoRolledTo)}`;
    } else {
      toastMsg = `已恢复「${updated.title}」为进行中`;
    }

    toast.success(toastMsg, {
      action: {
        label: "撤销",
        onClick: () => {
          void handleUndoToggle(prevTodo, updated);
        },
      },
    });
  }

  async function handleUndoReschedule(
    prevTodo: TodoView,
    currentServerTodo: TodoView,
  ) {
    if (prevTodo.status === "IN_PROGRESS" && prevTodo.dueDate === todayYmd) {
      setCelebrateOpen(false);
    }

    setTodos((prev) =>
      prev.map((item) => (item.id === prevTodo.id ? prevTodo : item)),
    );
    triggerFlash(prevTodo.id);

    const result = await rescheduleTodoAction({
      id: prevTodo.id,
      dueDate: prevTodo.dueDate,
    });

    if (!result.ok) {
      setTodos((prev) =>
        prev.map((item) =>
          item.id === prevTodo.id ? currentServerTodo : item,
        ),
      );
      if (isUnauthenticatedActionResult(result)) {
        redirectToLogin();
        return;
      }
      toast.error(result.message);
      return;
    }

    setTodos((prev) =>
      prev.map((item) =>
        item.id === prevTodo.id ? result.data.todo : item,
      ),
    );
  }

  async function handleRescheduleTodo(
    todo: TodoView,
    targetDueDate: string | null,
  ) {
    if (todo.id.startsWith("optimistic-")) return;
    if (todo.dueDate === targetDueDate) return;

    if (
      targetDueDate &&
      todo.status === "IN_PROGRESS" &&
      todo.projectId === null &&
      targetDueDate < todayYmd
    ) {
      toast.info("未完成任务不能排到今天之前");
      return;
    }

    const prevTodo = todo;
    if (prevTodo.status === "IN_PROGRESS" && targetDueDate === todayYmd) {
      setCelebrateOpen(false);
    }

    const optimisticTodo: TodoView = {
      ...prevTodo,
      dueDate: targetDueDate,
      rolledFrom: null,
      sortOrder: null,
    };
    setTodos((prev) =>
      prev.map((item) => (item.id === prevTodo.id ? optimisticTodo : item)),
    );
    triggerFlash(prevTodo.id);

    const result = await rescheduleTodoAction({
      id: prevTodo.id,
      dueDate: targetDueDate,
    });

    if (!result.ok) {
      setTodos((prev) =>
        prev.map((item) => (item.id === prevTodo.id ? prevTodo : item)),
      );
      if (isUnauthenticatedActionResult(result)) {
        redirectToLogin();
        return;
      }
      toast.error(result.message);
      return;
    }

    const updated = result.data.todo;
    setTodos((prev) =>
      prev.map((item) => (item.id === prevTodo.id ? updated : item)),
    );

    const destText = targetDueDate
      ? formatMonthDayCn(targetDueDate)
      : "待排期";
    toast.success(`已将「${updated.title}」移至 ${destText}`, {
      action: {
        label: "撤销",
        onClick: () => {
          void handleUndoReschedule(prevTodo, updated);
        },
      },
    });
  }

  async function handleChangePriority(
    todo: TodoView,
    priority: TodoPriority | null,
  ) {
    if (todo.id.startsWith("optimistic-") || todo.priority === priority) return;

    const prevTodo = todo;
    setTodos((prev) =>
      prev.map((item) =>
        item.id === prevTodo.id ? { ...item, priority } : item,
      ),
    );

    const result = await updateTodoAction({
      id: prevTodo.id,
      priority,
    });

    if (!result.ok) {
      setTodos((prev) =>
        prev.map((item) => (item.id === prevTodo.id ? prevTodo : item)),
      );
      if (isUnauthenticatedActionResult(result)) {
        redirectToLogin();
        return;
      }
      toast.error(result.message);
      return;
    }

    setTodos((prev) =>
      prev.map((item) =>
        item.id === prevTodo.id ? result.data.todo : item,
      ),
    );
  }

  async function handleReorderTodos(orderedIds: string[]) {
    if (orderedIds.length === 0) return;
    const prevTodos = todos;
    const seq = ++reorderSeqRef.current;
    const orderMap = new Map(orderedIds.map((id, idx) => [id, idx]));

    setTodos((prev) =>
      prev.map((item) => {
        const nextOrder = orderMap.get(item.id);
        return nextOrder !== undefined ? { ...item, sortOrder: nextOrder } : item;
      }),
    );

    const result = await reorderTodosAction({ orderedIds });
    if (!result.ok) {
      if (reorderSeqRef.current === seq) {
        setTodos(prevTodos);
      }
      if (isUnauthenticatedActionResult(result)) {
        redirectToLogin();
        return;
      }
      toast.error(result.message);
    }
  }

  async function handleSaveEdit(
    todo: TodoView,
    patch: {
      title: string;
      titleRuns: TodoTitleRun[] | null;
      dueDate: string | null;
      priority: TodoPriority | null;
      notes: string | null;
      projectId?: string | null;
    },
  ) {
    if (todo.id.startsWith("optimistic-")) return;
    setSavingEdit(true);
    try {
      const projectChanged =
        patch.projectId !== undefined && patch.projectId !== todo.projectId;
      const result = await updateTodoAction({
        id: todo.id,
        title: patch.title,
        titleRuns: patch.titleRuns,
        dueDate: patch.dueDate,
        priority: patch.priority,
        notes: patch.notes,
        ...(projectChanged ? { projectId: patch.projectId } : {}),
      });

      if (!result.ok) {
        if (isUnauthenticatedActionResult(result)) {
          redirectToLogin();
          return;
        }
        toast.error(result.message);
        return;
      }

      const updated = result.data.todo;
      if (updated.status === "IN_PROGRESS" && updated.dueDate === todayYmd) {
        setCelebrateOpen(false);
      }
      setTodos((prev) =>
        prev.map((item) => (item.id === todo.id ? updated : item)),
      );
      triggerFlash(updated.id);
      setEditingTodoId(null);
      toast.success("已保存修改");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDeleteTodo || pendingDeleteTodo.id.startsWith("optimistic-")) {
      return;
    }
    const target = pendingDeleteTodo;
    setDeleting(true);
    try {
      const result = await deleteTodoAction(target.id);
      if (!result.ok) {
        if (isUnauthenticatedActionResult(result)) {
          redirectToLogin();
          return;
        }
        toast.error(result.message);
        return;
      }

      setTodos((prev) => prev.filter((item) => item.id !== target.id));
      if (editingTodoId === target.id) {
        setEditingTodoId(null);
      }
      setPendingDeleteTodo(null);
      toast.info(`已删除「${target.title}」`);
    } finally {
      setDeleting(false);
    }
  }

  function handleOpenEdit(todo: TodoView) {
    if (todo.id.startsWith("optimistic-")) return;
    setInlineCreate(null);
    setEditingTodoId(todo.id);
  }

  function handleOpenDaySheet(ymd: string) {
    setInlineCreate(null);
    setActiveDaySheetDate(ymd);
  }

  function handleDragStart(event: DragStartEvent) {
    const dragged = event.active.data.current?.todo as TodoView | undefined;
    setActiveDragTodo(dragged ?? null);
  }

  function handleDragEnd(event: DragEndEvent) {
    const dragged = event.active.data.current?.todo as TodoView | undefined;
    setActiveDragTodo(null);
    if (!dragged || !event.over) return;
    const overId = String(event.over.id);
    if (overId === "unscheduled-toolbar" || overId === "unscheduled-panel") {
      void handleRescheduleTodo(dragged, null);
    } else if (overId.startsWith("date:")) {
      void handleRescheduleTodo(dragged, overId.slice(5));
    }
  }

  return (
    <div className="flex min-h-full flex-col bg-surface-1">
      <header className="flex min-h-[56px] flex-wrap items-center gap-3 border-b border-border bg-surface-2 px-4 py-2 sm:px-5">
        <div className="min-w-0">
          <h1 className="text-sm font-semibold leading-tight text-foreground">
            待办清单
          </h1>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            进行中 {counts.inProgress} · 已完成 {counts.completed}
            {todayAllDone ? (
              <span className="ml-1.5 inline-flex items-center rounded bg-status-done-bg px-1.5 py-0.5 text-xs font-medium text-status-done">
                今日已全部完成
              </span>
            ) : null}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="视图模式"
          className="inline-flex items-center rounded-md border border-border bg-muted p-0.5 sm:ml-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mainView === "calendar"}
            onClick={() => {
              setInlineCreate(null);
              setMainView("calendar");
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
              mainView === "calendar"
                ? "bg-surface-2 text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <CalendarDays className="size-3.5" aria-hidden="true" />
            日历
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mainView === "list"}
            onClick={() => {
              setInlineCreate(null);
              setMainView("list");
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand",
              mainView === "list"
                ? "bg-surface-2 text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <List className="size-3.5" aria-hidden="true" />
            列表
          </button>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-2 left-2.5 size-3.5 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="搜索待办"
              placeholder="搜索待办…"
              className="h-8 w-44 rounded-md bg-surface-2 pr-2.5 pl-8 text-xs"
            />
          </div>

          {filterProjectOptions.length > 0 || projectFilter !== "ALL" ? (
            <Select value={projectFilter} onValueChange={setProjectFilter}>
              <SelectTrigger
                type="button"
                aria-label="按项目筛选"
                className="h-8 min-w-28 max-w-48 rounded-md bg-surface-2 px-2 text-xs"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">全部项目</SelectItem>
                {filterProjectOptions.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.code} · {p.name}
                  </SelectItem>
                ))}
                <SelectItem value="NONE">仅个人待办</SelectItem>
              </SelectContent>
            </Select>
          ) : null}

          <Select
            value={priorityFilter}
            onValueChange={(val) => setPriorityFilter(val as PriorityFilter)}
          >
            <SelectTrigger
              type="button"
              aria-label="按优先级筛选"
              className="h-8 min-w-28 rounded-md bg-surface-2 px-2 text-xs"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">全部优先级</SelectItem>
              <SelectItem value="HIGH">高优先级</SelectItem>
              <SelectItem value="MEDIUM">中优先级</SelectItem>
              <SelectItem value="LOW">低优先级</SelectItem>
              <SelectItem value="NONE">无优先级</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={statusFilter}
            onValueChange={(val) => setStatusFilter(val as StatusFilter)}
          >
            <SelectTrigger
              type="button"
              aria-label="按状态筛选"
              className="h-8 min-w-24 rounded-md bg-surface-2 px-2 text-xs"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL">全部状态</SelectItem>
              <SelectItem value="IN_PROGRESS">进行中</SelectItem>
              <SelectItem value="COMPLETED">已完成</SelectItem>
            </SelectContent>
          </Select>

          {hasFilter ? (
            <button
              type="button"
              onClick={resetFilters}
              className="h-8 rounded-md px-2 text-xs font-medium text-brand transition-colors hover:bg-brand-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              重置
            </button>
          ) : null}

          <Button
            type="button"
            size="sm"
            data-inline-trigger="true"
            onClick={handleQuickNewToday}
            title="直接在今天下展开行内输入框"
            className="h-8 gap-1.5 rounded-md px-3 text-xs"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            新建
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col">
        {mainView === "calendar" ? (
          <DndContext
            id="todos-dnd-context"
            sensors={sensors}
            collisionDetection={pointerWithin}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragCancel={() => setActiveDragTodo(null)}
          >
            <TodoCalendarView
              todayYmd={todayYmd}
              cursorDate={cursorDate}
              calendarMode={calendarMode}
              hideWeekends={hideWeekends}
              showUnscheduledPanel={showUnscheduledPanel}
              todos={filteredTodos}
              inlineCreate={inlineCreate}
              flashedIds={flashedIds}
              isDragging={activeDragTodo !== null}
              allowPastCreate={defaultCreateProjectId !== null}
              onShiftPeriod={(dir) => {
                setInlineCreate(null);
                setCursorDate(
                  calendarMode === "month"
                    ? shiftMonthStart(cursorDate, dir)
                    : addDaysYmd(cursorDate, dir * 7),
                );
              }}
              onGoToToday={() => {
                setInlineCreate(null);
                setCursorDate(todayYmd);
              }}
              onSetCalendarMode={(mode) => {
                setInlineCreate(null);
                setCalendarMode(mode);
              }}
              onToggleHideWeekends={handleToggleHideWeekends}
              onToggleUnscheduledPanel={() =>
                setShowUnscheduledPanel((prev) => !prev)
              }
              onOpenInlineCreate={handleOpenInlineCreate}
              onCommitInlineCreate={(dueDate, title, priority) => {
                void handleCreateTodo(dueDate, title, priority);
              }}
              onCancelInlineCreate={() => setInlineCreate(null)}
              onToggleTodo={(todo) => {
                void handleToggleTodo(todo);
              }}
              onEditTodo={handleOpenEdit}
              onOpenDaySheet={handleOpenDaySheet}
            />

            <DragOverlay dropAnimation={null}>
              {activeDragTodo ? (
                <div
                  className={cn(
                    "flex max-w-[240px] items-center gap-1.5 rounded-md border border-brand bg-surface-3 px-2.5 py-1.5 text-xs shadow-md",
                    activeDragTodo.priority &&
                      PRIORITY_UI[activeDragTodo.priority].leftBorderClass,
                  )}
                >
                  <span
                    className={cn(
                      "size-3.5 shrink-0 rounded-full border-[1.5px]",
                      activeDragTodo.status === "COMPLETED"
                        ? "border-status-done bg-status-done"
                        : "border-status-idle",
                    )}
                  />
                  <span
                    className={cn(
                      "min-w-0 flex-1 truncate font-medium",
                      activeDragTodo.status === "COMPLETED"
                        ? "line-through text-muted-foreground"
                        : "text-foreground",
                    )}
                  >
                    <TodoTitle
                      title={activeDragTodo.title}
                      titleRuns={activeDragTodo.titleRuns}
                      done={activeDragTodo.status === "COMPLETED"}
                    />
                  </span>
                  <TodoPriorityBadge priority={activeDragTodo.priority} />
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>
        ) : (
          <TodoListView
            todayYmd={todayYmd}
            todos={filteredTodos}
            listGroupBy={listGroupBy}
            showCompleted={showCompleted}
            canReorder={canReorderList}
            isTodayAllDone={todayAllDone}
            projectOptions={initialProjectOptions}
            defaultProjectId={defaultCreateProjectId}
            inlineCreate={inlineCreate}
            flashedIds={flashedIds}
            quickInputRef={listQuickInputRef}
            onSetListGroupBy={(group) => {
              setInlineCreate(null);
              setListGroupBy(group);
            }}
            onSetShowCompleted={setShowCompleted}
            onReorderTodos={(orderedIds) => {
              void handleReorderTodos(orderedIds);
            }}
            onQuickCreate={(title, priority, dueDate, projectId) => {
              void handleCreateTodo(dueDate, title, priority, projectId);
            }}
            onOpenInlineCreate={handleOpenInlineCreate}
            onCommitInlineCreate={(dueDate, title, priority) => {
              void handleCreateTodo(dueDate, title, priority);
            }}
            onCancelInlineCreate={() => setInlineCreate(null)}
            onToggleTodo={(todo) => {
              void handleToggleTodo(todo);
            }}
            onChangePriority={(todo, prio) => {
              void handleChangePriority(todo, prio);
            }}
            onEditTodo={handleOpenEdit}
            onRequestDelete={(todo) => setPendingDeleteTodo(todo)}
          />
        )}
      </div>

      <TodoDaySheet
        dateYmd={activeDaySheetDate}
        todayYmd={todayYmd}
        todos={filteredTodos}
        flashedIds={flashedIds}
        onClose={() => setActiveDaySheetDate(null)}
        onToggleTodo={(todo) => {
          void handleToggleTodo(todo);
        }}
        onEditTodo={handleOpenEdit}
        onQuickCreate={(dueDate, title) => {
          void handleCreateTodo(dueDate, title, null);
        }}
      />

      <TodoEditSheet
        todo={editingTodo}
        todayYmd={todayYmd}
        projectOptions={initialProjectOptions}
        saving={savingEdit}
        onClose={() => setEditingTodoId(null)}
        onToggleStatus={(todo) => {
          void handleToggleTodo(todo);
        }}
        onSave={handleSaveEdit}
        onRequestDelete={(todo) => setPendingDeleteTodo(todo)}
      />

      <AlertDialog
        open={pendingDeleteTodo !== null}
        onOpenChange={(open) => {
          if (!open && !deleting) {
            setPendingDeleteTodo(null);
          }
        }}
      >
        <AlertDialogContent className="rounded-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除</AlertDialogTitle>
            <AlertDialogDescription>
              {pendingDeleteTodo
                ? `「${pendingDeleteTodo.title}」将被永久删除，此操作不可撤销。`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="rounded-b-lg">
            <AlertDialogCancel disabled={deleting}>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmDelete();
              }}
            >
              {deleting ? "删除中…" : "确认删除"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <TodoCelebrationOverlay
        open={celebrateOpen}
        completedCount={celebrateCount}
        todayYmd={todayYmd}
        triggerKey={celebrateTriggerKey}
        onClose={() => setCelebrateOpen(false)}
      />
    </div>
  );
}
