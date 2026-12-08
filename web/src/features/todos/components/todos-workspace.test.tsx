import {
  act,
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
import {
  createTodoAction,
  deleteTodoAction,
  reorderTodosAction,
  rescheduleTodoAction,
  toggleTodoStatusAction,
  updateTodoAction,
} from "@/features/todos/server/todo-actions";
import type {
  TodoProjectOption,
  TodoView,
} from "@/features/todos/todo-domain";
import { TodosWorkspace } from "./todos-workspace";

const routerMock = vi.hoisted(() => ({ refresh: vi.fn() }));
const confettiMock = vi.hoisted(() =>
  Object.assign(vi.fn(), { reset: vi.fn() }),
);

vi.mock("next/navigation", () => ({
  useRouter: () => routerMock,
}));

vi.mock("canvas-confetti", () => ({
  default: confettiMock,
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

vi.mock("@/features/todos/server/todo-actions", () => ({
  createTodoAction: vi.fn(),
  updateTodoAction: vi.fn(),
  toggleTodoStatusAction: vi.fn(),
  rescheduleTodoAction: vi.fn(),
  deleteTodoAction: vi.fn(),
  reorderTodosAction: vi.fn(),
}));

vi.mock("./todo-title-editor", async () => {
  const React = await import("react");
  return {
    TodoTitleEditor: ({
      id,
      labelId,
      initialTitle,
      disabled,
      onChange,
      onSubmitRequest,
    }: {
      id: string;
      labelId: string;
      initialTitle: string;
      disabled?: boolean;
      onChange: (value: { title: string; titleRuns: null }) => void;
      onSubmitRequest?: () => void;
    }) => {
      const [value, setValue] = React.useState(initialTitle);
      return (
        <input
          id={id}
          aria-labelledby={labelId}
          disabled={disabled}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            onChange({ title: event.target.value, titleRuns: null });
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              onSubmitRequest?.();
            }
          }}
        />
      );
    },
  };
});

const TODAY_YMD = "2026-12-06";

function makeTodo(overrides: Partial<TodoView> = {}): TodoView {
  return {
    id: "todo-default",
    title: "默认待办",
    titleRuns: null,
    notes: null,
    status: "IN_PROGRESS",
    priority: null,
    dueDate: TODAY_YMD,
    rolledFrom: null,
    completedAt: null,
    sortOrder: null,
    createdAt: "2026-12-06T01:00:00.000Z",
    projectId: null,
    projectCode: null,
    projectName: null,
    projectDay0Date: null,
    timelineRow: null,
    ...overrides,
  };
}

function sampleTodos(): TodoView[] {
  return [
    makeTodo({
      id: "todo-history-done",
      title: "提交 11 月费用报销单",
      status: "COMPLETED",
      dueDate: "2026-12-02",
      completedAt: "2026-12-02T17:00:00.000Z",
    }),
    makeTodo({
      id: "todo-today-todo",
      title: "整理本周项目节点风险清单",
      status: "IN_PROGRESS",
      priority: "HIGH",
      dueDate: TODAY_YMD,
      createdAt: "2026-12-05T11:00:00.000Z",
    }),
    makeTodo({
      id: "todo-today-done",
      title: "同步下周实验排期给陈工",
      status: "COMPLETED",
      priority: null,
      dueDate: TODAY_YMD,
      completedAt: "2026-12-06T09:40:00.000Z",
      createdAt: "2026-12-05T10:15:00.000Z",
    }),
    makeTodo({
      id: "todo-rolled",
      title: "确认华成制药报价补充条款",
      status: "IN_PROGRESS",
      priority: "MEDIUM",
      dueDate: "2026-12-07",
      rolledFrom: "2026-12-04",
      createdAt: "2026-12-01T09:30:00.000Z",
    }),
    makeTodo({
      id: "todo-tue-1",
      title: "二期交付节点同步",
      dueDate: "2026-12-08",
      priority: "HIGH",
      createdAt: "2026-12-04T09:00:00.000Z",
    }),
    makeTodo({
      id: "todo-tue-2",
      title: "评审动物模型实验方案",
      dueDate: "2026-12-08",
      priority: "MEDIUM",
      createdAt: "2026-12-04T10:00:00.000Z",
    }),
    makeTodo({
      id: "todo-tue-3",
      title: "更新标准报价模板参数",
      dueDate: "2026-12-08",
      priority: "LOW",
      createdAt: "2026-12-04T11:00:00.000Z",
    }),
    makeTodo({
      id: "todo-tue-4",
      title: "准备周例会同步 PPT",
      dueDate: "2026-12-08",
      priority: null,
      createdAt: "2026-12-04T12:00:00.000Z",
    }),
    makeTodo({
      id: "todo-tue-5",
      title: "核对会议纪要清单",
      dueDate: "2026-12-08",
      priority: null,
      createdAt: "2026-12-04T13:00:00.000Z",
    }),
    makeTodo({
      id: "todo-unscheduled",
      title: "梳理 2027 Q1 重点客户清单",
      dueDate: null,
      priority: "LOW",
      createdAt: "2026-12-05T16:10:00.000Z",
    }),
  ];
}

describe("TodosWorkspace", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    cleanup();
    document.body.removeAttribute("data-scroll-locked");
    document.body.style.pointerEvents = "";
  });

  it("renders month view by default, displays neutral rolled tip, enforces max 4 items with day sheet, and never mentions forbidden overdue wording", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <TodosWorkspace
        initialTodayYmd={TODAY_YMD}
        initialTodos={sampleTodos()}
      />,
    );

    expect(screen.getByRole("heading", { name: "待办清单" })).toBeVisible();
    expect(screen.getByText("进行中 8 · 已完成 2")).toBeVisible();
    expect(screen.getByRole("tab", { name: "日历" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByRole("button", { name: "月" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("heading", { name: "2026年 12月" })).toBeVisible();
    expect(screen.getByRole("button", { name: "待排期 (1)" })).toBeVisible();

    // 顺延任务仅展示中性 CornerDownRight 提示，不含禁用词
    expect(
      screen.getByTitle("原定 12月4日 未完成，已顺延至 12月7日"),
    ).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\u903e\u671f/);

    // 过去日期格不显示新建 + 按钮
    expect(
      screen.queryByRole("button", { name: "在 2026-12-05 行内新建" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "在 2026-12-06 行内新建" }),
    ).toBeInTheDocument();

    // 12-08 有 5 条，默认最多显示 4 条 + "+1 更多"，展开行内新建时压缩为 3 条 + "+2 更多"，点击打开当日抽屉
    const dec8Cell = container.querySelector(
      '[data-day-cell="2026-12-08"]',
    ) as HTMLElement;
    expect(dec8Cell).toHaveClass("min-h-[126px]");
    expect(within(dec8Cell).getAllByText(/二期交付|评审动物|更新标准|准备周例会/)).toHaveLength(4);
    expect(within(dec8Cell).queryByText("核对会议纪要清单")).not.toBeInTheDocument();

    await user.click(
      within(dec8Cell).getByRole("button", { name: "在 2026-12-08 行内新建" }),
    );
    expect(within(dec8Cell).getByRole("button", { name: "+2 更多" })).toBeVisible();
    await user.keyboard("{Escape}");

    await user.click(within(dec8Cell).getByRole("button", { name: "+1 更多" }));
    const daySheet = screen.getByRole("dialog");
    expect(within(daySheet).getByText("2026年12月8日 周二")).toBeVisible();
    expect(within(daySheet).getByText("当日共 5 项")).toBeVisible();
    expect(within(daySheet).getByText("核对会议纪要清单")).toBeVisible();
    expect(container.textContent).not.toMatch(/\u903e\u671f/);
  });

  it("switches smoothly between month view, week view, and list view (grouped & flat)", async () => {
    const user = userEvent.setup();
    render(
      <TodosWorkspace
        initialTodayYmd={TODAY_YMD}
        initialTodos={sampleTodos()}
      />,
    );

    // 切换到周视图
    await user.click(screen.getByRole("button", { name: "周" }));
    expect(screen.getByRole("button", { name: "周" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.getByRole("heading", { name: "2026年 11月30日 – 12月6日" }),
    ).toBeVisible();
    // 周日（今天）列有 + 添加，过去列没有
    const sunCol = document.querySelector('[data-week-col="2026-12-06"]') as HTMLElement;
    const satCol = document.querySelector('[data-week-col="2026-12-05"]') as HTMLElement;
    expect(within(sunCol).getByRole("button", { name: "+ 添加" })).toBeVisible();
    expect(within(satCol).queryByRole("button", { name: "+ 添加" })).not.toBeInTheDocument();

    // 切换到列表视图（默认按日期分组，始终保留「今天」分组）
    await user.click(screen.getByRole("tab", { name: "列表" }));
    expect(screen.getByRole("tab", { name: "列表" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText("今天 · 12月6日 周日")).toBeVisible();
    expect(screen.getByText("12月2日 周三（历史已完成）")).toBeVisible();
    expect(screen.getByText("新建待排期任务")).toBeVisible();

    // 切换到全部列表
    await user.click(screen.getByRole("button", { name: "全部列表" }));
    expect(screen.queryByText("今天 · 12月6日 周日")).not.toBeInTheDocument();
    expect(screen.getByText("整理本周项目节点风险清单")).toBeVisible();
  });

  it("creates todos inline without modal dialogs in month, unscheduled panel, and via top New button (respecting IME & Esc)", async () => {
    const user = userEvent.setup();
    vi.mocked(createTodoAction).mockResolvedValueOnce({
      ok: true,
      data: makeTodo({
        id: "todo-new-1",
        title: "完成实验方案评审",
        priority: "HIGH",
        dueDate: TODAY_YMD,
      }),
    });

    render(
      <TodosWorkspace
        initialTodayYmd={TODAY_YMD}
        initialTodos={sampleTodos()}
      />,
    );

    // 点月视图日期格 + 原地展开行内新建，不弹出 Dialog
    await user.click(
      screen.getByRole("button", { name: "在 2026-12-06 行内新建" }),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    const inlineInput = screen.getByLabelText("新建待办内容");
    expect(inlineInput).toHaveFocus();

    // 点击优先级按钮「高」不会触发失焦收起，且焦点仍留在输入框
    await user.click(screen.getByRole("button", { name: "高" }));
    expect(inlineInput).toHaveFocus();

    // 模拟中文输入法组合态按 Enter 不提前提交
    await user.type(inlineInput, "完成实验方案评审");
    fireEvent.keyDown(inlineInput, { key: "Enter", isComposing: true });
    expect(createTodoAction).not.toHaveBeenCalled();

    // 正常 Enter 提交
    await user.keyboard("{Enter}");
    await waitFor(() =>
      expect(createTodoAction).toHaveBeenCalledWith({
        title: "完成实验方案评审",
        priority: "HIGH",
        dueDate: TODAY_YMD,
      }),
    );
    await waitFor(() =>
      expect(screen.getByText("完成实验方案评审")).toBeVisible(),
    );
    expect(toast.success).toHaveBeenCalledWith(
      "已在「12月6日」生成「完成实验方案评审」",
    );

    // 切到上月后再点顶栏「新建」：自动切回本月并在今天下展开行内新建，按下 Esc 取消
    await user.click(screen.getByRole("button", { name: "上一周期" }));
    expect(screen.getByRole("heading", { name: "2026年 11月" })).toBeVisible();

    await user.click(screen.getByRole("button", { name: "新建" }));
    expect(screen.getByRole("heading", { name: "2026年 12月" })).toBeVisible();
    const todayInlineInput = screen.getByLabelText("新建待办内容");
    expect(todayInlineInput).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(screen.queryByLabelText("新建待办内容")).not.toBeInTheDocument();

    // 展开待排期面板行内新建 + 点击外部非空自动保存
    vi.mocked(createTodoAction).mockResolvedValueOnce({
      ok: true,
      data: makeTodo({
        id: "todo-new-unsched",
        title: "补充待排期事项",
        dueDate: null,
        priority: null,
      }),
    });

    await user.click(screen.getByRole("button", { name: "待排期 (1)" }));
    await user.click(screen.getByRole("button", { name: "在待排期下新建" }));
    const unschedInput = screen.getByLabelText("新建待办内容");
    await user.type(unschedInput, "补充待排期事项");
    fireEvent.mouseDown(screen.getByRole("heading", { name: "待办清单" }));

    await waitFor(() =>
      expect(createTodoAction).toHaveBeenCalledWith({
        title: "补充待排期事项",
        priority: null,
        dueDate: null,
      }),
    );
  });

  it("pins completed task to top with strikethrough and triggers TodoCelebrationOverlay on finishing today's last task", async () => {
    const user = userEvent.setup();
    const initial = [
      makeTodo({
        id: "t-today-1",
        title: "第一项今日待办",
        status: "COMPLETED",
        dueDate: TODAY_YMD,
        completedAt: "2026-12-06T08:00:00.000Z",
      }),
      makeTodo({
        id: "t-today-2",
        title: "最后一项今日待办",
        status: "IN_PROGRESS",
        priority: "HIGH",
        dueDate: TODAY_YMD,
        createdAt: "2026-12-06T09:00:00.000Z",
      }),
    ];

    vi.mocked(toggleTodoStatusAction).mockResolvedValueOnce({
      ok: true,
      data: {
        todo: makeTodo({
          id: "t-today-2",
          title: "最后一项今日待办",
          status: "COMPLETED",
          priority: "HIGH",
          dueDate: TODAY_YMD,
          completedAt: "2026-12-06T12:00:00.000Z",
          createdAt: "2026-12-06T09:00:00.000Z",
        }),
        autoRolledTo: null,
      },
    });

    render(
      <TodosWorkspace initialTodayYmd={TODAY_YMD} initialTodos={initial} />,
    );

    expect(screen.queryByText("今日已全部完成")).not.toBeInTheDocument();

    // 点击最后一项进行中任务的完成圆圈
    await user.click(
      screen.getByRole("button", { name: "完成：最后一项今日待办" }),
    );

    await waitFor(() =>
      expect(toggleTodoStatusAction).toHaveBeenCalledWith({
        id: "t-today-2",
        status: "COMPLETED",
      }),
    );

    // 完成后带删除线 + 今日已全部完成绿徽章 + 全屏礼花祝贺浮层弹出
    const titleEl = screen.getByText("最后一项今日待办");
    expect(titleEl).toHaveClass("line-through");
    expect(screen.getByText("今日已全部完成")).toBeVisible();

    const celebration = screen
      .getByText("今日待办已全部完成")
      .closest('[role="status"]') as HTMLElement;
    expect(celebration).toBeVisible();
    expect(within(celebration).getByText("2 / 2 项")).toBeVisible();
    expect(confettiMock).toHaveBeenCalled();

    // 已完成任务置顶（latest completedAt 在最前）
    const todayCell = document.querySelector(
      `[data-day-cell="${TODAY_YMD}"]`,
    ) as HTMLElement;
    const cardTitles = Array.from(
      todayCell.querySelectorAll('[data-todo-card="true"] span.truncate'),
    ).map((el) => el.textContent);
    expect(cardTitles).toEqual(["最后一项今日待办", "第一项今日待办"]);

    // 带有撤销按钮的 toast
    expect(toast.success).toHaveBeenCalledWith(
      "已完成「最后一项今日待办」，已自动置顶",
      expect.objectContaining({
        action: expect.objectContaining({ label: "撤销" }),
      }),
    );

    // 取消勾选今日任务时关闭祝贺浮层
    vi.mocked(toggleTodoStatusAction).mockResolvedValueOnce({
      ok: true,
      data: {
        todo: makeTodo({
          id: "t-today-2",
          title: "最后一项今日待办",
          status: "IN_PROGRESS",
          priority: "HIGH",
          dueDate: TODAY_YMD,
          completedAt: null,
          createdAt: "2026-12-06T09:00:00.000Z",
        }),
        autoRolledTo: null,
      },
    });
    await user.click(
      screen.getByRole("button", { name: "恢复为进行中：最后一项今日待办" }),
    );
    expect(screen.queryByText("今日待办已全部完成")).not.toBeInTheDocument();
  });

  it("supports optional priorities (none by default), list inline priority changes, filters, edit sheet, and delete confirmation", async () => {
    const user = userEvent.setup();
    render(
      <TodosWorkspace
        initialTodayYmd={TODAY_YMD}
        initialTodos={[
          makeTodo({
            id: "t-no-prio",
            title: "无优先级任务",
            priority: null,
            dueDate: TODAY_YMD,
          }),
          makeTodo({
            id: "t-high-prio",
            title: "高优先级任务",
            priority: "HIGH",
            dueDate: TODAY_YMD,
            notes: "重要客户需求",
          }),
        ]}
      />,
    );

    // 无优先级任务不显示左色条和标签
    const noPrioCard = screen
      .getByText("无优先级任务")
      .closest('[data-todo-card="true"]') as HTMLElement;
    expect(noPrioCard.className).not.toContain("border-l-[3px]");
    expect(within(noPrioCard).queryByText(/^(高|中|低)$/)).not.toBeInTheDocument();

    const highPrioCard = screen
      .getByText("高优先级任务")
      .closest('[data-todo-card="true"]') as HTMLElement;
    expect(highPrioCard.className).toContain("border-l-[3px]");
    expect(within(highPrioCard).getByText("高")).toBeVisible();

    // 搜索过滤与重置
    const searchInput = screen.getByPlaceholderText("搜索待办…");
    await user.type(searchInput, "客户需求");
    expect(screen.queryByText("无优先级任务")).not.toBeInTheDocument();
    expect(screen.getByText("高优先级任务")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "重置" }));
    expect(screen.getByText("无优先级任务")).toBeVisible();

    // 点击任务打开右侧编辑抽屉，修改内容并保存
    vi.mocked(updateTodoAction).mockResolvedValueOnce({
      ok: true,
      data: {
        todo: makeTodo({
          id: "t-no-prio",
          title: "更新后的任务",
          priority: "MEDIUM",
          dueDate: null,
          notes: "已转为待排期",
        }),
        autoRolledTo: null,
      },
    });

    await user.click(screen.getByText("无优先级任务"));
    const sheet = screen.getByRole("dialog");
    expect(within(sheet).getByText("编辑待办")).toBeVisible();

    const titleInput = await within(sheet).findByLabelText(/待办内容/);
    await user.clear(titleInput);
    await user.type(titleInput, "更新后的任务");
    await user.click(within(sheet).getByRole("button", { name: "设为待排期" }));
    await user.click(within(sheet).getByRole("button", { name: "中" }));
    await user.type(within(sheet).getByLabelText("备注"), "已转为待排期");
    await user.click(within(sheet).getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(updateTodoAction).toHaveBeenCalledWith({
        id: "t-no-prio",
        title: "更新后的任务",
        titleRuns: null,
        dueDate: null,
        priority: "MEDIUM",
        notes: "已转为待排期",
      }),
    );
    expect(toast.success).toHaveBeenCalledWith("已保存修改");

    // 列表视图行内优先级切换 + 顶部快捷行内添加 + 删除确认（删除剩余最后一项未完成今日任务也不应触发礼花）
    vi.mocked(updateTodoAction).mockResolvedValueOnce({
      ok: true,
      data: {
        todo: makeTodo({
          id: "t-high-prio",
          title: "高优先级任务",
          priority: "LOW",
          dueDate: TODAY_YMD,
          notes: "重要客户需求",
        }),
        autoRolledTo: null,
      },
    });
    vi.mocked(deleteTodoAction).mockResolvedValueOnce({
      ok: true,
      data: undefined,
    });
    await user.click(screen.getByRole("tab", { name: "列表" }));
    await user.click(
      screen.getByRole("combobox", { name: "设置 高优先级任务 优先级" }),
    );
    await user.click(screen.getByRole("option", { name: "低" }));
    await waitFor(() =>
      expect(updateTodoAction).toHaveBeenCalledWith({
        id: "t-high-prio",
        priority: "LOW",
      }),
    );

    await user.click(
      screen.getByRole("button", { name: "删除 高优先级任务" }),
    );
    const alert = screen.getByRole("alertdialog");
    expect(
      within(alert).getByRole("heading", { name: "确认删除" }),
    ).toBeVisible();
    await user.click(within(alert).getByRole("button", { name: "确认删除" }));

    await waitFor(() =>
      expect(deleteTodoAction).toHaveBeenCalledWith("t-high-prio"),
    );
    expect(screen.queryByText("高优先级任务")).not.toBeInTheDocument();
    expect(confettiMock).not.toHaveBeenCalled();
  });

  it("refreshes on cross-midnight focus/visibilitychange and redirects to login on UNAUTHENTICATED", async () => {
    const user = userEvent.setup();
    vi.mocked(toggleTodoStatusAction).mockResolvedValueOnce({
      ok: false,
      code: "UNAUTHENTICATED",
      message: "请先登录",
    });

    render(
      <TodosWorkspace
        initialTodayYmd={TODAY_YMD}
        initialTodos={[
          makeTodo({
            id: "t-auth",
            title: "登录过期测试任务",
            dueDate: TODAY_YMD,
          }),
        ]}
      />,
    );

    // 动作返回 UNAUTHENTICATED 时回滚状态并跳转登录页
    await user.click(
      screen.getByRole("button", { name: "完成：登录过期测试任务" }),
    );
    await waitFor(() => expect(redirectToLogin).toHaveBeenCalledOnce());
    expect(screen.getByText("登录过期测试任务")).not.toHaveClass("line-through");

    // 模拟跨 0 点后的 window focus 触发 router.refresh()
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-07T00:01:00+08:00"));
    fireEvent.focus(window);
    expect(routerMock.refresh).toHaveBeenCalledOnce();
  });

  it("prevents dropping an IN_PROGRESS task onto a past date and allows valid drag-and-drop reschedule", async () => {
    function dispatchPointer(
      target: EventTarget,
      type: "pointerdown" | "pointermove" | "pointerup",
      init: { clientX: number; clientY: number; pointerId: number },
    ) {
      const ev = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        buttons: type === "pointerup" ? 0 : 1,
        clientX: init.clientX,
        clientY: init.clientY,
      });
      Object.defineProperties(ev, {
        isPrimary: { value: true },
        pointerId: { value: init.pointerId },
        pointerType: { value: "mouse" },
      });
      target.dispatchEvent(ev);
    }

    vi.mocked(rescheduleTodoAction).mockResolvedValueOnce({
      ok: true,
      data: {
        todo: makeTodo({
          id: "t-drag",
          title: "可拖拽任务",
          dueDate: "2026-12-07",
          rolledFrom: null,
        }),
        autoRolledTo: null,
      },
    });

    const { container } = render(
      <TodosWorkspace
        initialTodayYmd={TODAY_YMD}
        initialTodos={[
          makeTodo({
            id: "t-drag",
            title: "可拖拽任务",
            dueDate: TODAY_YMD,
          }),
        ]}
      />,
    );

    const card = screen
      .getByText("可拖拽任务")
      .closest('[data-todo-card="true"]') as HTMLElement;
    const pastCell = container.querySelector(
      '[data-day-cell="2026-12-05"]',
    ) as HTMLElement;
    const tomorrowCell = container.querySelector(
      '[data-day-cell="2026-12-07"]',
    ) as HTMLElement;

    vi.spyOn(card, "getBoundingClientRect").mockReturnValue({
      x: 300,
      y: 200,
      width: 100,
      height: 24,
      top: 200,
      left: 300,
      right: 400,
      bottom: 224,
      toJSON: () => ({}),
    });
    vi.spyOn(pastCell, "getBoundingClientRect").mockReturnValue({
      x: 100,
      y: 200,
      width: 120,
      height: 126,
      top: 200,
      left: 100,
      right: 220,
      bottom: 326,
      toJSON: () => ({}),
    });
    vi.spyOn(tomorrowCell, "getBoundingClientRect").mockReturnValue({
      x: 500,
      y: 200,
      width: 120,
      height: 126,
      top: 200,
      left: 500,
      right: 620,
      bottom: 326,
      toJSON: () => ({}),
    });

    // 拖拽未完成任务到过去日期（2026-12-05）应提示禁止并拦截 action
    await act(async () => {
      dispatchPointer(card, "pointerdown", {
        clientX: 320,
        clientY: 210,
        pointerId: 1,
      });
      dispatchPointer(document, "pointermove", {
        clientX: 330,
        clientY: 210,
        pointerId: 1,
      });
    });
    await act(async () => {
      dispatchPointer(document, "pointermove", {
        clientX: 150,
        clientY: 240,
        pointerId: 1,
      });
    });
    await act(async () => {
      dispatchPointer(document, "pointerup", {
        clientX: 150,
        clientY: 240,
        pointerId: 1,
      });
    });

    await waitFor(() =>
      expect(toast.info).toHaveBeenCalledWith("未完成任务不能排到今天之前"),
    );
    expect(rescheduleTodoAction).not.toHaveBeenCalled();

    // 拖拽到明天（2026-12-07）应调用 rescheduleTodoAction
    await act(async () => {
      dispatchPointer(card, "pointerdown", {
        clientX: 320,
        clientY: 210,
        pointerId: 2,
      });
      dispatchPointer(document, "pointermove", {
        clientX: 330,
        clientY: 210,
        pointerId: 2,
      });
    });
    await act(async () => {
      dispatchPointer(document, "pointermove", {
        clientX: 550,
        clientY: 240,
        pointerId: 2,
      });
    });
    await act(async () => {
      dispatchPointer(document, "pointerup", {
        clientX: 550,
        clientY: 240,
        pointerId: 2,
      });
    });

    await waitFor(() =>
      expect(rescheduleTodoAction).toHaveBeenCalledWith({
        id: "t-drag",
        dueDate: "2026-12-07",
      }),
    );
    expect(toast.success).toHaveBeenCalledWith(
      "已将「可拖拽任务」移至 12月7日",
      expect.objectContaining({
        action: expect.objectContaining({ label: "撤销" }),
      }),
    );
  });

  it("renders sequential list numbers, supports drag-and-drop sorting with dynamic renumbering and rollback, and disables drag when search/priority filtered", async () => {
    function dispatchPointer(
      target: EventTarget,
      type: "pointerdown" | "pointermove" | "pointerup",
      init: { clientX: number; clientY: number; pointerId: number },
    ) {
      const ev = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        buttons: type === "pointerup" ? 0 : 1,
        clientX: init.clientX,
        clientY: init.clientY,
      });
      Object.defineProperties(ev, {
        isPrimary: { value: true },
        pointerId: { value: init.pointerId },
        pointerType: { value: "mouse" },
      });
      target.dispatchEvent(ev);
    }

    const user = userEvent.setup();
    vi.mocked(reorderTodosAction).mockResolvedValueOnce({
      ok: true,
      data: undefined,
    });

    const initial = [
      makeTodo({
        id: "t-done",
        title: "已完成项",
        status: "COMPLETED",
        completedAt: "2026-12-06T08:00:00.000Z",
        createdAt: "2026-12-06T01:00:00.000Z",
      }),
      makeTodo({
        id: "t-1",
        title: "任务甲",
        priority: "HIGH",
        createdAt: "2026-12-06T02:00:00.000Z",
      }),
      makeTodo({
        id: "t-2",
        title: "任务乙",
        priority: "MEDIUM",
        createdAt: "2026-12-06T03:00:00.000Z",
      }),
      makeTodo({
        id: "t-3",
        title: "任务丙",
        priority: "LOW",
        createdAt: "2026-12-06T04:00:00.000Z",
      }),
    ];

    const { container } = render(
      <TodosWorkspace initialTodayYmd={TODAY_YMD} initialTodos={initial} />,
    );

    await user.click(screen.getByRole("tab", { name: "列表" }));
    expect(screen.getByRole("columnheader", { name: "编号" })).toBeVisible();

    const getOrderWithNumbers = () =>
      Array.from(container.querySelectorAll("tr[data-todo-row]")).map(
        (tr) => ({
          id: tr.getAttribute("data-todo-row"),
          num: tr.querySelector("[data-todo-index]")?.textContent,
        }),
      );

    expect(getOrderWithNumbers()).toEqual([
      { id: "t-done", num: "1" },
      { id: "t-1", num: "2" },
      { id: "t-2", num: "3" },
      { id: "t-3", num: "4" },
    ]);

    // 取消勾选「显示已完成」后，编号自动从 1..3 重排且拖拽手柄仍启用
    await user.click(screen.getByLabelText("显示已完成"));
    expect(getOrderWithNumbers()).toEqual([
      { id: "t-1", num: "1" },
      { id: "t-2", num: "2" },
      { id: "t-3", num: "3" },
    ]);
    expect(
      screen.getByRole("button", { name: "拖动排序 任务甲" }),
    ).toBeEnabled();

    // 模拟将第 1 项「任务甲」拖到第 3 项「任务丙」下方
    const row1 = container.querySelector('tr[data-todo-row="t-1"]') as HTMLElement;
    const row2 = container.querySelector('tr[data-todo-row="t-2"]') as HTMLElement;
    const row3 = container.querySelector('tr[data-todo-row="t-3"]') as HTMLElement;
    const rectFor = (top: number) => ({
      x: 100,
      y: top,
      width: 600,
      height: 40,
      top,
      left: 100,
      right: 700,
      bottom: top + 40,
      toJSON: () => ({}),
    });
    vi.spyOn(row1, "getBoundingClientRect").mockImplementation(() => rectFor(0));
    vi.spyOn(row2, "getBoundingClientRect").mockImplementation(() => rectFor(40));
    vi.spyOn(row3, "getBoundingClientRect").mockImplementation(() => rectFor(80));

    const handle1 = screen.getByRole("button", { name: "拖动排序 任务甲" });
    await act(async () => {
      dispatchPointer(handle1, "pointerdown", {
        clientX: 120,
        clientY: 20,
        pointerId: 11,
      });
      dispatchPointer(document, "pointermove", {
        clientX: 120,
        clientY: 26,
        pointerId: 11,
      });
    });
    await act(async () => {
      dispatchPointer(document, "pointermove", {
        clientX: 120,
        clientY: 100,
        pointerId: 11,
      });
    });
    await act(async () => {
      dispatchPointer(document, "pointerup", {
        clientX: 120,
        clientY: 100,
        pointerId: 11,
      });
    });

    await waitFor(() =>
      expect(reorderTodosAction).toHaveBeenCalledWith({
        orderedIds: ["t-2", "t-3", "t-1"],
      }),
    );
    expect(getOrderWithNumbers()).toEqual([
      { id: "t-2", num: "1" },
      { id: "t-3", num: "2" },
      { id: "t-1", num: "3" },
    ]);

    // 后端报错时乐观顺序回滚并提示错误
    vi.mocked(reorderTodosAction).mockResolvedValueOnce({
      ok: false,
      code: "UNKNOWN",
      message: "保存排序失败",
    });

    const handle2 = screen.getByRole("button", { name: "拖动排序 任务乙" });
    const row2After = container.querySelector('tr[data-todo-row="t-2"]') as HTMLElement;
    const row3After = container.querySelector('tr[data-todo-row="t-3"]') as HTMLElement;
    const row1After = container.querySelector('tr[data-todo-row="t-1"]') as HTMLElement;
    vi.spyOn(row2After, "getBoundingClientRect").mockImplementation(() => rectFor(0));
    vi.spyOn(row3After, "getBoundingClientRect").mockImplementation(() => rectFor(40));
    vi.spyOn(row1After, "getBoundingClientRect").mockImplementation(() => rectFor(80));

    await act(async () => {
      dispatchPointer(handle2, "pointerdown", {
        clientX: 120,
        clientY: 20,
        pointerId: 12,
      });
      dispatchPointer(document, "pointermove", {
        clientX: 120,
        clientY: 26,
        pointerId: 12,
      });
    });
    await act(async () => {
      dispatchPointer(document, "pointermove", {
        clientX: 120,
        clientY: 100,
        pointerId: 12,
      });
    });
    await act(async () => {
      dispatchPointer(document, "pointerup", {
        clientX: 120,
        clientY: 100,
        pointerId: 12,
      });
    });

    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith("保存排序失败"),
    );
    await waitFor(() =>
      expect(getOrderWithNumbers()).toEqual([
        { id: "t-2", num: "1" },
        { id: "t-3", num: "2" },
        { id: "t-1", num: "3" },
      ]),
    );

    // 搜索筛选激活时禁用拖拽手柄
    await user.type(screen.getByPlaceholderText("搜索待办…"), "任务");
    expect(
      screen.getByRole("button", { name: "拖动排序 任务乙" }),
    ).toBeDisabled();
  });

  it("toggles hiding weekends in month and week calendar views, persists preference in localStorage, and jumps quick-new on weekend to next workday", async () => {
    const user = userEvent.setup();
    const firstMount = render(
      <TodosWorkspace
        initialTodayYmd={TODAY_YMD}
        initialTodos={sampleTodos()}
      />,
    );

    const hideButton = screen.getByRole("button", { name: "隐藏周末" });
    expect(hideButton).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("周六")).toBeVisible();
    expect(screen.getByText("周日")).toBeVisible();
    expect(
      firstMount.container.querySelector('[data-day-cell="2026-12-05"]'),
    ).toBeInTheDocument();
    expect(
      firstMount.container.querySelector('[data-day-cell="2026-12-06"]'),
    ).toBeInTheDocument();

    // 开启「隐藏周末」：月视图仅剩周一至周五，周六周日格子隐藏且持久化到 localStorage
    await user.click(hideButton);
    expect(hideButton).toHaveAttribute("aria-pressed", "true");
    expect(window.localStorage.getItem("sd-panorama.todos.hide-weekends")).toBe(
      "1",
    );
    expect(screen.queryByText("周六")).not.toBeInTheDocument();
    expect(screen.queryByText("周日")).not.toBeInTheDocument();
    expect(
      firstMount.container.querySelector('[data-day-cell="2026-12-05"]'),
    ).not.toBeInTheDocument();
    expect(
      firstMount.container.querySelector('[data-day-cell="2026-12-06"]'),
    ).not.toBeInTheDocument();
    expect(
      firstMount.container.querySelector('[data-day-cell="2026-12-07"]'),
    ).toBeInTheDocument();
    expect(
      firstMount.container.querySelectorAll("[data-day-cell]"),
    ).toHaveLength(25);

    // 切换到周视图：仅展示周一至周五，且周期标题截断至 12月4日
    await user.click(screen.getByRole("button", { name: "周" }));
    expect(
      screen.getByRole("heading", { name: "2026年 11月30日 – 12月4日" }),
    ).toBeVisible();
    expect(
      firstMount.container.querySelectorAll("[data-week-col]"),
    ).toHaveLength(5);
    expect(
      firstMount.container.querySelector('[data-week-col="2026-12-05"]'),
    ).not.toBeInTheDocument();

    // 今天是周日（2026-12-06）且隐藏周末时点击顶栏「新建」：自动定位到下周一（2026-12-07）并轻提示
    await user.click(screen.getByRole("button", { name: "新建" }));
    const mondayCol = firstMount.container.querySelector(
      '[data-week-col="2026-12-07"]',
    ) as HTMLElement;
    expect(
      within(mondayCol).getByLabelText("新建待办内容"),
    ).toHaveFocus();
    expect(toast.info).toHaveBeenCalledWith(
      "当前已隐藏周末，已定位到下个工作日（12月7日）",
    );

    // 重新挂载时仍从 localStorage 读取隐藏周末偏好
    firstMount.unmount();
    const secondMount = render(
      <TodosWorkspace
        initialTodayYmd={TODAY_YMD}
        initialTodos={sampleTodos()}
      />,
    );
    const restoredButton = screen.getByRole("button", { name: "隐藏周末" });
    expect(restoredButton).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText("周六")).not.toBeInTheDocument();

    // 取消隐藏后恢复 7 列展示
    await user.click(restoredButton);
    expect(restoredButton).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByText("周六")).toBeVisible();
    expect(screen.getByText("周日")).toBeVisible();
    expect(
      secondMount.container.querySelectorAll("[data-day-cell]"),
    ).toHaveLength(35);
  });

  it("renders rich title runs in active state and strips colors when completed", async () => {
    const user = userEvent.setup();
    render(
      <TodosWorkspace
        initialTodayYmd={TODAY_YMD}
        initialTodos={[
          makeTodo({
            id: "todo-rich-active",
            title: "加粗红字黄底",
            titleRuns: [
              { text: "加粗", bold: true },
              { text: "红字", color: "red" },
              { text: "黄底", bg: "yellow" },
            ],
            status: "IN_PROGRESS",
            dueDate: TODAY_YMD,
          }),
          makeTodo({
            id: "todo-rich-done",
            title: "已完成富文本",
            titleRuns: [
              { text: "已完成", bold: true, color: "blue", bg: "green" },
              { text: "富文本" },
            ],
            status: "COMPLETED",
            dueDate: TODAY_YMD,
            completedAt: "2026-12-06T03:00:00.000Z",
          }),
        ]}
      />,
    );

    const boldSpan = screen.getByText("加粗");
    expect(boldSpan).toHaveClass("font-bold");
    expect(screen.getByText("红字")).toHaveAttribute("data-todo-color", "red");
    expect(screen.getByText("黄底")).toHaveAttribute("data-todo-bg", "yellow");

    await user.click(screen.getByRole("tab", { name: "列表" }));
    const doneBoldSpan = screen.getByText("已完成");
    expect(doneBoldSpan).toHaveClass("font-bold");
    expect(doneBoldSpan).not.toHaveAttribute("data-todo-color");
    expect(doneBoldSpan).not.toHaveAttribute("data-todo-bg");
  });

  it("supports project filtering, project grouping, timeline links, Day X badges, and past-date editing for bound todos", async () => {
    const user = userEvent.setup();
    const projectOptions: TodoProjectOption[] = [
      {
        id: "proj-1",
        code: "SD-2027-018",
        name: "药代动力学研究",
        day0Date: "2026-12-11",
      },
    ];
    const boundTodo = makeTodo({
      id: "todo-bound-1",
      title: "动物检疫入组",
      dueDate: TODAY_YMD,
      rolledFrom: "2026-12-04",
      projectId: "proj-1",
      projectCode: "SD-2027-018",
      projectName: "药代动力学研究",
      projectDay0Date: "2026-12-11",
      timelineRow: 0,
    });
    const boundTodoDay0 = makeTodo({
      id: "todo-bound-2",
      title: "首次给药采样",
      dueDate: "2026-12-11",
      projectId: "proj-1",
      projectCode: "SD-2027-018",
      projectName: "药代动力学研究",
      projectDay0Date: "2026-12-11",
      timelineRow: 0,
    });
    const personalTodo = makeTodo({
      id: "todo-personal-1",
      title: "整理个人报销票据",
      dueDate: TODAY_YMD,
    });

    render(
      <TodosWorkspace
        initialTodayYmd={TODAY_YMD}
        initialTodos={[boundTodo, boundTodoDay0, personalTodo]}
        initialProjectOptions={projectOptions}
      />,
    );

    // 切换到列表视图并检查项目徽章、Timeline 链接、Day X 徽章与不顺延标记（不显示顺延图标）
    await user.click(screen.getByRole("tab", { name: "列表" }));
    const boundRow = document.querySelector(
      'tr[data-todo-row="todo-bound-1"]',
    ) as HTMLElement;
    const timelineLink = within(boundRow).getByRole("link", {
      name: "SD-2027-018",
    });
    expect(timelineLink).toHaveAttribute(
      "href",
      "/projects/proj-1/timeline?date=2026-12-06&todoId=todo-bound-1",
    );
    expect(within(boundRow).getByText("Day -5")).toBeVisible();
    const noRollBadge = within(boundRow).getByText("不顺延");
    expect(noRollBadge).toBeVisible();
    expect(noRollBadge).toHaveAttribute(
      "title",
      "已绑定项目排期，过 0 点不会自动顺延",
    );
    expect(
      within(boundRow).queryByTitle(/已顺延至/),
    ).not.toBeInTheDocument();

    const day0Row = document.querySelector(
      'tr[data-todo-row="todo-bound-2"]',
    ) as HTMLElement;
    expect(within(day0Row).getByText("Day 0")).toBeVisible();

    // 按日期分组标题不展示右侧数量
    const todayHeader = screen
      .getByText("今天 · 12月6日 周日")
      .closest("div.border-b") as HTMLElement;
    expect(within(todayHeader).queryByText("2")).not.toBeInTheDocument();

    // 按项目分组：展示项目标题 + 进入 Timeline 图标链接（无文本箭头与数量）+ 个人待办分组，且禁用拖拽排序
    await user.click(screen.getByRole("button", { name: "按项目" }));
    const projectTitle = screen.getByText("SD-2027-018 · 药代动力学研究", {
      selector: "span",
    });
    expect(projectTitle).toBeVisible();
    const projectHeader = projectTitle.closest("div.border-b") as HTMLElement;
    expect(within(projectHeader).queryByText("2")).not.toBeInTheDocument();
    const enterTimelineLink = screen.getByRole("link", {
      name: "进入 Timeline",
    });
    expect(enterTimelineLink).toHaveAttribute(
      "href",
      "/projects/proj-1/timeline",
    );
    expect(enterTimelineLink.textContent).toBe("进入 Timeline");
    expect(enterTimelineLink.querySelectorAll("svg")).toHaveLength(2);
    expect(screen.getByText("个人待办（未绑定项目）")).toBeVisible();
    expect(
      screen.getByRole("button", { name: "拖动排序 动物检疫入组" }),
    ).toBeDisabled();

    // 顶栏按项目筛选：仅看 SD-2027-018
    await user.click(screen.getByRole("combobox", { name: "按项目筛选" }));
    await user.click(
      screen.getByRole("option", { name: "SD-2027-018 · 药代动力学研究" }),
    );
    expect(screen.getByText("动物检疫入组")).toBeVisible();
    expect(screen.queryByText("整理个人报销票据")).not.toBeInTheDocument();

    // 顶栏按项目筛选：仅个人待办
    await user.click(screen.getByRole("combobox", { name: "按项目筛选" }));
    await user.click(screen.getByRole("option", { name: "仅个人待办" }));
    expect(screen.getByText("整理个人报销票据")).toBeVisible();
    expect(screen.queryByText("动物检疫入组")).not.toBeInTheDocument();

    // 重置筛选
    await user.click(screen.getByRole("button", { name: "重置" }));
    expect(screen.getByText("动物检疫入组")).toBeVisible();
    expect(screen.getByText("整理个人报销票据")).toBeVisible();

    // 当日抽屉展示 [projectCode] Timeline 链接与 Day X 徽章
    await user.click(screen.getByRole("tab", { name: "日历" }));
    await user.click(
      screen.getByRole("button", { name: `查看 ${TODAY_YMD} 当日任务` }),
    );
    const daySheet = screen.getByRole("dialog");
    expect(
      within(daySheet).getByRole("link", { name: "SD-2027-018" }),
    ).toHaveAttribute(
      "href",
      "/projects/proj-1/timeline?date=2026-12-06&todoId=todo-bound-1",
    );
    expect(within(daySheet).getByText("Day -5")).toBeVisible();
    expect(within(daySheet).getByText("不顺延")).toHaveAttribute(
      "title",
      "已绑定项目排期，过 0 点不会自动顺延",
    );

    // 编辑已绑定项目的进行中待办，改为过去日期（2026-12-01）应允许保存且不弹限制提示
    vi.mocked(updateTodoAction).mockResolvedValueOnce({
      ok: true,
      data: {
        todo: {
          ...boundTodo,
          dueDate: "2026-12-01",
        },
        autoRolledTo: null,
      },
    });
    await user.click(within(daySheet).getByText("动物检疫入组"));
    const editSheet = screen.getByRole("dialog", { name: "编辑待办" });
    expect(
      within(editSheet).getByText("已绑定项目排期，过 0 点不会自动顺延"),
    ).toBeVisible();
    const dateInput = within(editSheet).getByLabelText("日期");
    expect(dateInput).not.toHaveAttribute("min");
    fireEvent.change(dateInput, { target: { value: "2026-12-01" } });
    await user.click(within(editSheet).getByRole("button", { name: "保存" }));

    await waitFor(() =>
      expect(updateTodoAction).toHaveBeenCalledWith({
        id: "todo-bound-1",
        title: "动物检疫入组",
        titleRuns: null,
        dueDate: "2026-12-01",
        priority: null,
        notes: null,
      }),
    );
    expect(toast.info).not.toHaveBeenCalledWith("未完成任务不能排到今天之前");
    expect(toast.success).toHaveBeenCalledWith("已保存修改");

    // 列表快捷新建选择项目后允许过去日期并传递 projectId
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("tab", { name: "列表" }));
    vi.mocked(createTodoAction).mockResolvedValueOnce({
      ok: true,
      data: makeTodo({
        id: "todo-bound-past",
        title: "适应性饲养",
        dueDate: "2026-12-01",
        projectId: "proj-1",
        projectCode: "SD-2027-018",
        projectName: "药代动力学研究",
        projectDay0Date: "2026-12-11",
        timelineRow: 0,
      }),
    });
    await user.click(
      screen.getByRole("combobox", { name: "快捷新建所属项目" }),
    );
    await user.click(
      screen.getByRole("option", { name: "SD-2027-018 · 药代动力学研究" }),
    );
    const quickDateInput = screen.getByLabelText("快捷新建日期");
    expect(quickDateInput).not.toHaveAttribute("min");
    fireEvent.change(quickDateInput, { target: { value: "2026-12-01" } });
    await user.type(screen.getByLabelText("快捷新建待办"), "适应性饲养");
    await user.click(screen.getByRole("button", { name: "添加" }));

    await waitFor(() =>
      expect(createTodoAction).toHaveBeenCalledWith({
        title: "适应性饲养",
        priority: null,
        dueDate: "2026-12-01",
        projectId: "proj-1",
      }),
    );
  });
});
