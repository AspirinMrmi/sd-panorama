import { revalidatePath } from "next/cache";
import { requireUser, type Actor } from "@/lib/authorization";
import {
  createTodo,
  deleteTodo,
  reorderTodos,
  TodoQueryError,
  updateTodo,
} from "./todo-queries";
import {
  createTodoAction,
  deleteTodoAction,
  reorderTodosAction,
  rescheduleTodoAction,
  toggleTodoStatusAction,
  updateTodoAction,
} from "./todo-actions";
import type { TodoView } from "../todo-domain";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/authorization", () => ({ requireUser: vi.fn() }));
vi.mock("./todo-queries", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./todo-queries")>();
  return {
    ...actual,
    createTodo: vi.fn(),
    updateTodo: vi.fn(),
    deleteTodo: vi.fn(),
    reorderTodos: vi.fn(),
  };
});

const actor: Actor = { id: "user-1", role: "MEMBER", teamId: "team-1" };

const sampleTodo: TodoView = {
  id: "todo-1",
  title: "测试待办",
  titleRuns: null,
  notes: null,
  status: "IN_PROGRESS",
  priority: "MEDIUM",
  dueDate: "2026-12-06",
  rolledFrom: null,
  completedAt: null,
  sortOrder: null,
  projectId: null,
  projectCode: null,
  projectName: null,
  projectDay0Date: null,
  timelineRow: null,
  createdAt: "2026-12-06T01:00:00.000Z",
};

describe("todo-actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireUser).mockResolvedValue(actor);
    vi.mocked(createTodo).mockResolvedValue(sampleTodo);
    vi.mocked(updateTodo).mockResolvedValue({
      todo: sampleTodo,
      autoRolledTo: null,
    });
    vi.mocked(deleteTodo).mockResolvedValue(undefined);
    vi.mocked(reorderTodos).mockResolvedValue(undefined);
  });

  it("returns UNAUTHENTICATED for all actions when not logged in", async () => {
    vi.mocked(requireUser).mockRejectedValue({ code: "UNAUTHENTICATED" });

    await expect(createTodoAction({ title: "x" })).resolves.toMatchObject({
      ok: false,
      code: "UNAUTHENTICATED",
    });
    await expect(
      updateTodoAction({ id: "todo-1", title: "x" }),
    ).resolves.toMatchObject({
      ok: false,
      code: "UNAUTHENTICATED",
    });
    await expect(
      toggleTodoStatusAction({ id: "todo-1", status: "COMPLETED" }),
    ).resolves.toMatchObject({
      ok: false,
      code: "UNAUTHENTICATED",
    });
    await expect(
      rescheduleTodoAction({ id: "todo-1", dueDate: "2026-12-07" }),
    ).resolves.toMatchObject({
      ok: false,
      code: "UNAUTHENTICATED",
    });
    await expect(deleteTodoAction("todo-1")).resolves.toMatchObject({
      ok: false,
      code: "UNAUTHENTICATED",
    });
    await expect(
      reorderTodosAction({ orderedIds: ["todo-1"] }),
    ).resolves.toMatchObject({
      ok: false,
      code: "UNAUTHENTICATED",
    });

    expect(createTodo).not.toHaveBeenCalled();
    expect(updateTodo).not.toHaveBeenCalled();
    expect(deleteTodo).not.toHaveBeenCalled();
    expect(reorderTodos).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("does not misclassify an unexpected requireUser error as UNAUTHENTICATED", async () => {
    vi.mocked(requireUser).mockRejectedValueOnce(new Error("db offline"));

    await expect(createTodoAction({ title: "x" })).resolves.toMatchObject({
      ok: false,
      code: "UNKNOWN",
    });
  });

  it("validates inputs and normalizes blank notes before calling queries", async () => {
    await expect(createTodoAction({ title: "  " })).resolves.toEqual({
      ok: false,
      code: "VALIDATION",
      message: "待办内容不能为空",
    });
    await expect(
      createTodoAction({ title: "ok", dueDate: "2026-02-30" }),
    ).resolves.toEqual({
      ok: false,
      code: "VALIDATION",
      message: "日期格式无效",
    });
    await expect(deleteTodoAction("  ")).resolves.toMatchObject({
      ok: false,
      code: "VALIDATION",
    });

    const created = await createTodoAction({
      title: "  提交测试  ",
      notes: "   ",
      priority: "HIGH",
      dueDate: "2026-12-06",
    });

    expect(created).toEqual({ ok: true, data: sampleTodo });
    expect(createTodo).toHaveBeenCalledWith(actor, {
      title: "提交测试",
      notes: null,
      priority: "HIGH",
      dueDate: "2026-12-06",
    });
    expect(revalidatePath).toHaveBeenCalledWith("/todos");
  });

  it("runs update, toggle, reschedule, and delete actions and tolerates revalidatePath failure", async () => {
    vi.mocked(revalidatePath).mockImplementationOnce(() => {
      throw new Error("static store missing");
    });

    await expect(
      updateTodoAction({ id: "todo-1", title: "新标题", notes: "补充" }),
    ).resolves.toEqual({
      ok: true,
      data: { todo: sampleTodo, autoRolledTo: null },
    });
    expect(updateTodo).toHaveBeenCalledWith(actor, {
      id: "todo-1",
      title: "新标题",
      notes: "补充",
    });

    await expect(
      toggleTodoStatusAction({ id: "todo-1", status: "COMPLETED" }),
    ).resolves.toEqual({
      ok: true,
      data: { todo: sampleTodo, autoRolledTo: null },
    });
    expect(updateTodo).toHaveBeenCalledWith(actor, {
      id: "todo-1",
      status: "COMPLETED",
    });

    await expect(
      rescheduleTodoAction({ id: "todo-1", dueDate: null }),
    ).resolves.toEqual({
      ok: true,
      data: { todo: sampleTodo, autoRolledTo: null },
    });
    expect(updateTodo).toHaveBeenCalledWith(actor, {
      id: "todo-1",
      dueDate: null,
    });

    await expect(deleteTodoAction("todo-1")).resolves.toEqual({
      ok: true,
      data: undefined,
    });
    expect(deleteTodo).toHaveBeenCalledWith(actor, "todo-1");
    expect(revalidatePath).toHaveBeenCalledTimes(5);
    expect(revalidatePath).toHaveBeenCalledWith("/todos");
    expect(revalidatePath).toHaveBeenCalledWith(
      "/projects/[id]/timeline",
      "page",
    );
  });

  it("maps TodoQueryError codes and unexpected errors cleanly", async () => {
    vi.mocked(createTodo).mockRejectedValueOnce(
      new TodoQueryError("PAST_DATE_NOT_ALLOWED"),
    );
    await expect(
      createTodoAction({ title: "昨日任务", dueDate: "2026-12-05" }),
    ).resolves.toEqual({
      ok: false,
      code: "PAST_DATE_NOT_ALLOWED",
      message: "未完成任务不能排到今天之前",
    });

    vi.mocked(deleteTodo).mockRejectedValueOnce(
      new TodoQueryError("TODO_NOT_FOUND"),
    );
    await expect(deleteTodoAction("missing")).resolves.toEqual({
      ok: false,
      code: "TODO_NOT_FOUND",
      message: "待办事项不存在或已被删除",
    });

    vi.mocked(createTodo).mockRejectedValueOnce(
      new TodoQueryError("PROJECT_NOT_FOUND"),
    );
    await expect(
      createTodoAction({ title: "绑定失败", projectId: "proj-other" }),
    ).resolves.toEqual({
      ok: false,
      code: "PROJECT_NOT_FOUND",
      message: "关联项目不存在或无权绑定",
    });

    vi.mocked(updateTodo).mockRejectedValueOnce(new Error("connection lost"));
    await expect(
      updateTodoAction({ id: "todo-1", title: "ok" }),
    ).resolves.toMatchObject({
      ok: false,
      code: "UNKNOWN",
    });

    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("validates, executes, and maps errors for reorderTodosAction", async () => {
    await expect(
      reorderTodosAction({ orderedIds: [] }),
    ).resolves.toMatchObject({
      ok: false,
      code: "VALIDATION",
    });
    await expect(
      reorderTodosAction({ orderedIds: ["t1", "t1"] }),
    ).resolves.toEqual({
      ok: false,
      code: "VALIDATION",
      message: "排序列表包含重复 ID",
    });
    expect(reorderTodos).not.toHaveBeenCalled();

    await expect(
      reorderTodosAction({ orderedIds: ["t2", "t1"] }),
    ).resolves.toEqual({
      ok: true,
      data: undefined,
    });
    expect(reorderTodos).toHaveBeenCalledWith(actor, ["t2", "t1"]);
    expect(revalidatePath).toHaveBeenCalledWith("/todos");

    vi.mocked(reorderTodos).mockRejectedValueOnce(
      new TodoQueryError("TODO_NOT_FOUND"),
    );
    await expect(
      reorderTodosAction({ orderedIds: ["t1"] }),
    ).resolves.toEqual({
      ok: false,
      code: "TODO_NOT_FOUND",
      message: "待办事项不存在或已被删除",
    });
  });

  it("validates and normalizes titleRuns in updateTodoAction", async () => {
    await expect(
      updateTodoAction({
        id: "todo-1",
        titleRuns: [
          { text: "  重要", bold: true, color: "red" },
          { text: "任务  ", bg: "yellow" },
        ],
      }),
    ).resolves.toEqual({
      ok: true,
      data: { todo: sampleTodo, autoRolledTo: null },
    });
    expect(updateTodo).toHaveBeenCalledWith(actor, {
      id: "todo-1",
      title: "重要任务",
      titleRuns: [
        { text: "重要", bold: true, color: "red" },
        { text: "任务", bg: "yellow" },
      ],
    });

    await expect(
      updateTodoAction({
        id: "todo-1",
        titleRuns: [{ text: "  无样式文本  ", bold: false }],
      }),
    ).resolves.toEqual({
      ok: true,
      data: { todo: sampleTodo, autoRolledTo: null },
    });
    expect(updateTodo).toHaveBeenLastCalledWith(actor, {
      id: "todo-1",
      title: "无样式文本",
      titleRuns: null,
    });

    await expect(
      updateTodoAction({
        id: "todo-1",
        titleRuns: [{ text: "x", color: "neon-pink" }],
      }),
    ).resolves.toMatchObject({ ok: false, code: "VALIDATION" });

    await expect(
      updateTodoAction({
        id: "todo-1",
        titleRuns: [{ text: "   \n  ", bold: true }],
      }),
    ).resolves.toMatchObject({
      ok: false,
      code: "VALIDATION",
      message: "待办内容不能为空",
    });

    await expect(
      updateTodoAction({
        id: "todo-1",
        titleRuns: [{ text: "字".repeat(81), bold: true }],
      }),
    ).resolves.toMatchObject({
      ok: false,
      code: "VALIDATION",
      message: "待办内容不超过 80 个字",
    });
  });

  it("forwards projectId/timelineRow and revalidates project timeline path for bound todos", async () => {
    const boundTodo: TodoView = {
      ...sampleTodo,
      projectId: "proj-1",
      projectCode: "SD-2027-018",
      projectName: "双抗研究",
      projectDay0Date: "2026-12-14",
      timelineRow: 2,
    };
    vi.mocked(createTodo).mockResolvedValueOnce(boundTodo);
    vi.mocked(updateTodo).mockResolvedValueOnce({
      todo: boundTodo,
      autoRolledTo: null,
    });

    await expect(
      createTodoAction({
        title: "首次给药",
        dueDate: "2026-12-14",
        projectId: "proj-1",
        timelineRow: 2,
      }),
    ).resolves.toEqual({ ok: true, data: boundTodo });
    expect(createTodo).toHaveBeenCalledWith(actor, {
      title: "首次给药",
      dueDate: "2026-12-14",
      projectId: "proj-1",
      timelineRow: 2,
    });
    expect(revalidatePath).toHaveBeenCalledWith("/todos");
    expect(revalidatePath).toHaveBeenCalledWith("/projects/proj-1/timeline");

    vi.mocked(revalidatePath).mockClear();
    await expect(
      toggleTodoStatusAction({ id: "todo-1", status: "COMPLETED" }),
    ).resolves.toEqual({
      ok: true,
      data: { todo: boundTodo, autoRolledTo: null },
    });
    expect(revalidatePath).toHaveBeenCalledWith("/todos");
    expect(revalidatePath).toHaveBeenCalledWith("/projects/proj-1/timeline");

    await expect(
      createTodoAction({ title: "无效行号", timelineRow: 10 }),
    ).resolves.toMatchObject({ ok: false, code: "VALIDATION" });
  });
});
