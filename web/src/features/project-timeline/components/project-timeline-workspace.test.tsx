import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { redirectToLogin } from "@/features/auth/client/redirect-to-login";
import { updateProjectTimelineAction } from "@/features/project-timeline/server/timeline-actions";
import type {
  ProjectTimelinePageData,
  ProjectTimelineView,
} from "@/features/project-timeline/timeline-domain";
import {
  createTodoAction,
  deleteTodoAction,
  toggleTodoStatusAction,
  updateTodoAction,
} from "@/features/todos/server/todo-actions";
import type { TodoView } from "@/features/todos/todo-domain";
import { ProjectTimelineWorkspace } from "./project-timeline-workspace";

const routerMock = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock("@/features/auth/client/redirect-to-login", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("@/features/auth/client/redirect-to-login")
    >();
  return { ...actual, redirectToLogin: vi.fn() };
});

vi.mock("@/features/project-timeline/server/timeline-actions", () => ({
  updateProjectTimelineAction: vi.fn(),
}));

vi.mock("@/features/todos/server/todo-actions", () => ({
  createTodoAction: vi.fn(),
  updateTodoAction: vi.fn(),
  toggleTodoStatusAction: vi.fn(),
  deleteTodoAction: vi.fn(),
}));

function makeTimeline(
  overrides: Partial<ProjectTimelineView> = {},
): ProjectTimelineView {
  return {
    projectId: "proj-1",
    anchorWeekIdx: 0,
    anchorDayIdx: 0,
    anchorDate: "2026-11-30",
    fillMode: "forward",
    weeksCount: 6,
    rowsPerWeek: 2,
    day0Date: "2026-12-14",
    minNegativeDay: null,
    dateFormat: "dash",
    rowMeta: {},
    customHolidays: [],
    ...overrides,
  };
}

function makeTodo(overrides: Partial<TodoView> = {}): TodoView {
  return {
    id: "todo-1",
    title: "首次尾静脉给药",
    titleRuns: null,
    notes: null,
    status: "IN_PROGRESS",
    priority: "HIGH",
    dueDate: "2026-12-14",
    rolledFrom: null,
    completedAt: null,
    sortOrder: null,
    createdAt: "2026-12-01T00:00:00.000Z",
    projectId: "proj-1",
    projectCode: "SD-2027-018",
    projectName: "双抗药效研究",
    projectDay0Date: "2026-12-14",
    timelineRow: 0,
    ...overrides,
  };
}

function makePageData(
  overrides: Partial<ProjectTimelinePageData> = {},
): ProjectTimelinePageData {
  return {
    todayYmd: "2026-12-08",
    project: {
      id: "proj-1",
      code: "SD-2027-018",
      name: "双抗药效研究",
      customer: "华创生物",
      ownerId: "user-1",
      ownerName: "王明",
    },
    canEdit: true,
    timeline: makeTimeline(),
    todos: [makeTodo()],
    projectOptions: [
      {
        id: "proj-1",
        code: "SD-2027-018",
        name: "双抗药效研究",
        day0Date: "2026-12-14",
      },
      {
        id: "proj-2",
        code: "SD-2027-024",
        name: "ADC 预实验",
        day0Date: null,
      },
    ],
    ...overrides,
  };
}

describe("ProjectTimelineWorkspace", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it("renders the default 6x2 calendar grid with centered title, no Day 0 header badge, no +/- row buttons, no min-negative field, and no native select/date inputs", () => {
    const richTodo = makeTodo({
      title: "重点给药",
      titleRuns: [{ text: "重点", bold: true, color: "red" }, { text: "给药" }],
    });
    const { container } = render(
      <ProjectTimelineWorkspace
        initialData={makePageData({ todos: [richTodo] })}
      />,
    );

    const tableHeading = screen.getByRole("heading", {
      level: 2,
      name: "Timeline of [SD-2027-018] 双抗药效研究",
    });
    expect(tableHeading).toBeVisible();
    expect(tableHeading).toHaveClass("text-center");
    expect(tableHeading.parentElement?.parentElement).toHaveClass(
      "justify-center",
    );

    expect(screen.queryByText(/Day 0:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/周\s*×\s*\d+\s*行/)).not.toBeInTheDocument();
    expect(screen.queryByText(/交互提示/)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/修改周期与事项行数即时保存并刷新/),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "减少行数" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "增加行数" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/倒推起点/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("spinbutton", { name: "自定义周数" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /导出 CSV/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /打印/ }),
    ).not.toBeInTheDocument();

    // Toggle buttons live inside settings panel, not in the table card header
    const settingsPanel = screen.getByRole("region", {
      name: "Timeline 参数设置",
    });
    expect(
      within(settingsPanel).getByRole("button", { name: "隐藏周末" }),
    ).toBeVisible();
    expect(
      within(settingsPanel).getByRole("button", { name: "隐藏备注" }),
    ).toBeVisible();
    const gridSection = screen.getByRole("region", {
      name: "项目 Timeline 日历表",
    });
    expect(
      within(gridSection).queryByRole("button", {
        name: "隐藏周末",
      }),
    ).not.toBeInTheDocument();
    expect(
      within(gridSection).queryByRole("button", {
        name: "隐藏备注",
      }),
    ).not.toBeInTheDocument();

    // Unified house controls: no native <select> or <input type="date">
    expect(container.querySelectorAll("select")).toHaveLength(0);
    expect(container.querySelectorAll('input[type="date"]')).toHaveLength(0);

    expect(container.querySelectorAll("tbody[data-week-idx]")).toHaveLength(6);
    expect(
      container.querySelectorAll('tbody[data-week-idx="0"] tr[data-row-idx]'),
    ).toHaveLength(2);

    const todayCell = screen.getByTestId("timeline-date-cell-1-1");
    expect(within(todayCell).getByText("2026-12-08")).toBeVisible();
    expect(within(todayCell).getByText("今")).toBeVisible();

    const syncedLink = screen.getByRole("link", { name: /已同步待办/ });
    expect(syncedLink).toHaveAttribute("href", "/todos?projectId=proj-1");
    expect(syncedLink).toHaveTextContent("(1)");

    const boldRun = screen.getByText("重点");
    expect(boldRun).toHaveClass("font-bold");
    expect(boldRun).toHaveAttribute("data-todo-color", "red");
  });

  it("toggles hide weekends and hide notes columns with localStorage persistence while preserving Monday math", async () => {
    const user = userEvent.setup();
    const weekendTodo = makeTodo({
      id: "todo-weekend",
      title: "周六巡检",
      dueDate: "2026-12-12",
      timelineRow: 0,
    });
    const { container } = render(
      <ProjectTimelineWorkspace
        initialData={makePageData({ todos: [makeTodo(), weekendTodo] })}
      />,
    );

    const table = container.querySelector("table")!;
    expect(table).toHaveClass("min-w-[980px]");
    expect(screen.getByRole("columnheader", { name: "Saturday" })).toBeVisible();
    expect(screen.getByRole("columnheader", { name: "Sunday" })).toBeVisible();
    expect(screen.getByRole("columnheader", { name: "备注" })).toBeVisible();
    expect(screen.getByText("第 1 周")).toBeVisible();

    const settingsPanel = screen.getByRole("region", {
      name: "Timeline 参数设置",
    });
    const hideWeekendsBtn = within(settingsPanel).getByRole("button", {
      name: "隐藏周末",
    });
    const hideNotesBtn = within(settingsPanel).getByRole("button", {
      name: "隐藏备注",
    });
    expect(hideWeekendsBtn).toHaveAttribute("aria-pressed", "false");
    expect(hideNotesBtn).toHaveAttribute("aria-pressed", "false");

    await user.click(hideWeekendsBtn);
    expect(hideWeekendsBtn).toHaveAttribute("aria-pressed", "true");
    expect(hideWeekendsBtn).toHaveAttribute(
      "title",
      expect.stringContaining("周末有 1 项待办"),
    );
    expect(
      window.localStorage.getItem(
        "sd-panorama.project-timeline.hide-weekends",
      ),
    ).toBe("1");
    expect(
      screen.queryByRole("columnheader", { name: "Saturday" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("columnheader", { name: "Sunday" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("timeline-date-cell-0-5"),
    ).not.toBeInTheDocument();
    expect(table).toHaveClass("min-w-[760px]");

    // Monday of week 2 stays 2026-12-14 (Day 0) even with weekends hidden
    expect(
      within(screen.getByTestId("timeline-date-cell-2-0")).getByText(
        "2026-12-14",
      ),
    ).toBeVisible();
    expect(
      within(screen.getByTestId("timeline-day-cell-2-0")).getByText("Day 0"),
    ).toBeVisible();

    await user.click(hideNotesBtn);
    expect(hideNotesBtn).toHaveAttribute("aria-pressed", "true");
    expect(
      window.localStorage.getItem("sd-panorama.project-timeline.hide-notes"),
    ).toBe("1");
    expect(
      screen.queryByRole("columnheader", { name: "备注" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("第 1 周")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("textbox", { name: "第 1 周第 1 行备注" }),
    ).not.toBeInTheDocument();
    expect(table).toHaveClass("min-w-[640px]");

    // Re-show weekends while keeping notes hidden -> min-w-[860px]
    await user.click(hideWeekendsBtn);
    expect(screen.getByRole("columnheader", { name: "Saturday" })).toBeVisible();
    expect(table).toHaveClass("min-w-[860px]");
  });

  it("shows custom weeks input only when 自定义 is selected and updates rows/weeks/Day 0/project via unified controls", async () => {
    const user = userEvent.setup();
    vi.mocked(updateProjectTimelineAction)
      .mockResolvedValueOnce({
        ok: true,
        data: makeTimeline({ rowsPerWeek: 3 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        data: makeTimeline({ rowsPerWeek: 3, weeksCount: 10 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        data: makeTimeline({ rowsPerWeek: 3, weeksCount: 14 }),
      })
      .mockResolvedValueOnce({
        ok: true,
        data: makeTimeline({
          rowsPerWeek: 3,
          weeksCount: 14,
          day0Date: "2026-12-16",
        }),
      });

    const { container } = render(
      <ProjectTimelineWorkspace initialData={makePageData()} />,
    );

    // Preset (6) is active -> custom input hidden
    expect(
      screen.queryByRole("spinbutton", { name: "自定义周数" }),
    ).not.toBeInTheDocument();

    // Update rows via Select (no +/- stepper buttons)
    await user.click(screen.getByRole("combobox", { name: "事项行数" }));
    await user.click(screen.getByRole("option", { name: "3 行" }));
    await waitFor(() =>
      expect(updateProjectTimelineAction).toHaveBeenNthCalledWith(1, {
        projectId: "proj-1",
        rowsPerWeek: 3,
      }),
    );
    expect(
      container.querySelectorAll('tbody[data-week-idx="0"] tr[data-row-idx]'),
    ).toHaveLength(3);

    // Select 自定义 -> input immediately shown & focused even while weeksCount is 6
    await user.click(screen.getByRole("combobox", { name: "周期长度" }));
    await user.click(screen.getByRole("option", { name: "自定义" }));
    const customWeeksInput = screen.getByRole("spinbutton", {
      name: "自定义周数",
    });
    expect(customWeeksInput).toBeVisible();
    await waitFor(() => expect(customWeeksInput).toHaveFocus());

    await user.clear(customWeeksInput);
    await user.type(customWeeksInput, "10{Enter}");
    await waitFor(() =>
      expect(updateProjectTimelineAction).toHaveBeenNthCalledWith(2, {
        projectId: "proj-1",
        weeksCount: 10,
      }),
    );
    expect(container.querySelectorAll("tbody[data-week-idx]")).toHaveLength(10);
    expect(
      screen.getByRole("spinbutton", { name: "自定义周数" }),
    ).toBeVisible();

    // Switching back to a preset hides the custom input and saves the preset
    await user.click(screen.getByRole("combobox", { name: "周期长度" }));
    await user.click(screen.getByRole("option", { name: "3个月 (14周)" }));
    await waitFor(() =>
      expect(updateProjectTimelineAction).toHaveBeenNthCalledWith(3, {
        projectId: "proj-1",
        weeksCount: 14,
      }),
    );
    expect(
      screen.queryByRole("spinbutton", { name: "自定义周数" }),
    ).not.toBeInTheDocument();
    expect(container.querySelectorAll("tbody[data-week-idx]")).toHaveLength(14);

    await user.click(screen.getByRole("button", { name: "Day 0 日期" }));
    await user.click(screen.getByRole("button", { name: /2026年12月16日/ }));
    await waitFor(() =>
      expect(updateProjectTimelineAction).toHaveBeenNthCalledWith(4, {
        projectId: "proj-1",
        day0Date: "2026-12-16",
      }),
    );

    await user.click(screen.getByRole("combobox", { name: "切换项目" }));
    await user.click(
      screen.getByRole("option", { name: "SD-2027-024 · ADC 预实验" }),
    );
    expect(routerMock.push).toHaveBeenCalledWith("/projects/proj-2/timeline");
  });

  it("initializes custom weeks input visible when loaded with a non-preset weeksCount", () => {
    render(
      <ProjectTimelineWorkspace
        initialData={makePageData({ timeline: makeTimeline({ weeksCount: 9 }) })}
      />,
    );

    expect(screen.getByRole("spinbutton", { name: "自定义周数" })).toHaveValue(
      9,
    );
  });

  it("reverse-calculates day0Date on inline day0 and day-5 input without shifting todos", async () => {
    const user = userEvent.setup();
    vi.mocked(updateProjectTimelineAction)
      .mockResolvedValueOnce({
        ok: true,
        data: makeTimeline({
          anchorDate: "2026-12-28",
          day0Date: "2027-01-11",
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        data: makeTimeline({
          anchorDate: "2026-12-28",
          day0Date: "2027-01-16",
        }),
      });

    render(
      <ProjectTimelineWorkspace
        initialData={makePageData({
          timeline: makeTimeline({
            anchorDate: "2026-12-28",
            day0Date: null,
          }),
          todos: [makeTodo({ dueDate: "2027-01-11", projectDay0Date: null })],
        })}
      />,
    );

    // Week 2 Monday (2027-01-11) -> type "day0"
    const dayCell = screen.getByTestId("timeline-day-cell-2-0");
    await user.click(within(dayCell).getByRole("button"));
    const input = screen.getByRole("textbox", {
      name: "设置 2027-01-11 Day 编号",
    });
    await user.clear(input);
    await user.type(input, "day0{Enter}");

    await waitFor(() =>
      expect(updateProjectTimelineAction).toHaveBeenNthCalledWith(1, {
        projectId: "proj-1",
        day0Date: "2027-01-11",
      }),
    );
    expect(within(dayCell).getByText("Day 0")).toBeVisible();
    // Day before should be Day -1
    expect(
      within(screen.getByTestId("timeline-day-cell-1-6")).getByText("Day -1"),
    ).toBeVisible();

    // Now set 2027-01-11 to "day-5" -> day0Date becomes 2027-01-16
    await user.click(within(dayCell).getByRole("button"));
    const input2 = screen.getByRole("textbox", {
      name: "设置 2027-01-11 Day 编号",
    });
    await user.clear(input2);
    await user.type(input2, "day-5{Enter}");

    await waitFor(() =>
      expect(updateProjectTimelineAction).toHaveBeenNthCalledWith(2, {
        projectId: "proj-1",
        day0Date: "2027-01-16",
      }),
    );
    expect(within(dayCell).getByText("Day -5")).toBeVisible();
    // Existing todo remains anchored on 2027-01-11
    expect(
      within(screen.getByTestId("timeline-event-cell-2027-01-11-0")).getByText(
        "首次尾静脉给药",
      ),
    ).toBeVisible();
  });

  it("renders 2027 statutory holidays with English name on a new line without parentheses and keeps event cells editable", () => {
    render(
      <ProjectTimelineWorkspace
        initialData={makePageData({
          timeline: makeTimeline({
            anchorDate: "2026-12-28",
            weeksCount: 6,
            day0Date: "2027-01-11",
          }),
          todos: [],
        })}
      />,
    );

    // 2027-01-01 is Week 0, Friday (index 4)
    const newYearCell = screen.getByTestId("timeline-day-cell-0-4");
    expect(newYearCell).toHaveClass("bg-warning-bg");
    expect(within(newYearCell).getByText("Day -10")).toBeVisible();
    expect(within(newYearCell).getByText("New Year Holiday")).toBeVisible();
    expect(newYearCell.textContent).not.toContain("(");
    expect(newYearCell.textContent).not.toContain(")");

    // 2027-01-31 is Week 4, Sunday (index 6) -> adjusted workday badge "班"
    const adjWorkdayCell = screen.getByTestId("timeline-date-cell-4-6");
    expect(within(adjWorkdayCell).getByText("班")).toBeVisible();

    // 2027-02-05 is Week 5, Friday (index 4) -> Spring Festival Holiday
    const springCell = screen.getByTestId("timeline-day-cell-5-4");
    expect(
      within(springCell).getByText("Spring Festival Holiday"),
    ).toBeVisible();
    expect(springCell.textContent).not.toContain("(");

    // Holiday event cell stays blank & editable
    const holidayEventCell = screen.getByTestId(
      "timeline-event-cell-2027-01-01-0",
    );
    expect(
      within(holidayEventCell).getByRole("button", { name: "+ 添加事项" }),
    ).toBeEnabled();
  });

  it("creates an inline task with projectId and timelineRow on Enter and respects IME composition", async () => {
    const user = userEvent.setup();
    const createdTodo = makeTodo({
      id: "todo-new",
      title: "PK 采血",
      dueDate: "2026-12-14",
      timelineRow: 1,
    });
    vi.mocked(createTodoAction).mockResolvedValueOnce({
      ok: true,
      data: createdTodo,
    });

    render(<ProjectTimelineWorkspace initialData={makePageData()} />);

    const emptyCell = screen.getByTestId("timeline-event-cell-2026-12-14-1");
    await user.click(
      within(emptyCell).getByRole("button", { name: "+ 添加事项" }),
    );
    const input = screen.getByRole("textbox", {
      name: "在 2026-12-14 第 2 行添加事项",
    });
    await user.type(input, "PK 采血");

    // Enter while composing should NOT submit
    fireEvent.keyDown(input, { key: "Enter", keyCode: 229, isComposing: true });
    expect(createTodoAction).not.toHaveBeenCalled();

    await user.keyboard("{Enter}");
    await waitFor(() =>
      expect(createTodoAction).toHaveBeenCalledWith({
        title: "PK 采血",
        dueDate: "2026-12-14",
        projectId: "proj-1",
        timelineRow: 1,
      }),
    );
    expect(within(emptyCell).getByText("PK 采血")).toBeVisible();
  });

  it("supports displaying and adding multiple todos inside the same Group cell ordered by createdAt", async () => {
    const user = userEvent.setup();
    const secondTodo = makeTodo({
      id: "todo-2",
      title: "2h PK 采血",
      dueDate: "2026-12-14",
      timelineRow: 0,
      createdAt: "2026-12-02T00:00:00.000Z",
    });
    const thirdTodo = makeTodo({
      id: "todo-3",
      title: "24h 异常观察",
      dueDate: "2026-12-14",
      timelineRow: 0,
      createdAt: "2026-12-03T00:00:00.000Z",
    });
    vi.mocked(createTodoAction).mockResolvedValueOnce({
      ok: true,
      data: thirdTodo,
    });

    // Pass unsorted todos to confirm deterministic createdAt asc rendering
    render(
      <ProjectTimelineWorkspace
        initialData={makePageData({ todos: [secondTodo, makeTodo()] })}
      />,
    );

    const sameCell = screen.getByTestId("timeline-event-cell-2026-12-14-0");
    const firstBtn = within(sameCell).getByRole("button", {
      name: "首次尾静脉给药",
    });
    const secondBtn = within(sameCell).getByRole("button", {
      name: "2h PK 采血",
    });
    expect(
      firstBtn.compareDocumentPosition(secondBtn) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    await user.click(within(sameCell).getByRole("button", { name: "+ 添加" }));
    const input = within(sameCell).getByRole("textbox", {
      name: "在 2026-12-14 第 1 行添加事项",
    });
    await user.type(input, "24h 异常观察{Enter}");

    await waitFor(() =>
      expect(createTodoAction).toHaveBeenCalledWith({
        title: "24h 异常观察",
        dueDate: "2026-12-14",
        projectId: "proj-1",
        timelineRow: 0,
      }),
    );

    expect(within(sameCell).getByText("首次尾静脉给药")).toBeVisible();
    expect(within(sameCell).getByText("2h PK 采血")).toBeVisible();
    expect(within(sameCell).getByText("24h 异常观察")).toBeVisible();
    expect(screen.getByRole("link", { name: /已同步待办/ })).toHaveTextContent(
      "(3)",
    );
  });

  it("toggles todo completion, edits inline title, and deletes via server actions", async () => {
    const user = userEvent.setup();
    const completedTodo = makeTodo({
      status: "COMPLETED",
      completedAt: "2026-12-08T02:00:00.000Z",
    });
    const renamedTodo = makeTodo({
      status: "COMPLETED",
      title: "首次给药（已复核）",
    });

    vi.mocked(toggleTodoStatusAction).mockResolvedValueOnce({
      ok: true,
      data: { todo: completedTodo, autoRolledTo: null },
    });
    vi.mocked(updateTodoAction).mockResolvedValueOnce({
      ok: true,
      data: { todo: renamedTodo, autoRolledTo: null },
    });
    vi.mocked(deleteTodoAction).mockResolvedValueOnce({
      ok: true,
      data: undefined,
    });

    render(<ProjectTimelineWorkspace initialData={makePageData()} />);

    await user.click(
      screen.getByRole("button", { name: "完成：首次尾静脉给药" }),
    );
    await waitFor(() =>
      expect(toggleTodoStatusAction).toHaveBeenCalledWith({
        id: "todo-1",
        status: "COMPLETED",
      }),
    );

    await user.click(screen.getByRole("button", { name: "首次尾静脉给药" }));
    const editInput = screen.getByRole("textbox", {
      name: "编辑事项：首次尾静脉给药",
    });
    await user.clear(editInput);
    await user.type(editInput, "首次给药（已复核）{Enter}");
    await waitFor(() =>
      expect(updateTodoAction).toHaveBeenCalledWith({
        id: "todo-1",
        title: "首次给药（已复核）",
      }),
    );

    await user.click(
      screen.getByRole("button", { name: "删除事项：首次给药（已复核）" }),
    );
    await waitFor(() =>
      expect(deleteTodoAction).toHaveBeenCalledWith("todo-1"),
    );
    expect(screen.queryByText("首次给药（已复核）")).not.toBeInTheDocument();
  });

  it("rolls back timeline update and displays error toast on failure, and redirects on UNAUTHENTICATED", async () => {
    const user = userEvent.setup();
    vi.mocked(updateProjectTimelineAction)
      .mockResolvedValueOnce({
        ok: false,
        code: "UNKNOWN",
        message: "保存失败",
      })
      .mockResolvedValueOnce({
        ok: false,
        code: "UNAUTHENTICATED",
        message: "请先登录",
      });

    const { container } = render(
      <ProjectTimelineWorkspace initialData={makePageData()} />,
    );

    await user.click(screen.getByRole("combobox", { name: "事项行数" }));
    await user.click(screen.getByRole("option", { name: "3 行" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("保存失败"));
    expect(
      container.querySelectorAll('tbody[data-week-idx="0"] tr[data-row-idx]'),
    ).toHaveLength(2);

    await user.click(screen.getByRole("combobox", { name: "事项行数" }));
    await user.click(screen.getByRole("option", { name: "3 行" }));
    await waitFor(() => expect(redirectToLogin).toHaveBeenCalledOnce());
  });

  it("shows overflow indicator on last row, flashes highlighted todo, and supports read-only mode", () => {
    const overflowTodo = makeTodo({
      id: "todo-overflow",
      title: "额外监测",
      timelineRow: 2,
    });
    const { rerender } = render(
      <ProjectTimelineWorkspace
        initialData={makePageData({ todos: [makeTodo(), overflowTodo] })}
        initialHighlightDate="2026-12-14"
        initialHighlightTodoId="todo-1"
      />,
    );

    expect(
      screen.getByTestId("timeline-event-cell-2026-12-14-0"),
    ).toHaveClass("sd-todo-flash");
    expect(
      screen.getByRole("button", { name: "+1 条待办（加行查看）" }),
    ).toBeVisible();

    rerender(
      <ProjectTimelineWorkspace
        initialData={makePageData({ canEdit: false })}
      />,
    );
    expect(screen.getByText(/当前为只读视图/)).toBeVisible();
    expect(
      screen.queryByRole("switch", { name: "锁定日期" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "事项行数" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "+ 添加事项" })).toBeNull();
    expect(screen.queryByRole("button", { name: "+ 添加" })).toBeNull();
  });

  it("locks Date & Day editing via 锁定日期 switch, persists per project in localStorage, and keeps task & view controls unlocked", async () => {
    const user = userEvent.setup();
    const addedTodo = makeTodo({
      id: "todo-locked-add",
      title: "锁定态新增事项",
      dueDate: "2026-12-14",
      timelineRow: 1,
    });
    vi.mocked(createTodoAction).mockResolvedValueOnce({
      ok: true,
      data: addedTodo,
    });
    vi.mocked(toggleTodoStatusAction).mockResolvedValueOnce({
      ok: true,
      data: {
        todo: makeTodo({ status: "COMPLETED" }),
        autoRolledTo: null,
      },
    });

    const { unmount } = render(
      <ProjectTimelineWorkspace initialData={makePageData()} />,
    );

    const lockSwitch = screen.getByRole("switch", { name: "锁定日期" });
    expect(lockSwitch).toHaveAttribute("aria-checked", "false");

    // Open a date popover before locking to verify locking closes it immediately
    await user.click(screen.getByTestId("timeline-date-cell-1-2"));
    expect(
      await screen.findByRole("button", { name: "从此格向后顺延" }),
    ).toBeVisible();

    await user.click(lockSwitch);
    expect(lockSwitch).toHaveAttribute("aria-checked", "true");
    expect(
      window.localStorage.getItem(
        "sd-panorama.project-timeline.lock-dates.proj-1",
      ),
    ).toBe("1");
    expect(
      screen.queryByRole("button", { name: "从此格向后顺延" }),
    ).not.toBeInTheDocument();

    // Date cell is non-interactive div with locked tooltip & cursor-default
    const lockedDateCell = screen.getByTestId("timeline-date-cell-1-2");
    expect(lockedDateCell.tagName).toBe("DIV");
    expect(lockedDateCell).toHaveClass("cursor-default");
    expect(lockedDateCell).toHaveAttribute(
      "title",
      "已锁定日期，解锁后可编辑",
    );

    // Day cell button is disabled with locked tooltip
    const lockedDayBtn = within(
      screen.getByTestId("timeline-day-cell-2-0"),
    ).getByRole("button");
    expect(lockedDayBtn).toBeDisabled();
    expect(lockedDayBtn).toHaveAttribute("title", "已锁定日期，解锁后可编辑");

    // Settings Day 0 picker + 清空 + 起始日期快捷 + 本月默认 are disabled
    expect(screen.getByRole("button", { name: "Day 0 日期" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "清空" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "起始日期快捷" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "本月默认" })).toBeDisabled();

    // Task entry, toggle, inline edit, Group/备注, and view controls stay unlocked
    expect(screen.getByRole("combobox", { name: "周期长度" })).toBeEnabled();
    expect(screen.getByRole("combobox", { name: "事项行数" })).toBeEnabled();
    expect(
      screen.getByRole("textbox", { name: "第 1 周第 1 行 Group" }),
    ).toBeEnabled();
    expect(
      screen.getByRole("textbox", { name: "第 1 周第 1 行备注" }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "节假日配置 (29)" }),
    ).toBeEnabled();
    expect(screen.getByRole("button", { name: "隐藏周末" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "隐藏备注" })).toBeEnabled();

    // Add and toggle todos while dates are locked
    const emptyCell = screen.getByTestId("timeline-event-cell-2026-12-14-1");
    await user.click(
      within(emptyCell).getByRole("button", { name: "+ 添加事项" }),
    );
    const input = within(emptyCell).getByRole("textbox", {
      name: "在 2026-12-14 第 2 行添加事项",
    });
    await user.type(input, "锁定态新增事项{Enter}");
    await waitFor(() =>
      expect(createTodoAction).toHaveBeenCalledWith({
        title: "锁定态新增事项",
        dueDate: "2026-12-14",
        projectId: "proj-1",
        timelineRow: 1,
      }),
    );

    await user.click(
      screen.getByRole("button", { name: "完成：首次尾静脉给药" }),
    );
    await waitFor(() =>
      expect(toggleTodoStatusAction).toHaveBeenCalledWith({
        id: "todo-1",
        status: "COMPLETED",
      }),
    );

    // Inline editing Day cell should also cancel cleanly (without saving) when toggling lock ON
    await user.click(lockSwitch);
    expect(lockSwitch).toHaveAttribute("aria-checked", "false");
    const dayCell = screen.getByTestId("timeline-day-cell-2-0");
    await user.click(within(dayCell).getByRole("button"));
    const dayInput = screen.getByRole("textbox", {
      name: "设置 2026-12-14 Day 编号",
    });
    await user.clear(dayInput);
    await user.type(dayInput, "5");
    await user.click(lockSwitch);
    expect(
      screen.queryByRole("textbox", { name: /Day 编号/ }),
    ).not.toBeInTheDocument();
    expect(updateProjectTimelineAction).not.toHaveBeenCalled();

    // Re-mounting proj-1 keeps locked state; another project (proj-2) starts unlocked
    unmount();
    const { unmount: unmountProj1 } = render(
      <ProjectTimelineWorkspace initialData={makePageData()} />,
    );
    expect(
      screen.getByRole("switch", { name: "锁定日期" }),
    ).toHaveAttribute("aria-checked", "true");
    unmountProj1();

    render(
      <ProjectTimelineWorkspace
        initialData={makePageData({
          project: {
            id: "proj-2",
            code: "SD-2027-024",
            name: "ADC 预实验",
            customer: "恒远医药",
            ownerId: "user-1",
            ownerName: "王明",
          },
          timeline: makeTimeline({ projectId: "proj-2" }),
          todos: [],
        })}
      />,
    );
    expect(
      screen.getByRole("switch", { name: "锁定日期" }),
    ).toHaveAttribute("aria-checked", "false");
  });

  it("opens date cell Calendar popover and applies fillMode both", async () => {
    const user = userEvent.setup();
    vi.mocked(updateProjectTimelineAction).mockResolvedValueOnce({
      ok: true,
      data: makeTimeline({
        anchorWeekIdx: 1,
        anchorDayIdx: 6,
        anchorDate: "2026-12-20",
        fillMode: "both",
      }),
    });

    render(<ProjectTimelineWorkspace initialData={makePageData()} />);

    await user.click(screen.getByTestId("timeline-date-cell-1-2"));
    await user.click(
      await screen.findByRole("button", { name: /2026年12月20日/ }),
    );
    expect(screen.getByText("已选：2026-12-20")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "前后双向铺满" }));

    await waitFor(() =>
      expect(updateProjectTimelineAction).toHaveBeenCalledWith({
        projectId: "proj-1",
        anchorWeekIdx: 1,
        anchorDayIdx: 6,
        anchorDate: "2026-12-20",
        fillMode: "both",
      }),
    );
  });

  it("aligns start date shortcut to actual weekday instead of hardcoding Monday", async () => {
    const user = userEvent.setup();
    vi.mocked(updateProjectTimelineAction).mockResolvedValueOnce({
      ok: true,
      data: makeTimeline({
        anchorWeekIdx: 0,
        anchorDayIdx: 1,
        anchorDate: "2027-01-05",
        day0Date: "2027-01-19",
        fillMode: "forward",
      }),
    });

    render(
      <ProjectTimelineWorkspace
        initialData={makePageData({
          timeline: makeTimeline({
            anchorDate: "2027-01-04",
            day0Date: "2027-01-19",
          }),
          todos: [],
        })}
      />,
    );

    await user.click(screen.getByRole("button", { name: "起始日期快捷" }));
    await user.click(
      await screen.findByRole("button", { name: /2027年1月5日/ }),
    );

    await waitFor(() =>
      expect(updateProjectTimelineAction).toHaveBeenCalledWith({
        projectId: "proj-1",
        anchorWeekIdx: 0,
        anchorDayIdx: 1,
        anchorDate: "2027-01-05",
        fillMode: "forward",
      }),
    );

    expect(
      within(screen.getByTestId("timeline-date-cell-0-0")).getByText("+ 日期"),
    ).toBeVisible();
    expect(
      within(screen.getByTestId("timeline-date-cell-0-1")).getByText(
        "2027-01-05",
      ),
    ).toBeVisible();
    expect(
      within(screen.getByTestId("timeline-date-cell-1-0")).getByText(
        "2027-01-11",
      ),
    ).toBeVisible();
  });

  it("manages custom holidays using unified Calendar picker and views adjusted workdays in HolidayConfigDialog", async () => {
    const user = userEvent.setup();
    vi.mocked(updateProjectTimelineAction)
      .mockResolvedValueOnce({
        ok: true,
        data: makeTimeline({
          customHolidays: [
            { date: "2027-01-20", cn: "公司年会假", en: "Company Holiday" },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        data: makeTimeline({ customHolidays: [] }),
      });

    render(<ProjectTimelineWorkspace initialData={makePageData()} />);

    await user.click(screen.getByRole("button", { name: "节假日配置 (29)" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.querySelectorAll('input[type="date"]')).toHaveLength(0);
    expect(
      within(dialog).getByRole("tab", { name: "法定放假 (29)" }),
    ).toBeVisible();

    await user.click(within(dialog).getByRole("tab", { name: "调休上班 (5)" }));
    expect(within(dialog).getByText("2027-01-31")).toBeVisible();

    await user.click(
      within(dialog).getByRole("button", { name: "追加假期日期" }),
    );
    await user.click(
      await screen.findByRole("button", { name: /2027年1月20日/ }),
    );
    await user.type(within(dialog).getByLabelText("中文名称"), "公司年会假");
    await user.type(
      within(dialog).getByLabelText("英文标记（日历显示）"),
      "Company Holiday",
    );
    await user.click(within(dialog).getByRole("button", { name: "追加假期" }));

    await waitFor(() =>
      expect(updateProjectTimelineAction).toHaveBeenNthCalledWith(1, {
        projectId: "proj-1",
        customHolidays: [
          { date: "2027-01-20", cn: "公司年会假", en: "Company Holiday" },
        ],
      }),
    );
    expect(
      within(dialog).getByRole("tab", { name: "法定放假 (30)" }),
    ).toBeVisible();

    await user.click(within(dialog).getByRole("button", { name: "移除" }));
    await waitFor(() =>
      expect(updateProjectTimelineAction).toHaveBeenNthCalledWith(2, {
        projectId: "proj-1",
        customHolidays: [],
      }),
    );
  });
});
