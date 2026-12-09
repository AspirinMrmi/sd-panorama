"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarDays,
  CalendarRange,
  ChevronDown,
  ChevronUp,
  ListTodo,
  Lock,
  LockOpen,
  RotateCcw,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  isUnauthenticatedActionResult,
  redirectToLogin,
} from "@/features/auth/client/redirect-to-login";
import {
  ADJUSTED_WORKDAYS_2027,
  STATUTORY_HOLIDAYS_2027,
} from "@/features/project-timeline/holidays-2027";
import { updateProjectTimelineAction } from "@/features/project-timeline/server/timeline-actions";
import {
  computeDayOffset,
  computeTimelineCellDate,
  formatTimelineDate,
  getDefaultTimelineAnchorDate,
  getTimelineWeekdayIndex,
  parseDayInput,
  TIMELINE_MAX_ROWS,
  TIMELINE_MAX_WEEKS,
  TIMELINE_MIN_ROWS,
  TIMELINE_MIN_WEEKS,
  TIMELINE_PERIOD_PRESETS,
  TIMELINE_WEEKDAYS,
  type ProjectTimelinePageData,
  type ProjectTimelineView,
  type TimelineCustomHoliday,
  type TimelineDateFormat,
  type TimelineFillMode,
  type TimelineRowMeta,
} from "@/features/project-timeline/timeline-domain";
import { TodoCircleButton } from "@/features/todos/components/todo-circle-button";
import { TodoTitle } from "@/features/todos/components/todo-title";
import {
  createTodoAction,
  deleteTodoAction,
  toggleTodoStatusAction,
  updateTodoAction,
} from "@/features/todos/server/todo-actions";
import {
  addDaysYmd,
  formatWeekdayCn,
  getMondayOfWeek,
  isValidYmd,
  type TodoProjectOption,
  type TodoView,
} from "@/features/todos/todo-domain";
import { TODO_TITLE_MAX_LENGTH } from "@/features/todos/todo-title-rich";
import { cn } from "@/lib/utils";
import { HolidayConfigDialog } from "./holiday-config-dialog";
import {
  calendarDateToYmd,
  TimelineDatePicker,
  ymdToCalendarDate,
} from "./timeline-date-picker";

const ROW_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
const ALL_DAY_INDICES = [0, 1, 2, 3, 4, 5, 6] as const;
const WEEKDAY_INDICES = [0, 1, 2, 3, 4] as const;

const ADJUSTED_WORKDAY_MAP = new Map(
  ADJUSTED_WORKDAYS_2027.map((item) => [item.date, item]),
);

const OPTIMISTIC_TODO_PREFIX = "optimistic-todo-";

function createBooleanPreferenceStore(storageKey: string) {
  let memoryFallback = false;
  const listeners = new Set<() => void>();

  function read(): boolean {
    try {
      return window.localStorage.getItem(storageKey) === "1";
    } catch {
      return memoryFallback;
    }
  }

  function write(next: boolean): void {
    memoryFallback = next;
    try {
      window.localStorage.setItem(storageKey, next ? "1" : "0");
    } catch {
      // 存储受限时保留内存偏好并继续通知订阅组件
    }
    for (const listener of listeners) {
      listener();
    }
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    function onStorage(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) {
        listener();
      }
    }
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  }

  return {
    read,
    write,
    subscribe,
    getServerSnapshot: () => false,
  };
}

const hideWeekendsStore = createBooleanPreferenceStore(
  "sd-panorama.project-timeline.hide-weekends",
);
const hideNotesStore = createBooleanPreferenceStore(
  "sd-panorama.project-timeline.hide-notes",
);

// shortcut: per-project date lock preference is stored in browser localStorage rather than DB.
const lockDatesStores = new Map<
  string,
  ReturnType<typeof createBooleanPreferenceStore>
>();

function getLockDatesStore(projectId: string) {
  let store = lockDatesStores.get(projectId);
  if (!store) {
    store = createBooleanPreferenceStore(
      `sd-panorama.project-timeline.lock-dates.${projectId}`,
    );
    lockDatesStores.set(projectId, store);
  }
  return store;
}

const DATE_LOCKED_TOOLTIP = "已锁定日期，解锁后可编辑";

type TimelinePatch = Partial<Omit<ProjectTimelineView, "projectId">>;

type HolidayLookup = {
  date: string;
  cn: string;
  en: string;
  custom: boolean;
};

type FlashTarget = {
  date: string | null;
  todoId: string | null;
};

export type ProjectTimelineWorkspaceProps = {
  initialData: ProjectTimelinePageData;
  initialHighlightDate?: string;
  initialHighlightTodoId?: string;
};

function isImeComposing(event: KeyboardEvent<HTMLInputElement>): boolean {
  return event.nativeEvent.isComposing || event.keyCode === 229;
}

function isOptimisticId(id: string): boolean {
  return id.startsWith(OPTIMISTIC_TODO_PREFIX);
}

function clampInt(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

export function ProjectTimelineWorkspace({
  initialData,
  initialHighlightDate,
  initialHighlightTodoId,
}: ProjectTimelineWorkspaceProps) {
  const router = useRouter();
  const { project, canEdit, todayYmd } = initialData;

  const hideWeekends = useSyncExternalStore(
    hideWeekendsStore.subscribe,
    hideWeekendsStore.read,
    hideWeekendsStore.getServerSnapshot,
  );
  const hideNotes = useSyncExternalStore(
    hideNotesStore.subscribe,
    hideNotesStore.read,
    hideNotesStore.getServerSnapshot,
  );
  const lockDatesStore = useMemo(
    () => getLockDatesStore(project.id),
    [project.id],
  );
  const datesLocked = useSyncExternalStore(
    lockDatesStore.subscribe,
    lockDatesStore.read,
    lockDatesStore.getServerSnapshot,
  );
  const canEditDates = canEdit && !datesLocked;
  const lockedTooltip = canEdit && datesLocked ? DATE_LOCKED_TOOLTIP : undefined;

  const [timeline, setTimeline] = useState<ProjectTimelineView>(
    initialData.timeline,
  );
  const [todos, setTodos] = useState<TodoView[]>(initialData.todos);
  const [settingsExpanded, setSettingsExpanded] = useState(true);
  const [holidayDialogOpen, setHolidayDialogOpen] = useState(false);
  const [holidaySaving, setHolidaySaving] = useState(false);
  const [isCustomPeriod, setIsCustomPeriod] = useState(
    () =>
      !TIMELINE_PERIOD_PRESETS.some(
        (preset) => preset.weeks === initialData.timeline.weeksCount,
      ),
  );

  const [weeksDraft, setWeeksDraft] = useState<string | null>(null);
  const [rowMetaDrafts, setRowMetaDrafts] = useState<Record<string, string>>(
    {},
  );

  const [datePopoverKey, setDatePopoverKey] = useState<string | null>(null);
  const [datePopoverValue, setDatePopoverValue] = useState<string>("");

  const [editingDayKey, setEditingDayKey] = useState<string | null>(null);
  const [editingDayValue, setEditingDayValue] = useState<string>("");

  const [addingCellKey, setAddingCellKey] = useState<string | null>(null);
  const [addingCellValue, setAddingCellValue] = useState<string>("");

  const [editingTodoId, setEditingTodoId] = useState<string | null>(null);
  const [editingTodoValue, setEditingTodoValue] = useState<string>("");

  const [outOfRangeDismissed, setOutOfRangeDismissed] = useState(false);
  const [flashTarget, setFlashTarget] = useState<FlashTarget | null>(() =>
    initialHighlightDate || initialHighlightTodoId
      ? {
          date: initialHighlightDate ?? null,
          todoId: initialHighlightTodoId ?? null,
        }
      : null,
  );

  const timelineRef = useRef<ProjectTimelineView>(initialData.timeline);
  const lastCommittedTimelineRef = useRef<ProjectTimelineView>(
    initialData.timeline,
  );
  const timelineReqSeqRef = useRef(0);
  const optimisticTodoSeqRef = useRef(0);
  const weeksInputRef = useRef<HTMLInputElement | null>(null);
  const focusCustomWeeksOnCloseRef = useRef(false);

  const skipDayBlurRef = useRef(false);
  const skipAddBlurRef = useRef(false);
  const skipEditBlurRef = useRef(false);
  const skipWeeksBlurRef = useRef(false);
  const skipRowMetaBlurRef = useRef<string | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  function triggerFlash(target: FlashTarget) {
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    setFlashTarget(target);
    flashTimerRef.current = window.setTimeout(() => {
      setFlashTarget(null);
      flashTimerRef.current = null;
    }, 1800);
  }

  useEffect(() => {
    if (!initialHighlightDate && !initialHighlightTodoId) return;

    let targetEl: Element | null = null;
    if (initialHighlightTodoId) {
      targetEl =
        Array.from(document.querySelectorAll("[data-timeline-todo-id]")).find(
          (el) =>
            el.getAttribute("data-timeline-todo-id") === initialHighlightTodoId,
        ) ?? null;
    } else if (initialHighlightDate) {
      targetEl =
        Array.from(document.querySelectorAll("[data-timeline-date]")).find(
          (el) =>
            el.getAttribute("data-timeline-date") === initialHighlightDate,
        ) ?? null;
    }

    targetEl?.scrollIntoView?.({ behavior: "smooth", block: "center" });

    flashTimerRef.current = window.setTimeout(() => {
      setFlashTarget(null);
      flashTimerRef.current = null;
    }, 1800);

    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
    };
  }, [initialHighlightDate, initialHighlightTodoId]);

  const switcherOptions = useMemo<TodoProjectOption[]>(() => {
    const exists = initialData.projectOptions.some(
      (option) => option.id === project.id,
    );
    if (exists) return initialData.projectOptions;
    return [
      {
        id: project.id,
        code: project.code,
        name: project.name,
        day0Date: timeline.day0Date,
      },
      ...initialData.projectOptions,
    ];
  }, [
    initialData.projectOptions,
    project.code,
    project.id,
    project.name,
    timeline.day0Date,
  ]);

  const holidayMap = useMemo<Map<string, HolidayLookup>>(() => {
    const map = new Map<string, HolidayLookup>();
    for (const h of STATUTORY_HOLIDAYS_2027) {
      map.set(h.date, {
        date: h.date,
        cn: h.cn,
        en: h.en,
        custom: false,
      });
    }
    for (const h of timeline.customHolidays) {
      if (!isValidYmd(h.date)) continue;
      map.set(h.date, {
        date: h.date,
        cn: h.cn,
        en: h.en,
        custom: true,
      });
    }
    return map;
  }, [timeline.customHolidays]);

  const todosByDate = useMemo<Map<string, TodoView[]>>(() => {
    const map = new Map<string, TodoView[]>();
    for (const todo of todos) {
      if (!todo.dueDate) continue;
      const bucket = map.get(todo.dueDate);
      if (bucket) {
        bucket.push(todo);
      } else {
        map.set(todo.dueDate, [todo]);
      }
    }
    for (const bucket of map.values()) {
      bucket.sort(
        (a, b) =>
          a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
      );
    }
    return map;
  }, [todos]);

  const weekDateMatrix = useMemo<Array<Array<string | null>>>(() => {
    const matrix: Array<Array<string | null>> = [];
    for (let w = 0; w < timeline.weeksCount; w++) {
      const row: Array<string | null> = [];
      for (let d = 0; d < 7; d++) {
        row.push(computeTimelineCellDate(timeline, w, d));
      }
      matrix.push(row);
    }
    return matrix;
  }, [timeline]);

  const hiddenWeekendTodoCount = useMemo(() => {
    if (!hideWeekends) return 0;
    let count = 0;
    for (const week of weekDateMatrix) {
      for (const dayIdx of [5, 6] as const) {
        const dt = week[dayIdx];
        if (dt) {
          count += todosByDate.get(dt)?.length ?? 0;
        }
      }
    }
    return count;
  }, [hideWeekends, todosByDate, weekDateMatrix]);

  const visibleDayIndices = hideWeekends ? WEEKDAY_INDICES : ALL_DAY_INDICES;
  const lastVisibleDayIdx = visibleDayIndices[visibleDayIndices.length - 1];

  const tableMinWidthClass = hideWeekends
    ? hideNotes
      ? "min-w-[640px]"
      : "min-w-[760px]"
    : hideNotes
      ? "min-w-[860px]"
      : "min-w-[980px]";

  const highlightOutOfRange = useMemo(() => {
    if (!initialHighlightDate || outOfRangeDismissed) return false;
    let firstVisible: string | null = null;
    let lastVisible: string | null = null;
    for (const week of weekDateMatrix) {
      for (const dt of week) {
        if (!dt) continue;
        if (firstVisible === null) firstVisible = dt;
        lastVisible = dt;
      }
    }
    if (!firstVisible || !lastVisible) return true;
    return (
      initialHighlightDate < firstVisible || initialHighlightDate > lastVisible
    );
  }, [initialHighlightDate, outOfRangeDismissed, weekDateMatrix]);

  const matchedPreset = TIMELINE_PERIOD_PRESETS.find(
    (preset) => preset.weeks === timeline.weeksCount,
  );
  const showCustomWeeksInput = isCustomPeriod || !matchedPreset;
  const periodSelectValue = showCustomWeeksInput
    ? "custom"
    : String(matchedPreset.weeks);

  const popoverSelectedDay = useMemo(
    () => ymdToCalendarDate(datePopoverValue),
    [datePopoverValue],
  );
  const todayCalendarDate = useMemo(
    () => ymdToCalendarDate(todayYmd) ?? new Date(),
    [todayYmd],
  );

  async function patchTimeline(
    patch: TimelinePatch,
    successMessage?: string,
  ): Promise<boolean> {
    if (!canEdit) return false;

    const nextTimeline: ProjectTimelineView = {
      ...timelineRef.current,
      ...patch,
    };
    const reqSeq = ++timelineReqSeqRef.current;
    timelineRef.current = nextTimeline;
    setTimeline(nextTimeline);

    try {
      const result = await updateProjectTimelineAction({
        projectId: project.id,
        ...patch,
      });

      if (isUnauthenticatedActionResult(result)) {
        redirectToLogin();
        return false;
      }

      if (!result.ok) {
        if (reqSeq === timelineReqSeqRef.current) {
          timelineRef.current = lastCommittedTimelineRef.current;
          setTimeline(lastCommittedTimelineRef.current);
        }
        toast.error(result.message || "保存失败，请重试");
        return false;
      }

      lastCommittedTimelineRef.current = result.data;
      if (reqSeq === timelineReqSeqRef.current) {
        timelineRef.current = result.data;
        setTimeline(result.data);
      }
      if (successMessage) {
        toast.success(successMessage);
      }
      return true;
    } catch {
      if (reqSeq === timelineReqSeqRef.current) {
        timelineRef.current = lastCommittedTimelineRef.current;
        setTimeline(lastCommittedTimelineRef.current);
      }
      toast.error("保存失败，请重试");
      return false;
    }
  }

  function handlePeriodSelectChange(value: string) {
    if (value === "custom") {
      focusCustomWeeksOnCloseRef.current = true;
      setIsCustomPeriod(true);
      return;
    }
    const weeks = clampInt(
      Number(value),
      TIMELINE_MIN_WEEKS,
      TIMELINE_MAX_WEEKS,
    );
    focusCustomWeeksOnCloseRef.current = false;
    setIsCustomPeriod(false);
    setWeeksDraft(null);
    if (weeks !== timeline.weeksCount) {
      void patchTimeline({ weeksCount: weeks });
    }
  }

  function commitWeeksDraft(rawValue?: string) {
    const raw = (rawValue ?? weeksDraft ?? "").trim();
    setWeeksDraft(null);
    if (!raw) return;
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed)) return;
    const nextWeeks = clampInt(parsed, TIMELINE_MIN_WEEKS, TIMELINE_MAX_WEEKS);
    if (nextWeeks !== timelineRef.current.weeksCount) {
      void patchTimeline({ weeksCount: nextWeeks });
    }
  }

  function handleRowsChange(nextRowsRaw: number) {
    const nextRows = clampInt(nextRowsRaw, TIMELINE_MIN_ROWS, TIMELINE_MAX_ROWS);
    if (nextRows === timelineRef.current.rowsPerWeek) return;
    void patchTimeline({ rowsPerWeek: nextRows });
  }

  function handleToggleDatesLocked(nextLocked: boolean) {
    if (!canEdit) return;
    lockDatesStore.write(nextLocked);
    if (nextLocked) {
      setDatePopoverKey(null);
      if (editingDayKey !== null) {
        skipDayBlurRef.current = true;
        setEditingDayKey(null);
        setEditingDayValue("");
      }
    }
  }

  function handleDay0Change(value: string | null) {
    if (!canEditDates) return;
    if (!value) {
      if (timelineRef.current.day0Date !== null) {
        void patchTimeline({ day0Date: null }, "已清空 Day 0 基准日期");
      }
      return;
    }
    if (!isValidYmd(value) || value === timelineRef.current.day0Date) return;
    void patchTimeline({ day0Date: value }, `Day 0 已更新为 ${value}`);
  }

  function handleStartDateShortcut(value: string | null) {
    if (!canEditDates || !value || !isValidYmd(value)) return;
    const anchorDayIdx = getTimelineWeekdayIndex(value);
    void patchTimeline(
      {
        anchorWeekIdx: 0,
        anchorDayIdx,
        anchorDate: value,
        fillMode: "forward",
      },
      `起始日期已设为 ${value}（${formatWeekdayCn(value)}）并自动顺延`,
    );
  }

  function handleDateFormatChange(format: TimelineDateFormat) {
    if (format === timelineRef.current.dateFormat) return;
    void patchTimeline({ dateFormat: format });
  }

  function handleResetCurrentMonth() {
    if (!canEditDates) return;
    const defaultAnchor = getDefaultTimelineAnchorDate(todayYmd);
    setIsCustomPeriod(false);
    setWeeksDraft(null);
    void patchTimeline(
      {
        anchorWeekIdx: 0,
        anchorDayIdx: 0,
        anchorDate: defaultAnchor,
        fillMode: "forward",
        weeksCount: 6,
        rowsPerWeek: 2,
      },
      "已恢复本月默认视图",
    );
  }

  function handleJumpToHighlightWeek() {
    if (!initialHighlightDate) return;
    const monday = getMondayOfWeek(initialHighlightDate);
    setOutOfRangeDismissed(true);
    if (canEditDates) {
      void patchTimeline(
        {
          anchorWeekIdx: 0,
          anchorDayIdx: 0,
          anchorDate: monday,
          fillMode: "forward",
        },
        `已定位至 ${monday} 所在周`,
      );
    } else {
      setTimeline((current) => ({
        ...current,
        anchorWeekIdx: 0,
        anchorDayIdx: 0,
        anchorDate: monday,
        fillMode: "forward",
      }));
    }
    triggerFlash({
      date: initialHighlightDate,
      todoId: initialHighlightTodoId ?? null,
    });
  }

  function handleOpenDatePopover(
    weekIdx: number,
    dayIdx: number,
    cellDate: string | null,
  ) {
    if (!canEditDates) return;
    setDatePopoverKey(`${weekIdx}:${dayIdx}`);
    setDatePopoverValue(cellDate ?? timeline.anchorDate ?? todayYmd);
  }

  function handleApplyDatePopover(
    weekIdx: number,
    fillMode: TimelineFillMode,
  ) {
    if (!canEditDates) return;
    if (!isValidYmd(datePopoverValue)) {
      toast.error("请选择有效日期");
      return;
    }
    setDatePopoverKey(null);
    void patchTimeline(
      {
        anchorWeekIdx: weekIdx,
        anchorDayIdx: getTimelineWeekdayIndex(datePopoverValue),
        anchorDate: datePopoverValue,
        fillMode,
      },
      fillMode === "both" ? "已双向铺满日期" : "已从此格自动向后顺延日期",
    );
  }

  function startEditDayCell(
    weekIdx: number,
    dayIdx: number,
    currentOffset: number | null,
  ) {
    if (!canEditDates) return;
    skipDayBlurRef.current = false;
    setEditingDayKey(`${weekIdx}:${dayIdx}`);
    setEditingDayValue(currentOffset === null ? "" : String(currentOffset));
  }

  function cancelEditDayCell() {
    skipDayBlurRef.current = true;
    setEditingDayKey(null);
    setEditingDayValue("");
  }

  function commitEditDayCell(cellDate: string) {
    const raw = editingDayValue.trim();
    skipDayBlurRef.current = true;
    setEditingDayKey(null);
    setEditingDayValue("");

    if (!canEditDates || !raw) return;

    const parsedOffset = parseDayInput(raw);
    if (parsedOffset === null) {
      toast.error("请输入整数，如 0、day0、-5 或 Day 3");
      return;
    }

    const nextDay0 = addDaysYmd(cellDate, -parsedOffset);
    if (nextDay0 === timelineRef.current.day0Date) return;
    void patchTimeline(
      { day0Date: nextDay0 },
      `已推算 Day 0 为 ${nextDay0}，前后格 Day 编号已同步`,
    );
  }

  function commitRowMeta(
    rowKey: string,
    field: "group" | "note",
    rawValue: string,
  ) {
    const draftKey = `${rowKey}:${field}`;
    const trimmed = rawValue.trim();

    setRowMetaDrafts((current) => {
      if (!(draftKey in current)) return current;
      const next = { ...current };
      delete next[draftKey];
      return next;
    });

    if (!canEdit) return;

    const existing = timelineRef.current.rowMeta[rowKey] ?? {
      group: "",
      note: "",
    };
    if (existing[field] === trimmed) return;

    const nextEntry = {
      group: field === "group" ? trimmed : existing.group,
      note: field === "note" ? trimmed : existing.note,
    };
    const nextRowMeta: TimelineRowMeta = { ...timelineRef.current.rowMeta };
    if (!nextEntry.group && !nextEntry.note) {
      delete nextRowMeta[rowKey];
    } else {
      nextRowMeta[rowKey] = nextEntry;
    }

    void patchTimeline({ rowMeta: nextRowMeta });
  }

  async function handleAddCustomHoliday(
    entry: TimelineCustomHoliday,
  ): Promise<boolean> {
    if (!canEdit) return false;
    setHolidaySaving(true);
    try {
      const existing = timelineRef.current.customHolidays.filter(
        (h) => h.date !== entry.date,
      );
      const nextHolidays = [...existing, entry].sort((a, b) =>
        a.date.localeCompare(b.date),
      );
      return await patchTimeline(
        { customHolidays: nextHolidays },
        `已追加假期：${entry.date} ${entry.en}`,
      );
    } finally {
      setHolidaySaving(false);
    }
  }

  async function handleRemoveCustomHoliday(date: string): Promise<void> {
    if (!canEdit) return;
    setHolidaySaving(true);
    try {
      const nextHolidays = timelineRef.current.customHolidays.filter(
        (h) => h.date !== date,
      );
      await patchTimeline(
        { customHolidays: nextHolidays },
        "已移除自定义假期",
      );
    } finally {
      setHolidaySaving(false);
    }
  }

  function startAddCellTodo(cellDate: string, rowIdx: number) {
    if (!canEdit) return;
    skipAddBlurRef.current = false;
    setAddingCellKey(`${cellDate}:${rowIdx}`);
    setAddingCellValue("");
  }

  function cancelAddCellTodo() {
    skipAddBlurRef.current = true;
    setAddingCellKey(null);
    setAddingCellValue("");
  }

  async function commitAddCellTodo(cellDate: string, rowIdx: number) {
    const title = addingCellValue.trim();
    skipAddBlurRef.current = true;
    setAddingCellKey(null);
    setAddingCellValue("");

    if (!title || !canEdit) return;

    const tempId = `${OPTIMISTIC_TODO_PREFIX}${++optimisticTodoSeqRef.current}`;
    const optimisticTodo: TodoView = {
      id: tempId,
      title,
      titleRuns: null,
      notes: null,
      status: "IN_PROGRESS",
      priority: null,
      dueDate: cellDate,
      rolledFrom: null,
      completedAt: null,
      sortOrder: null,
      createdAt: new Date().toISOString(),
      projectId: project.id,
      projectCode: project.code,
      projectName: project.name,
      projectDay0Date: timelineRef.current.day0Date,
      timelineRow: rowIdx,
    };

    setTodos((current) => [...current, optimisticTodo]);

    try {
      const result = await createTodoAction({
        title,
        dueDate: cellDate,
        projectId: project.id,
        timelineRow: rowIdx,
      });

      if (isUnauthenticatedActionResult(result)) {
        redirectToLogin();
        return;
      }

      if (!result.ok) {
        setTodos((current) => current.filter((item) => item.id !== tempId));
        toast.error(result.message || "添加事项失败");
        return;
      }

      setTodos((current) =>
        current.map((item) => (item.id === tempId ? result.data : item)),
      );
      triggerFlash({ date: cellDate, todoId: result.data.id });
      toast.success("已添加事项并同步至待办清单");
    } catch {
      setTodos((current) => current.filter((item) => item.id !== tempId));
      toast.error("添加事项失败，请重试");
    }
  }

  function startInlineEditTodo(todo: TodoView) {
    if (!canEdit || isOptimisticId(todo.id)) return;
    skipEditBlurRef.current = false;
    setEditingTodoId(todo.id);
    setEditingTodoValue(todo.title);
  }

  function cancelInlineEditTodo() {
    skipEditBlurRef.current = true;
    setEditingTodoId(null);
    setEditingTodoValue("");
  }

  async function commitInlineEditTodo(todo: TodoView) {
    const nextTitle = editingTodoValue.trim();
    skipEditBlurRef.current = true;
    setEditingTodoId(null);
    setEditingTodoValue("");

    if (!canEdit || !nextTitle || nextTitle === todo.title) return;

    const previousTodo = todo;
    setTodos((current) =>
      current.map((item) =>
        item.id === todo.id
          ? { ...item, title: nextTitle, titleRuns: null }
          : item,
      ),
    );

    try {
      const result = await updateTodoAction({
        id: todo.id,
        title: nextTitle,
        ...(todo.titleRuns ? { titleRuns: null } : {}),
      });

      if (isUnauthenticatedActionResult(result)) {
        redirectToLogin();
        return;
      }

      if (!result.ok) {
        setTodos((current) =>
          current.map((item) => (item.id === todo.id ? previousTodo : item)),
        );
        toast.error(result.message || "更新事项失败");
        return;
      }

      setTodos((current) =>
        current.map((item) => (item.id === todo.id ? result.data.todo : item)),
      );
      toast.success("已更新并同步至待办清单");
    } catch {
      setTodos((current) =>
        current.map((item) => (item.id === todo.id ? previousTodo : item)),
      );
      toast.error("更新事项失败，请重试");
    }
  }

  async function handleToggleTodo(todo: TodoView) {
    if (!canEdit || isOptimisticId(todo.id)) return;
    const nextStatus =
      todo.status === "COMPLETED" ? "IN_PROGRESS" : "COMPLETED";
    const previousTodo = todo;

    setTodos((current) =>
      current.map((item) =>
        item.id === todo.id
          ? {
              ...item,
              status: nextStatus,
              completedAt:
                nextStatus === "COMPLETED" ? new Date().toISOString() : null,
            }
          : item,
      ),
    );

    try {
      const result = await toggleTodoStatusAction({
        id: todo.id,
        status: nextStatus,
      });

      if (isUnauthenticatedActionResult(result)) {
        redirectToLogin();
        return;
      }

      if (!result.ok) {
        setTodos((current) =>
          current.map((item) => (item.id === todo.id ? previousTodo : item)),
        );
        toast.error(result.message || "更新状态失败");
        return;
      }

      setTodos((current) =>
        current.map((item) => (item.id === todo.id ? result.data.todo : item)),
      );
      toast.success(
        nextStatus === "COMPLETED" ? "已完成，已双向同步状态" : "已恢复为进行中",
      );
    } catch {
      setTodos((current) =>
        current.map((item) => (item.id === todo.id ? previousTodo : item)),
      );
      toast.error("更新状态失败，请重试");
    }
  }

  async function handleDeleteTodo(todo: TodoView) {
    if (!canEdit || isOptimisticId(todo.id)) return;
    const previousTodo = todo;

    setTodos((current) => current.filter((item) => item.id !== todo.id));

    try {
      const result = await deleteTodoAction(todo.id);

      if (isUnauthenticatedActionResult(result)) {
        redirectToLogin();
        return;
      }

      if (!result.ok) {
        setTodos((current) => [...current, previousTodo]);
        toast.error(result.message || "删除事项失败");
        return;
      }

      toast.success("已从 Timeline 与待办清单中删除");
    } catch {
      setTodos((current) => [...current, previousTodo]);
      toast.error("删除事项失败，请重试");
    }
  }

  return (
    <div className="flex min-h-full flex-col bg-surface-1">
      {/* Top Header Bar */}
      <header className="flex min-h-14 flex-wrap items-center justify-between gap-2.5 border-b border-border bg-surface-2 px-4 py-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <nav
            aria-label="面包屑导航"
            className="flex min-w-0 items-center gap-1.5 text-xs"
          >
            <Link
              href="/projects"
              className="shrink-0 text-muted-foreground transition-colors hover:text-foreground hover:underline"
            >
              我的项目
            </Link>
            <span className="text-muted-foreground" aria-hidden="true">
              /
            </span>
            <h1 className="max-w-[260px] truncate font-semibold text-foreground">
              [{project.code}] {project.name}
            </h1>
          </nav>

          {!canEdit ? (
            <span className="inline-flex h-6 items-center gap-1 rounded-md border border-border bg-muted px-2 text-[11px] font-medium text-muted-foreground">
              <Lock className="size-3" aria-hidden="true" />
              只读 · 负责人 {project.ownerName}
            </span>
          ) : null}

          <Select
            value={project.id}
            onValueChange={(nextId) => {
              if (nextId && nextId !== project.id) {
                router.push(`/projects/${nextId}/timeline`);
              }
            }}
          >
            <SelectTrigger
              type="button"
              aria-label="切换项目"
              className="h-8 max-w-[220px] rounded-md bg-surface-2 px-2.5 text-xs font-medium"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {switcherOptions.map((option) => (
                <SelectItem
                  key={option.id}
                  value={option.id}
                  className="text-xs"
                >
                  {option.code} · {option.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 rounded-md border-brand/30 bg-brand-muted px-2.5 text-xs font-medium text-brand hover:bg-brand-muted/80 hover:text-brand"
          >
            <Link href={`/todos?projectId=${project.id}`}>
              <ListTodo className="size-3.5" aria-hidden="true" />
              <span>已同步待办</span>
              <span className="font-mono font-semibold tabular-nums">
                ({todos.length})
              </span>
            </Link>
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {canEdit ? (
            <div
              onPointerDown={() => {
                if (!datesLocked && editingDayKey !== null) {
                  skipDayBlurRef.current = true;
                }
              }}
              className={cn(
                "inline-flex h-8 items-center gap-2 rounded-md border px-2.5 text-xs transition-colors",
                datesLocked
                  ? "border-brand/40 bg-brand-muted/70 text-brand"
                  : "border-border bg-surface-2 text-foreground",
              )}
            >
              {datesLocked ? (
                <Lock
                  className="size-3.5 shrink-0 text-brand"
                  aria-hidden="true"
                />
              ) : (
                <LockOpen
                  className="size-3.5 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
              )}
              <label
                htmlFor="timeline-lock-dates"
                className="cursor-pointer font-medium select-none"
              >
                锁定日期
              </label>
              <Switch
                id="timeline-lock-dates"
                size="sm"
                checked={datesLocked}
                onCheckedChange={handleToggleDatesLocked}
                aria-label="锁定日期"
              />
            </div>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!canEditDates}
            title={lockedTooltip}
            onClick={handleResetCurrentMonth}
            className="h-8 rounded-md bg-surface-2 text-xs"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" />
            本月默认
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setHolidayDialogOpen(true)}
            className="h-8 rounded-md bg-surface-2 text-xs"
          >
            <CalendarDays className="size-3.5" aria-hidden="true" />
            节假日配置 ({holidayMap.size})
          </Button>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[1600px] flex-1 space-y-3.5 p-4">
        {!canEdit ? (
          <div
            role="status"
            className="flex items-center gap-2 rounded-lg border border-border bg-surface-2 px-3.5 py-2 text-xs text-muted-foreground"
          >
            <Lock className="size-3.5 shrink-0" aria-hidden="true" />
            <span>
              当前为只读视图，仅项目负责人（{project.ownerName}
              ）可修改 Timeline 日历配置与同步事项。
            </span>
          </div>
        ) : null}

        {highlightOutOfRange && initialHighlightDate ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand/30 bg-brand-muted/60 px-3.5 py-2 text-xs text-foreground"
          >
            <span>
              目标待办日期{" "}
              <span className="font-mono font-semibold">
                {initialHighlightDate}
              </span>{" "}
              不在当前显示的周范围内。
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={handleJumpToHighlightWeek}
              >
                定位到该周
              </Button>
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                aria-label="关闭提示"
                onClick={() => setOutOfRangeDismissed(true)}
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        ) : null}

        {/* Collapsible Top Settings Panel */}
        <section
          aria-label="Timeline 参数设置"
          className="space-y-3 rounded-lg border border-border bg-surface-2 p-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-foreground">
              顶部视图设置
            </span>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              aria-expanded={settingsExpanded}
              onClick={() => setSettingsExpanded((prev) => !prev)}
              className="h-6 gap-1 px-1.5 text-xs font-medium text-brand hover:bg-brand-muted/60 hover:text-brand"
            >
              {settingsExpanded ? (
                <>
                  收起设置
                  <ChevronUp className="size-3.5" aria-hidden="true" />
                </>
              ) : (
                <>
                  展开设置
                  <ChevronDown className="size-3.5" aria-hidden="true" />
                </>
              )}
            </Button>
          </div>

          {settingsExpanded ? (
            <div className="grid grid-cols-1 gap-2.5 border-t border-border pt-3 sm:grid-cols-2 lg:grid-cols-[1.15fr_0.75fr_1.25fr_0.95fr_1.15fr_1.25fr]">
              {/* 周期长度 */}
              <div className="space-y-1">
                <label
                  htmlFor="cfg-period"
                  className="block text-xs text-muted-foreground"
                >
                  周期长度
                </label>
                <div className="flex items-center gap-1">
                  <Select
                    disabled={!canEdit}
                    value={periodSelectValue}
                    onValueChange={handlePeriodSelectChange}
                  >
                    <SelectTrigger
                      id="cfg-period"
                      type="button"
                      aria-label="周期长度"
                      className="h-8 min-w-0 flex-1 gap-1 rounded-md bg-surface-1 px-2 text-xs"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent
                      onCloseAutoFocus={(event) => {
                        if (!focusCustomWeeksOnCloseRef.current) return;
                        focusCustomWeeksOnCloseRef.current = false;
                        event.preventDefault();
                        weeksInputRef.current?.focus();
                        weeksInputRef.current?.select();
                      }}
                    >
                      {TIMELINE_PERIOD_PRESETS.map((preset) => (
                        <SelectItem
                          key={preset.weeks}
                          value={String(preset.weeks)}
                          className="text-xs"
                        >
                          {preset.label}
                        </SelectItem>
                      ))}
                      <SelectItem value="custom" className="text-xs">
                        自定义
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  {showCustomWeeksInput ? (
                    <Input
                      ref={weeksInputRef}
                      id="cfg-weeks"
                      type="number"
                      min={TIMELINE_MIN_WEEKS}
                      max={TIMELINE_MAX_WEEKS}
                      disabled={!canEdit}
                      aria-label="自定义周数"
                      value={weeksDraft ?? String(timeline.weeksCount)}
                      onChange={(event) => setWeeksDraft(event.target.value)}
                      onBlur={(event) => {
                        if (skipWeeksBlurRef.current) {
                          skipWeeksBlurRef.current = false;
                          return;
                        }
                        commitWeeksDraft(event.target.value);
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && !isImeComposing(event)) {
                          event.preventDefault();
                          skipWeeksBlurRef.current = true;
                          commitWeeksDraft(event.currentTarget.value);
                          event.currentTarget.blur();
                        } else if (event.key === "Escape") {
                          event.preventDefault();
                          skipWeeksBlurRef.current = true;
                          setWeeksDraft(null);
                          event.currentTarget.blur();
                        }
                      }}
                      className="h-8 w-14 shrink-0 rounded-md bg-surface-1 px-2 font-mono text-xs tabular-nums md:text-xs"
                    />
                  ) : null}
                </div>
              </div>

              {/* 事项行数 */}
              <div className="space-y-1">
                <label
                  htmlFor="cfg-rows"
                  className="block text-xs text-muted-foreground"
                >
                  事项行数 (1~10)
                </label>
                <Select
                  disabled={!canEdit}
                  value={String(timeline.rowsPerWeek)}
                  onValueChange={(val) => handleRowsChange(Number(val))}
                >
                  <SelectTrigger
                    id="cfg-rows"
                    type="button"
                    aria-label="事项行数"
                    className="h-8 w-full gap-1 rounded-md bg-surface-1 px-2 text-xs"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ROW_OPTIONS.map((count) => (
                      <SelectItem
                        key={count}
                        value={String(count)}
                        className="text-xs"
                      >
                        {count} 行
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Day 0 日期 */}
              <div className="space-y-1">
                <label
                  htmlFor="cfg-day0"
                  className="block text-xs text-muted-foreground"
                >
                  Day 0 日期
                </label>
                <div className="flex items-center gap-1">
                  <TimelineDatePicker
                    id="cfg-day0"
                    ariaLabel="Day 0 日期"
                    value={timeline.day0Date}
                    defaultMonthYmd={todayYmd}
                    placeholder="选择日期"
                    disabled={!canEditDates}
                    title={lockedTooltip}
                    clearable
                    onChange={handleDay0Change}
                    className="min-w-0 flex-1 bg-surface-1"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!canEditDates || !timeline.day0Date}
                    title={lockedTooltip}
                    onClick={() => handleDay0Change(null)}
                    className="h-8 shrink-0 rounded-md bg-surface-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                  >
                    清空
                  </Button>
                </div>
              </div>

              {/* 起始日期快捷 */}
              <div className="space-y-1">
                <label
                  htmlFor="cfg-start-date"
                  className="block text-xs text-muted-foreground"
                >
                  起始日期快捷
                </label>
                <TimelineDatePicker
                  id="cfg-start-date"
                  ariaLabel="起始日期快捷"
                  value={timeline.anchorDate}
                  defaultMonthYmd={todayYmd}
                  placeholder="选择起始日期"
                  disabled={!canEditDates}
                  title={lockedTooltip}
                  onChange={handleStartDateShortcut}
                  className="w-full bg-surface-1"
                />
              </div>

              {/* 日期格式 */}
              <div className="space-y-1">
                <span className="block text-xs text-muted-foreground">
                  日期格式
                </span>
                <div
                  role="group"
                  aria-label="日期格式"
                  className="grid h-8 grid-cols-2 gap-0.5 rounded-md border border-input bg-surface-1 p-0.5 dark:bg-input/30"
                >
                  <Button
                    type="button"
                    size="xs"
                    variant={
                      timeline.dateFormat === "dash" ? "default" : "ghost"
                    }
                    disabled={!canEdit}
                    aria-pressed={timeline.dateFormat === "dash"}
                    onClick={() => handleDateFormatChange("dash")}
                    className={cn(
                      "h-full rounded px-1 font-mono text-[11px]",
                      timeline.dateFormat !== "dash" && "text-muted-foreground",
                    )}
                  >
                    YYYY-MM-DD
                  </Button>
                  <Button
                    type="button"
                    size="xs"
                    variant={
                      timeline.dateFormat === "dot" ? "default" : "ghost"
                    }
                    disabled={!canEdit}
                    aria-pressed={timeline.dateFormat === "dot"}
                    onClick={() => handleDateFormatChange("dot")}
                    className={cn(
                      "h-full rounded px-1 font-mono text-[11px]",
                      timeline.dateFormat !== "dot" && "text-muted-foreground",
                    )}
                  >
                    YYYY.MM.DD
                  </Button>
                </div>
              </div>

              {/* 显示列 */}
              <div className="space-y-1">
                <span className="block text-xs text-muted-foreground">
                  显示列
                </span>
                <div className="grid h-8 grid-cols-2 gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-pressed={hideWeekends}
                    onClick={() => hideWeekendsStore.write(!hideWeekends)}
                    title={
                      hideWeekends && hiddenWeekendTodoCount > 0
                        ? `当前周期周末有 ${hiddenWeekendTodoCount} 项待办，点击显示周六和周日`
                        : hideWeekends
                          ? "点击显示周六和周日"
                          : "隐藏周六和周日"
                    }
                    className={cn(
                      "h-8 gap-1 rounded-md px-2 text-xs font-medium",
                      hideWeekends
                        ? "border-brand bg-brand-muted text-brand hover:bg-brand-muted/80 hover:text-brand"
                        : "bg-surface-1 text-foreground hover:bg-muted",
                    )}
                  >
                    {hideWeekends && hiddenWeekendTodoCount > 0 ? (
                      <span
                        aria-hidden="true"
                        className="size-1.5 shrink-0 rounded-full bg-brand"
                      />
                    ) : null}
                    隐藏周末
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-pressed={hideNotes}
                    onClick={() => hideNotesStore.write(!hideNotes)}
                    title={hideNotes ? "点击显示备注列" : "隐藏右侧备注列"}
                    className={cn(
                      "h-8 rounded-md px-2 text-xs font-medium",
                      hideNotes
                        ? "border-brand bg-brand-muted text-brand hover:bg-brand-muted/80 hover:text-brand"
                        : "bg-surface-1 text-foreground hover:bg-muted",
                    )}
                  >
                    隐藏备注
                  </Button>
                </div>
              </div>
            </div>
          ) : null}
        </section>

        {/* Excel-Style Weekly Grid */}
        <section
          aria-label="项目 Timeline 日历表"
          className="overflow-hidden rounded-lg border border-border bg-surface-2"
        >
          <div className="flex items-center justify-center border-b border-border bg-surface-2 px-4 py-2.5">
            <div className="flex min-w-0 items-center justify-center gap-2">
              <CalendarRange
                className="size-4 shrink-0 text-brand"
                aria-hidden="true"
              />
              <h2 className="truncate text-center text-sm font-semibold text-foreground">
                Timeline of [{project.code}] {project.name}
              </h2>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table
              className={cn(
                "w-full table-fixed border-separate border-spacing-0 text-left",
                tableMinWidthClass,
              )}
            >
              <thead>
                <tr className="bg-muted text-xs font-semibold text-foreground">
                  <th
                    scope="col"
                    className="w-24 border-r border-b border-border px-2 py-2 text-center"
                  >
                    Group
                  </th>
                  {visibleDayIndices.map((dayIdx) => {
                    const weekday = TIMELINE_WEEKDAYS[dayIdx];
                    const showRightBorder = !(
                      hideNotes && dayIdx === lastVisibleDayIdx
                    );
                    return (
                      <th
                        key={weekday}
                        scope="col"
                        className={cn(
                          "border-b border-border px-2 py-2 text-center",
                          showRightBorder && "border-r",
                          dayIdx >= 5 && "bg-muted-foreground/6",
                        )}
                      >
                        {weekday}
                      </th>
                    );
                  })}
                  {!hideNotes ? (
                    <th
                      scope="col"
                      className="w-32 border-b border-border px-2 py-2 text-center"
                    >
                      备注
                    </th>
                  ) : null}
                </tr>
              </thead>

              {weekDateMatrix.map((weekDates, weekIdx) => (
                <tbody key={weekIdx} data-week-idx={weekIdx}>
                  {/* 1. Date Row */}
                  <tr>
                    <th
                      scope="row"
                      className="border-r border-b border-border bg-brand-muted/65 px-2 py-1 text-center text-xs font-medium text-muted-foreground dark:bg-brand-muted/35"
                    >
                      日期 (W{weekIdx + 1})
                    </th>
                    {visibleDayIndices.map((dayIdx) => {
                      const cellDate = weekDates[dayIdx];
                      const cellKey = `${weekIdx}:${dayIdx}`;
                      const isWeekend = dayIdx >= 5;
                      const isToday = cellDate === todayYmd;
                      const showRightBorder = !(
                        hideNotes && dayIdx === lastVisibleDayIdx
                      );
                      const adjWorkday = cellDate
                        ? (ADJUSTED_WORKDAY_MAP.get(cellDate) ?? null)
                        : null;
                      const displayDate = formatTimelineDate(
                        cellDate,
                        timeline.dateFormat,
                      );
                      const isPopoverOpen = datePopoverKey === cellKey;

                      const dateButtonContent = displayDate ? (
                        <>
                          <span className="tabular-nums">{displayDate}</span>
                          {isToday ? (
                            <span className="rounded bg-status-active px-1 font-sans text-[10px] leading-tight font-medium text-status-active-fg">
                              今
                            </span>
                          ) : null}
                          {adjWorkday ? (
                            <span
                              title={adjWorkday.cn}
                              className="rounded border border-border bg-surface-2 px-1 font-sans text-[10px] leading-tight font-normal text-muted-foreground"
                            >
                              班
                            </span>
                          ) : null}
                        </>
                      ) : canEditDates ? (
                        <span className="font-sans text-[11px] font-normal text-muted-foreground/70">
                          + 日期
                        </span>
                      ) : (
                        <span className="font-sans text-[11px] font-normal text-muted-foreground/50">
                          —
                        </span>
                      );

                      return (
                        <td
                          key={cellKey}
                          data-timeline-date={cellDate ?? undefined}
                          className={cn(
                            "border-b border-border bg-brand-muted/65 p-0 align-middle dark:bg-brand-muted/35",
                            showRightBorder && "border-r",
                            isWeekend &&
                              "bg-brand-muted/45 dark:bg-brand-muted/25",
                            isToday && "ring-1 ring-status-active ring-inset",
                          )}
                        >
                          {canEditDates ? (
                            <Popover
                              open={isPopoverOpen}
                              onOpenChange={(open) => {
                                if (open) {
                                  handleOpenDatePopover(
                                    weekIdx,
                                    dayIdx,
                                    cellDate,
                                  );
                                } else if (datePopoverKey === cellKey) {
                                  setDatePopoverKey(null);
                                }
                              }}
                            >
                              <PopoverTrigger asChild>
                                <button
                                  type="button"
                                  data-testid={`timeline-date-cell-${weekIdx}-${dayIdx}`}
                                  title="点击选择日期，支持向后顺延或双向铺满"
                                  className="flex h-8 w-full items-center justify-center gap-1 px-1.5 font-mono text-xs font-semibold text-foreground transition-colors hover:bg-accent/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-inset"
                                >
                                  {dateButtonContent}
                                </button>
                              </PopoverTrigger>
                              {isPopoverOpen ? (
                                <PopoverContent
                                  align="center"
                                  className="w-auto gap-0 p-0"
                                >
                                  <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
                                    <div className="min-w-0">
                                      <p className="text-xs font-semibold text-foreground">
                                        第 {weekIdx + 1} 周 ·{" "}
                                        {TIMELINE_WEEKDAYS[dayIdx]}
                                      </p>
                                      {isValidYmd(datePopoverValue) ? (
                                        <p className="font-mono text-[11px] tabular-nums text-muted-foreground">
                                          已选：{datePopoverValue}
                                        </p>
                                      ) : null}
                                    </div>
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="icon-xs"
                                      aria-label="关闭"
                                      onClick={() => setDatePopoverKey(null)}
                                      className="text-muted-foreground hover:text-foreground"
                                    >
                                      <X
                                        className="size-3.5"
                                        aria-hidden="true"
                                      />
                                    </Button>
                                  </div>
                                  <Calendar
                                    mode="single"
                                    selected={popoverSelectedDay}
                                    defaultMonth={
                                      popoverSelectedDay ?? todayCalendarDate
                                    }
                                    onSelect={(day) => {
                                      if (day) {
                                        setDatePopoverValue(
                                          calendarDateToYmd(day),
                                        );
                                      }
                                    }}
                                  />
                                  <div className="grid grid-cols-2 gap-1.5 border-t border-border p-2">
                                    <Button
                                      type="button"
                                      size="xs"
                                      variant="default"
                                      onClick={() =>
                                        handleApplyDatePopover(
                                          weekIdx,
                                          "forward",
                                        )
                                      }
                                      className="h-7 rounded-md text-[11px]"
                                    >
                                      从此格向后顺延
                                    </Button>
                                    <Button
                                      type="button"
                                      size="xs"
                                      variant="outline"
                                      onClick={() =>
                                        handleApplyDatePopover(
                                          weekIdx,
                                          "both",
                                        )
                                      }
                                      className="h-7 rounded-md text-[11px]"
                                    >
                                      前后双向铺满
                                    </Button>
                                  </div>
                                </PopoverContent>
                              ) : null}
                            </Popover>
                          ) : (
                            <div
                              data-testid={`timeline-date-cell-${weekIdx}-${dayIdx}`}
                              title={lockedTooltip}
                              className="flex h-8 w-full cursor-default items-center justify-center gap-1 px-1.5 font-mono text-xs font-semibold text-foreground"
                            >
                              {dateButtonContent}
                            </div>
                          )}
                        </td>
                      );
                    })}
                    {!hideNotes ? (
                      <td
                        rowSpan={2}
                        className="border-b border-border bg-brand-muted/35 px-2 py-1 text-center text-xs text-muted-foreground dark:bg-brand-muted/20"
                      >
                        第 {weekIdx + 1} 周
                      </td>
                    ) : null}
                  </tr>

                  {/* 2. Day X + Holiday Row */}
                  <tr>
                    <th
                      scope="row"
                      className="border-r border-b border-border bg-brand-muted/35 px-2 py-1 text-center text-xs font-medium text-muted-foreground dark:bg-brand-muted/20"
                    >
                      Day
                    </th>
                    {visibleDayIndices.map((dayIdx) => {
                      const cellDate = weekDates[dayIdx];
                      const cellKey = `${weekIdx}:${dayIdx}`;
                      const isWeekend = dayIdx >= 5;
                      const showRightBorder = !(
                        hideNotes && dayIdx === lastVisibleDayIdx
                      );
                      const dayInfo = computeDayOffset(
                        timeline.day0Date,
                        cellDate,
                        timeline.minNegativeDay,
                      );
                      const holiday = cellDate
                        ? (holidayMap.get(cellDate) ?? null)
                        : null;
                      const isDay0 = dayInfo?.offset === 0;
                      const isEditingDay =
                        canEditDates && editingDayKey === cellKey && cellDate;

                      return (
                        <td
                          key={cellKey}
                          data-testid={`timeline-day-cell-${weekIdx}-${dayIdx}`}
                          className={cn(
                            "border-b border-border p-0 align-middle",
                            showRightBorder && "border-r",
                            holiday
                              ? "bg-warning-bg"
                              : isWeekend
                                ? "bg-muted/50"
                                : "bg-brand-muted/35 dark:bg-brand-muted/20",
                          )}
                        >
                          {isEditingDay ? (
                            <div className="p-1">
                              <Input
                                type="text"
                                autoFocus
                                aria-label={`设置 ${cellDate} Day 编号`}
                                placeholder="0 / day0 / -5"
                                value={editingDayValue}
                                onChange={(event) =>
                                  setEditingDayValue(event.target.value)
                                }
                                onFocus={(event) => event.currentTarget.select()}
                                onBlur={() => {
                                  if (skipDayBlurRef.current) {
                                    skipDayBlurRef.current = false;
                                    return;
                                  }
                                  commitEditDayCell(cellDate);
                                }}
                                onKeyDown={(event) => {
                                  if (
                                    event.key === "Enter" &&
                                    !isImeComposing(event)
                                  ) {
                                    event.preventDefault();
                                    commitEditDayCell(cellDate);
                                  } else if (event.key === "Escape") {
                                    event.preventDefault();
                                    cancelEditDayCell();
                                  }
                                }}
                                className="h-7 rounded border-brand bg-surface-2 px-1 text-center font-mono text-xs md:text-xs"
                              />
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={!canEditDates || !cellDate}
                              onClick={() => {
                                if (cellDate) {
                                  startEditDayCell(
                                    weekIdx,
                                    dayIdx,
                                    dayInfo?.offset ?? null,
                                  );
                                }
                              }}
                              title={
                                !cellDate
                                  ? "请先填写上方日期"
                                  : lockedTooltip ??
                                    (canEdit
                                      ? "点击可直接输入 0 / day0 / -5 双向重算全部 Day"
                                      : undefined)
                              }
                              className={cn(
                                "flex min-h-[34px] w-full flex-col items-center justify-center px-1.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-inset",
                                canEditDates && cellDate
                                  ? "cursor-pointer hover:bg-accent/60"
                                  : "cursor-default",
                              )}
                            >
                              {dayInfo ? (
                                <span
                                  className={cn(
                                    "font-mono tabular-nums",
                                    isDay0
                                      ? "rounded bg-brand px-1.5 py-0.5 leading-tight text-brand-fg"
                                      : "text-brand",
                                  )}
                                >
                                  {dayInfo.text}
                                </span>
                              ) : cellDate && canEditDates ? (
                                <span className="text-[11px] font-normal text-muted-foreground/70">
                                  设 Day
                                </span>
                              ) : (
                                <span className="text-[11px] font-normal text-muted-foreground/50">
                                  —
                                </span>
                              )}
                              {holiday ? (
                                <span className="mt-0.5 block text-center text-[11px] leading-tight font-medium text-amber-700 dark:text-warning">
                                  {holiday.en}
                                </span>
                              ) : null}
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>

                  {/* 3. Event Rows */}
                  {Array.from(
                    { length: timeline.rowsPerWeek },
                    (_, rowIdx) => {
                      const rowKey = `${weekIdx}-${rowIdx}`;
                      const meta = timeline.rowMeta[rowKey] ?? {
                        group: "",
                        note: "",
                      };
                      const groupDraftKey = `${rowKey}:group`;
                      const noteDraftKey = `${rowKey}:note`;
                      const groupValue =
                        groupDraftKey in rowMetaDrafts
                          ? rowMetaDrafts[groupDraftKey]
                          : meta.group;
                      const noteValue =
                        noteDraftKey in rowMetaDrafts
                          ? rowMetaDrafts[noteDraftKey]
                          : meta.note;

                      return (
                        <tr key={rowKey} data-row-idx={rowIdx}>
                          <td className="border-r border-b border-border bg-surface-2 p-0 align-middle">
                            <input
                              type="text"
                              maxLength={40}
                              disabled={!canEdit}
                              placeholder={canEdit ? "组别" : ""}
                              aria-label={`第 ${weekIdx + 1} 周第 ${rowIdx + 1} 行 Group`}
                              value={groupValue}
                              onChange={(event) => {
                                const val = event.target.value;
                                setRowMetaDrafts((current) => ({
                                  ...current,
                                  [groupDraftKey]: val,
                                }));
                              }}
                              onBlur={(event) => {
                                if (
                                  skipRowMetaBlurRef.current === groupDraftKey
                                ) {
                                  skipRowMetaBlurRef.current = null;
                                  return;
                                }
                                commitRowMeta(
                                  rowKey,
                                  "group",
                                  event.target.value,
                                );
                              }}
                              onKeyDown={(event) => {
                                if (
                                  event.key === "Enter" &&
                                  !isImeComposing(event)
                                ) {
                                  event.preventDefault();
                                  event.currentTarget.blur();
                                } else if (event.key === "Escape") {
                                  event.preventDefault();
                                  skipRowMetaBlurRef.current = groupDraftKey;
                                  setRowMetaDrafts((current) => {
                                    const next = { ...current };
                                    delete next[groupDraftKey];
                                    return next;
                                  });
                                  event.currentTarget.blur();
                                }
                              }}
                              className="h-9 w-full bg-transparent px-2 text-center text-xs font-medium text-foreground placeholder:text-muted-foreground/55 focus:bg-surface-1 focus:outline-none disabled:cursor-default"
                            />
                          </td>

                          {visibleDayIndices.map((dayIdx) => {
                            const cellDate = weekDates[dayIdx];
                            const isWeekend = dayIdx >= 5;
                            const showRightBorder = !(
                              hideNotes && dayIdx === lastVisibleDayIdx
                            );
                            const holiday = cellDate
                              ? (holidayMap.get(cellDate) ?? null)
                              : null;

                            if (!cellDate) {
                              return (
                                <td
                                  key={`${rowKey}-${dayIdx}`}
                                  className={cn(
                                    "border-b border-border bg-surface-2 px-2 py-1.5",
                                    showRightBorder && "border-r",
                                    isWeekend && "bg-muted/25",
                                  )}
                                />
                              );
                            }

                            const dayTodos = todosByDate.get(cellDate) ?? [];
                            const matchedTodos = dayTodos.filter(
                              (todo) => todo.timelineRow === rowIdx,
                            );
                            const overflowTodos =
                              rowIdx === timeline.rowsPerWeek - 1
                                ? dayTodos.filter(
                                    (todo) =>
                                      todo.timelineRow === null ||
                                      todo.timelineRow >= timeline.rowsPerWeek,
                                  )
                                : [];

                            const slotKey = `${cellDate}:${rowIdx}`;
                            const isAdding = addingCellKey === slotKey;

                            const cellFlashed =
                              flashTarget !== null &&
                              (matchedTodos.some((todo) =>
                                flashTarget.todoId
                                  ? todo.id === flashTarget.todoId
                                  : flashTarget.date === cellDate,
                              ) ||
                                (overflowTodos.length > 0 &&
                                  flashTarget.todoId !== null &&
                                  overflowTodos.some(
                                    (todo) => todo.id === flashTarget.todoId,
                                  )));

                            return (
                              <td
                                key={`${rowKey}-${dayIdx}`}
                                data-testid={`timeline-event-cell-${cellDate}-${rowIdx}`}
                                className={cn(
                                  "group/cell border-b border-border bg-surface-2 px-1.5 py-1 align-top",
                                  showRightBorder && "border-r",
                                  isWeekend && "bg-muted/25",
                                  cellFlashed && "sd-todo-flash",
                                )}
                              >
                                {matchedTodos.length > 0 ? (
                                  <div className="space-y-1">
                                    {matchedTodos.map((todo) => {
                                      const done = todo.status === "COMPLETED";
                                      const isEditingThis =
                                        editingTodoId === todo.id;
                                      const isPendingCreate = isOptimisticId(
                                        todo.id,
                                      );

                                      return (
                                        <div
                                          key={todo.id}
                                          data-timeline-todo-id={todo.id}
                                          className={cn(
                                            "group/item flex items-center gap-1.5 rounded px-1 py-0.5 transition-colors hover:bg-accent/70",
                                            isPendingCreate && "opacity-70",
                                          )}
                                        >
                                          <TodoCircleButton
                                            status={todo.status}
                                            title={todo.title}
                                            disabled={
                                              !canEdit || isPendingCreate
                                            }
                                            onClick={() =>
                                              void handleToggleTodo(todo)
                                            }
                                          />
                                          {isEditingThis ? (
                                            <Input
                                              type="text"
                                              autoFocus
                                              maxLength={TODO_TITLE_MAX_LENGTH}
                                              aria-label={`编辑事项：${todo.title}`}
                                              value={editingTodoValue}
                                              onChange={(event) =>
                                                setEditingTodoValue(
                                                  event.target.value,
                                                )
                                              }
                                              onFocus={(event) =>
                                                event.currentTarget.select()
                                              }
                                              onBlur={() => {
                                                if (skipEditBlurRef.current) {
                                                  skipEditBlurRef.current = false;
                                                  return;
                                                }
                                                void commitInlineEditTodo(todo);
                                              }}
                                              onKeyDown={(event) => {
                                                if (
                                                  event.key === "Enter" &&
                                                  !isImeComposing(event)
                                                ) {
                                                  event.preventDefault();
                                                  void commitInlineEditTodo(
                                                    todo,
                                                  );
                                                } else if (
                                                  event.key === "Escape"
                                                ) {
                                                  event.preventDefault();
                                                  cancelInlineEditTodo();
                                                }
                                              }}
                                              className="h-6 min-w-0 flex-1 rounded border-brand bg-surface-1 px-1.5 text-xs md:text-xs"
                                            />
                                          ) : canEdit ? (
                                            <button
                                              type="button"
                                              disabled={isPendingCreate}
                                              onClick={() =>
                                                startInlineEditTodo(todo)
                                              }
                                              title="点击行内编辑（同步至待办清单）"
                                              className={cn(
                                                "min-w-0 flex-1 text-left text-xs leading-snug break-words focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand",
                                                done
                                                  ? "text-muted-foreground line-through"
                                                  : "text-foreground",
                                              )}
                                            >
                                              <TodoTitle
                                                title={todo.title}
                                                titleRuns={todo.titleRuns}
                                                done={done}
                                              />
                                            </button>
                                          ) : (
                                            <span
                                              className={cn(
                                                "min-w-0 flex-1 text-left text-xs leading-snug break-words",
                                                done
                                                  ? "text-muted-foreground line-through"
                                                  : "text-foreground",
                                              )}
                                            >
                                              <TodoTitle
                                                title={todo.title}
                                                titleRuns={todo.titleRuns}
                                                done={done}
                                              />
                                            </span>
                                          )}
                                          {canEdit && !isEditingThis ? (
                                            <button
                                              type="button"
                                              disabled={isPendingCreate}
                                              aria-label={`删除事项：${todo.title}`}
                                              onClick={() =>
                                                void handleDeleteTodo(todo)
                                              }
                                              className="inline-flex size-4 shrink-0 items-center justify-center rounded text-xs leading-none text-muted-foreground opacity-0 transition-opacity group-hover/item:opacity-100 hover:text-destructive focus-visible:opacity-100 focus-visible:outline-none disabled:pointer-events-none"
                                            >
                                              ×
                                            </button>
                                          ) : null}
                                        </div>
                                      );
                                    })}
                                  </div>
                                ) : null}

                                {isAdding ? (
                                  <Input
                                    type="text"
                                    autoFocus
                                    maxLength={TODO_TITLE_MAX_LENGTH}
                                    placeholder="输入事项后回车…"
                                    aria-label={`在 ${cellDate} 第 ${rowIdx + 1} 行添加事项`}
                                    value={addingCellValue}
                                    onChange={(event) =>
                                      setAddingCellValue(event.target.value)
                                    }
                                    onBlur={() => {
                                      if (skipAddBlurRef.current) {
                                        skipAddBlurRef.current = false;
                                        return;
                                      }
                                      void commitAddCellTodo(cellDate, rowIdx);
                                    }}
                                    onKeyDown={(event) => {
                                      if (
                                        event.key === "Enter" &&
                                        !isImeComposing(event)
                                      ) {
                                        event.preventDefault();
                                        void commitAddCellTodo(
                                          cellDate,
                                          rowIdx,
                                        );
                                      } else if (event.key === "Escape") {
                                        event.preventDefault();
                                        cancelAddCellTodo();
                                      }
                                    }}
                                    className={cn(
                                      "h-7 rounded border-brand bg-surface-1 px-2 text-xs md:text-xs",
                                      matchedTodos.length > 0 && "mt-1",
                                    )}
                                  />
                                ) : canEdit ? (
                                  matchedTodos.length === 0 ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        startAddCellTodo(cellDate, rowIdx)
                                      }
                                      title={
                                        holiday
                                          ? `${holiday.en} · 仍可填写并同步待办`
                                          : "点击输入事项（Enter 直接同步至待办清单）"
                                      }
                                      className="flex min-h-[28px] w-full items-center rounded px-1.5 py-1 text-left text-xs text-muted-foreground/60 opacity-60 transition-all hover:bg-accent/70 hover:text-muted-foreground hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand"
                                    >
                                      + 添加事项
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        startAddCellTodo(cellDate, rowIdx)
                                      }
                                      title={
                                        holiday
                                          ? `${holiday.en} · 在此格继续添加事项`
                                          : "在此格继续添加事项（Enter 直接同步至待办清单）"
                                      }
                                      className="mt-0.5 flex h-5 w-full items-center rounded px-1.5 text-left text-[11px] text-muted-foreground/75 opacity-0 transition-opacity group-hover/cell:opacity-100 hover:bg-accent/70 hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brand"
                                    >
                                      + 添加
                                    </button>
                                  )
                                ) : matchedTodos.length === 0 ? (
                                  <div className="min-h-[28px]" />
                                ) : null}

                                {overflowTodos.length > 0 ? (
                                  canEdit &&
                                  timeline.rowsPerWeek < TIMELINE_MAX_ROWS ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleRowsChange(
                                          timeline.rowsPerWeek + 1,
                                        )
                                      }
                                      className="mt-1 w-full rounded bg-muted px-1.5 py-0.5 text-left text-[11px] font-medium text-brand hover:underline"
                                    >
                                      +{overflowTodos.length} 条待办（加行查看）
                                    </button>
                                  ) : (
                                    <Link
                                      href={`/todos?projectId=${project.id}`}
                                      className="mt-1 block w-full rounded bg-muted px-1.5 py-0.5 text-left text-[11px] font-medium text-brand hover:underline"
                                    >
                                      +{overflowTodos.length} 条待办（前往查看）
                                    </Link>
                                  )
                                ) : null}
                              </td>
                            );
                          })}

                          {!hideNotes ? (
                            <td className="border-b border-border bg-surface-2 p-0 align-middle">
                              <input
                                type="text"
                                maxLength={120}
                                disabled={!canEdit}
                                placeholder={canEdit ? "备注" : ""}
                                aria-label={`第 ${weekIdx + 1} 周第 ${rowIdx + 1} 行备注`}
                                value={noteValue}
                                onChange={(event) => {
                                  const val = event.target.value;
                                  setRowMetaDrafts((current) => ({
                                    ...current,
                                    [noteDraftKey]: val,
                                  }));
                                }}
                                onBlur={(event) => {
                                  if (
                                    skipRowMetaBlurRef.current === noteDraftKey
                                  ) {
                                    skipRowMetaBlurRef.current = null;
                                    return;
                                  }
                                  commitRowMeta(
                                    rowKey,
                                    "note",
                                    event.target.value,
                                  );
                                }}
                                onKeyDown={(event) => {
                                  if (
                                    event.key === "Enter" &&
                                    !isImeComposing(event)
                                  ) {
                                    event.preventDefault();
                                    event.currentTarget.blur();
                                  } else if (event.key === "Escape") {
                                    event.preventDefault();
                                    skipRowMetaBlurRef.current = noteDraftKey;
                                    setRowMetaDrafts((current) => {
                                      const next = { ...current };
                                      delete next[noteDraftKey];
                                      return next;
                                    });
                                    event.currentTarget.blur();
                                  }
                                }}
                                className="h-9 w-full bg-transparent px-2 text-xs text-muted-foreground placeholder:text-muted-foreground/55 focus:bg-surface-1 focus:text-foreground focus:outline-none disabled:cursor-default"
                              />
                            </td>
                          ) : null}
                        </tr>
                      );
                    },
                  )}
                </tbody>
              ))}
            </table>
          </div>
        </section>
      </div>

      <HolidayConfigDialog
        open={holidayDialogOpen}
        onOpenChange={setHolidayDialogOpen}
        customHolidays={timeline.customHolidays}
        canEdit={canEdit}
        pending={holidaySaving}
        onAddHoliday={handleAddCustomHoliday}
        onRemoveHoliday={handleRemoveCustomHoliday}
      />
    </div>
  );
}
