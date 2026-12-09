import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  updateNodeAction,
  type UpdateNodeActionResult,
} from "@/features/timeline/actions";
import { completeProjectAction } from "@/features/projects/complete-actions";
import { redirectToLogin } from "@/features/auth/client/redirect-to-login";
import { reorderProjectNodesAction } from "@/features/projects/manage-actions";
import type { ProjectTimelineView } from "@/features/projects/server/project-queries";
import {
  DEFAULT_PROJECT_COLUMN_WIDTH,
  MAX_PROJECT_COLUMN_WIDTH,
  MIN_PROJECT_COLUMN_WIDTH,
  PROJECT_COLUMN_WIDTH_STORAGE_KEY,
  ProjectTimeline,
} from "./project-timeline";

vi.mock("@/features/timeline/actions", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/features/timeline/actions")
  >();
  return { ...actual, updateNodeAction: vi.fn() };
});

vi.mock("@/features/projects/manage-actions", () => ({
  addProjectNodeAction: vi.fn(),
  updateProjectNodeAction: vi.fn(),
  deleteProjectNodeAction: vi.fn(),
  reorderProjectNodesAction: vi.fn(),
  updateProjectMetadataAction: vi.fn(),
}));

const router = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/features/projects/complete-actions", () => ({
  completeProjectAction: vi.fn(),
}));
vi.mock("@/features/projects/components/completion-celebration", () => ({
  CompletionCelebration: () => <div role="status">项目已完成</div>,
}));
vi.mock("@/features/auth/client/redirect-to-login", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/features/auth/client/redirect-to-login")
  >();
  return { ...actual, redirectToLogin: vi.fn() };
});

function deferredAction() {
  let resolve!: (result: UpdateNodeActionResult) => void;
  const promise = new Promise<UpdateNodeActionResult>((done) => {
    resolve = done;
  });
  vi.mocked(updateNodeAction).mockReturnValueOnce(promise);
  return { resolve };
}

const projectA: ProjectTimelineView = {
  id: "project-a",
  code: "BCT-26071",
  name: "抗体项目",
  customer: "启明生物",
  description: "抗体药物开发支持",
  owner: { id: "member-1", name: "林悦" },
  version: 3,
  updatedAt: "2026-07-22T02:24:00.000Z",
  nodes: [
    {
      id: "node-a-1",
      name: "需求确认",
      sortOrder: 100,
      status: "COMPLETED",
      responsibleUserId: "member-1",
      responsibleUserName: "林悦",
      responsibleParty: null,
      requiresSdFollowUp: false,
      contextOnly: false,
      plannedCompletedAt: "2026-07-07T16:00:00.000Z",
      actualCompletedAt: "2026-07-08T01:30:00.000Z",
    },
    {
      id: "node-a-2",
      name: "方案评审",
      sortOrder: 200,
      status: "COMPLETED",
      responsibleUserId: "member-1",
      responsibleUserName: "林悦",
      responsibleParty: null,
      requiresSdFollowUp: false,
      contextOnly: false,
      plannedCompletedAt: "2026-07-12T16:00:00.000Z",
      actualCompletedAt: "2026-07-13T03:00:00.000Z",
    },
    {
      id: "node-a-3",
      name: "报价确认",
      sortOrder: 300,
      status: "IN_PROGRESS",
      responsibleUserId: "member-2",
      responsibleUserName: "陈序",
      responsibleParty: null,
      requiresSdFollowUp: true,
      contextOnly: false,
      plannedCompletedAt: "2026-07-25T02:00:00.000Z",
      actualCompletedAt: null,
    },
    {
      id: "node-a-4",
      name: "内部交接",
      sortOrder: 400,
      status: "NOT_STARTED",
      responsibleUserId: null,
      responsibleUserName: null,
      responsibleParty: "项目管理部",
      requiresSdFollowUp: false,
      contextOnly: true,
      plannedCompletedAt: null,
      actualCompletedAt: null,
    },
  ],
};

const projectB: ProjectTimelineView = {
  id: "project-b",
  code: "BCT-26065",
  name: "小鼠模型",
  customer: "华成制药",
  description: "",
  owner: { id: "member-1", name: "林悦" },
  version: 1,
  updatedAt: "2026-07-21T08:40:00.000Z",
  nodes: [
    {
      id: "node-b-1",
      name: "项目接收",
      sortOrder: 100,
      status: "BLOCKED",
      responsibleUserId: "member-1",
      responsibleUserName: "林悦",
      responsibleParty: null,
      requiresSdFollowUp: false,
      contextOnly: false,
      plannedCompletedAt: "2026-07-18T09:00:00.000Z",
      actualCompletedAt: null,
    },
  ],
};

describe("ProjectTimeline", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it("renders the complete node chain for every active project", () => {
    render(<ProjectTimeline actorId="member-1" projects={[projectA, projectB]} />);

    expect(screen.getByText("BCT-26071 抗体项目")).toBeInTheDocument();
    expect(screen.getByText("需求确认")).toBeInTheDocument();
    expect(screen.getByText("方案评审")).toBeInTheDocument();
    expect(screen.getByText("报价确认")).toBeInTheDocument();
    expect(screen.getByText("内部交接")).toBeInTheDocument();
    expect(screen.getByText("BCT-26065 小鼠模型")).toBeInTheDocument();
    expect(screen.getByText("项目接收")).toBeInTheDocument();
  });

  it("renders a Timeline link directly below each project name above customer metadata", () => {
    render(<ProjectTimeline actorId="member-1" projects={[projectA, projectB]} />);

    const cellA = screen.getByTestId("project-cell-project-a");
    const nameBtn = within(cellA).getByRole("button", {
      name: "打开项目详情：BCT-26071 抗体项目",
    });
    const timelineLinkA = within(cellA).getByRole("link", { name: "Timeline" });
    const customerText = within(cellA).getByText("客户：启明生物");

    expect(timelineLinkA).toHaveAttribute("href", "/projects/project-a/timeline");
    expect(
      nameBtn.compareDocumentPosition(timelineLinkA) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      timelineLinkA.compareDocumentPosition(customerText) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    const cellB = screen.getByTestId("project-cell-project-b");
    expect(within(cellB).getByRole("link", { name: "Timeline" })).toHaveAttribute(
      "href",
      "/projects/project-b/timeline",
    );
  });

  it("opens the integrated project drawer from the real project name", async () => {
    const user = userEvent.setup();
    render(
      <ProjectTimeline
        actorId="member-1"
        projects={[projectA]}
        members={[
          { id: "member-1", name: "林悦" },
          { id: "member-2", name: "陈序" },
        ]}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "打开项目详情：BCT-26071 抗体项目" }),
    );

    expect(screen.getByRole("dialog", { name: "抗体项目" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "项目资料" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "节点设置" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "操作记录" })).toBeVisible();
  });

  it("shows actual dates for completed nodes and planned dates otherwise", () => {
    render(<ProjectTimeline actorId="member-1" projects={[projectA]} />);

    expect(screen.getByText("实际 2026-07-08")).toBeInTheDocument();
    expect(screen.getByText("计划 2026-07-25")).toBeInTheDocument();
    expect(screen.getByText("未排期")).toBeInTheDocument();
  });

  it("distinguishes follow-up responsibility and context-only nodes", () => {
    render(<ProjectTimeline actorId="member-1" projects={[projectA]} />);

    const followUpNode = screen.getByTestId("timeline-node-node-a-3");
    expect(within(followUpNode).getByText("陈序负责 · SD 跟进")).toBeVisible();
    expect(followUpNode).toHaveClass("ring-1", "ring-blue-300");
    expect(screen.getByTestId("timeline-node-node-a-4")).toHaveClass("opacity-55");
  });

  it("uses the stable desktop panorama dimensions", () => {
    render(<ProjectTimeline actorId="member-1" projects={[projectA]} />);

    expect(screen.getByTestId("project-timeline-grid")).toHaveStyle({
      gridTemplateColumns: "240px minmax(0, 1fr)",
    });
    expect(screen.getByTestId("project-cell-project-a")).toHaveClass("h-40");
    expect(screen.getByTestId("timeline-node-node-a-1")).toHaveClass(
      "w-40",
      "shrink-0",
    );
  });

  it("merges all changed nodes and uses the new project version on the next edit", async () => {
    const user = userEvent.setup();
    const firstUpdate = deferredAction();
    render(<ProjectTimeline actorId="member-1" projects={[projectA]} />);
    const currentNode = screen.getByTestId("timeline-node-node-a-3");

    await user.click(
      within(currentNode).getByRole("combobox", { name: "节点状态：进行中" }),
    );
    await user.click(screen.getByRole("option", { name: "已完成" }));

    expect(updateNodeAction).toHaveBeenNthCalledWith(1, {
      projectId: "project-a",
      nodeId: "node-a-3",
      expectedVersion: 3,
      status: "COMPLETED",
    });

    const result = {
      projectVersion: 4,
      changedNodes: [
        {
          id: "node-a-3",
          status: "COMPLETED" as const,
          plannedCompletedAt: new Date("2026-07-25T02:00:00.000Z"),
          actualCompletedAt: new Date("2026-07-22T02:30:00.000Z"),
        },
        {
          id: "node-a-4",
          status: "IN_PROGRESS" as const,
          plannedCompletedAt: null,
          actualCompletedAt: null,
        },
      ],
      shouldPromptProjectCompletion: false,
    };
    firstUpdate.resolve({ ok: true, result });

    await waitFor(() => {
      expect(
        within(currentNode).getByRole("combobox", { name: "节点状态：已完成" }),
      ).toBeVisible();
      expect(
        within(screen.getByTestId("timeline-node-node-a-4")).getByRole(
          "combobox",
          { name: "节点状态：进行中" },
        ),
      ).toBeVisible();
    });
    expect(within(currentNode).getByText("实际 2026-07-22")).toBeVisible();
    expect(currentNode).toHaveClass("ring-1", "ring-blue-300");
    expect(screen.getByTestId("timeline-node-node-a-4")).toHaveClass(
      "opacity-55",
    );

    vi.mocked(updateNodeAction).mockResolvedValueOnce({
      ok: true,
      result: {
        projectVersion: 5,
        changedNodes: [
          {
            id: "node-a-4",
            status: "BLOCKED",
            plannedCompletedAt: null,
            actualCompletedAt: null,
          },
        ],
        shouldPromptProjectCompletion: false,
      },
    });
    const autoAdvancedNode = screen.getByTestId("timeline-node-node-a-4");
    await user.click(
      within(autoAdvancedNode).getByRole("combobox", {
        name: "节点状态：进行中",
      }),
    );
    await user.click(screen.getByRole("option", { name: "阻塞" }));

    expect(updateNodeAction).toHaveBeenNthCalledWith(2, {
      projectId: "project-a",
      nodeId: "node-a-4",
      expectedVersion: 4,
      status: "BLOCKED",
    });
  });

  it("opens management with the latest version after an inline timeline update", async () => {
    const user = userEvent.setup();
    vi.mocked(updateNodeAction).mockResolvedValueOnce({
      ok: true,
      result: {
        projectVersion: 4,
        changedNodes: [
          {
            id: "node-a-3",
            status: "BLOCKED",
            plannedCompletedAt: new Date("2026-07-25T02:00:00.000Z"),
            actualCompletedAt: null,
          },
        ],
        shouldPromptProjectCompletion: false,
      },
    });
    vi.mocked(reorderProjectNodesAction).mockResolvedValueOnce({
      ok: true,
      result: {
        projectVersion: 5,
        nodes: [
          { id: "node-a-1", sortOrder: 100 },
          { id: "node-a-2", sortOrder: 200 },
          { id: "node-a-4", sortOrder: 300 },
          { id: "node-a-3", sortOrder: 400 },
        ],
      },
    });
    render(
      <ProjectTimeline
        actorId="member-1"
        projects={[projectA]}
        members={[
          { id: "member-1", name: "林悦" },
          { id: "member-2", name: "陈序" },
        ]}
      />,
    );

    const timelineNode = screen.getByTestId("timeline-node-node-a-3");
    await user.click(
      within(timelineNode).getByRole("combobox", { name: "节点状态：进行中" }),
    );
    await user.click(screen.getByRole("option", { name: "阻塞" }));
    await waitFor(() =>
      expect(
        within(timelineNode).getByRole("combobox", { name: "节点状态：阻塞" }),
      ).toBeVisible(),
    );

    await user.click(
      screen.getByRole("button", { name: "打开项目详情：BCT-26071 抗体项目" }),
    );
    await user.click(screen.getByRole("tab", { name: "节点设置" }));
    const fourthHandle = screen.getByRole("button", {
      name: "拖动排序：内部交接",
    });
    await user.click(fourthHandle);
    await user.keyboard("{Space}{ArrowUp}{Space}");

    await waitFor(() =>
      expect(reorderProjectNodesAction).toHaveBeenCalledWith({
        projectId: "project-a",
        expectedVersion: 4,
        orderedIds: ["node-a-4", "node-a-1", "node-a-2", "node-a-3"],
      }),
    );
  });

  it("rolls an integrated timeline node back when saving fails", async () => {
    const user = userEvent.setup();
    const pending = deferredAction();
    render(<ProjectTimeline actorId="member-1" projects={[projectB]} />);
    const node = screen.getByTestId("timeline-node-node-b-1");

    await user.click(
      within(node).getByRole("combobox", { name: "节点状态：阻塞" }),
    );
    await user.click(screen.getByRole("option", { name: "进行中" }));

    expect(
      within(node).getByRole("combobox", { name: "节点状态：进行中" }),
    ).toBeVisible();
    expect(within(node).getByTestId("timeline-node-status-icon")).toHaveAttribute(
      "data-status",
      "IN_PROGRESS",
    );

    pending.resolve({
      ok: false,
      code: "SAVE_FAILED",
      message: "保存失败，请重试",
    });

    await waitFor(() =>
      expect(
        within(node).getByRole("combobox", { name: "节点状态：阻塞" }),
      ).toBeVisible(),
    );
    expect(within(node).getByTestId("timeline-node-status-icon")).toHaveAttribute(
      "data-status",
      "BLOCKED",
    );
  });

  it("forwards the final-node completion signal without completing the project", async () => {
    const user = userEvent.setup();
    const onProjectCompletionPrompt = vi.fn();
    const result = {
      projectVersion: 2,
      changedNodes: [
        {
          id: "node-b-1",
          status: "COMPLETED" as const,
          plannedCompletedAt: new Date("2026-07-18T09:00:00.000Z"),
          actualCompletedAt: new Date("2026-07-22T02:30:00.000Z"),
        },
      ],
      shouldPromptProjectCompletion: true,
    };
    vi.mocked(updateNodeAction).mockResolvedValueOnce({ ok: true, result });
    render(
      <ProjectTimeline
        actorId="member-1"
        projects={[projectB]}
        onProjectCompletionPrompt={onProjectCompletionPrompt}
      />,
    );

    const node = screen.getByTestId("timeline-node-node-b-1");
    await user.click(
      within(node).getByRole("combobox", { name: "节点状态：阻塞" }),
    );
    await user.click(screen.getByRole("option", { name: "已完成" }));

    await waitFor(() =>
      expect(onProjectCompletionPrompt).toHaveBeenCalledWith(
        "project-b",
        result,
      ),
    );
    expect(screen.getByTestId("project-timeline-grid")).toHaveAttribute(
      "data-completion-prompt-project-id",
      "project-b",
    );
    expect(
      screen.getByText("所有节点已完成，确认 SD 工作已结束？"),
    ).toBeVisible();
    expect(completeProjectAction).not.toHaveBeenCalled();
  });

  it("can reopen completion after cancelling without reverting completed nodes", async () => {
    const user = userEvent.setup();
    vi.mocked(updateNodeAction).mockResolvedValueOnce({
      ok: true,
      result: {
        projectVersion: 2,
        changedNodes: [
          {
            id: "node-b-1",
            status: "COMPLETED",
            plannedCompletedAt: new Date("2026-07-18T09:00:00.000Z"),
            actualCompletedAt: new Date("2026-07-22T02:30:00.000Z"),
          },
        ],
        shouldPromptProjectCompletion: true,
      },
    });
    vi.mocked(completeProjectAction).mockResolvedValueOnce({
      ok: true,
      result: {
        projectId: "project-b",
        projectVersion: 3,
        status: "COMPLETED",
        completedAt: new Date("2026-07-22T02:31:00.000Z"),
      },
    });
    render(<ProjectTimeline actorId="member-1" projects={[projectB]} />);

    const node = screen.getByTestId("timeline-node-node-b-1");
    await user.click(
      within(node).getByRole("combobox", { name: "节点状态：阻塞" }),
    );
    await user.click(screen.getByRole("option", { name: "已完成" }));
    await user.click(
      screen.getByRole("button", { name: "暂不结束" }),
    );

    expect(completeProjectAction).not.toHaveBeenCalled();
    expect(screen.getByText("BCT-26065 小鼠模型")).toBeVisible();
    expect(
      within(node).getByRole("combobox", { name: "节点状态：已完成" }),
    ).toBeVisible();

    await user.click(screen.getByRole("button", { name: "完成项目" }));
    expect(
      screen.getByText("所有节点已完成，确认 SD 工作已结束？"),
    ).toBeVisible();
    await user.click(screen.getByRole("button", { name: "确认完成" }));

    await waitFor(() =>
      expect(completeProjectAction).toHaveBeenCalledWith({
        projectId: "project-b",
        expectedVersion: 2,
      }),
    );
    expect(completeProjectAction).toHaveBeenCalledTimes(1);
  });

  it("confirms with the latest version, removes the project, refreshes, and celebrates", async () => {
    const user = userEvent.setup();
    const onProjectCompleted = vi.fn();
    vi.mocked(updateNodeAction).mockResolvedValueOnce({
      ok: true,
      result: {
        projectVersion: 2,
        changedNodes: [
          {
            id: "node-b-1",
            status: "COMPLETED",
            plannedCompletedAt: new Date("2026-07-18T09:00:00.000Z"),
            actualCompletedAt: new Date("2026-07-22T02:30:00.000Z"),
          },
        ],
        shouldPromptProjectCompletion: true,
      },
    });
    vi.mocked(completeProjectAction).mockResolvedValueOnce({
      ok: true,
      result: {
        projectId: "project-b",
        projectVersion: 3,
        status: "COMPLETED",
        completedAt: new Date("2026-07-22T02:31:00.000Z"),
      },
    });
    render(
      <ProjectTimeline
        actorId="member-1"
        projects={[projectB]}
        onProjectCompleted={onProjectCompleted}
      />,
    );

    const node = screen.getByTestId("timeline-node-node-b-1");
    await user.click(
      within(node).getByRole("combobox", { name: "节点状态：阻塞" }),
    );
    await user.click(screen.getByRole("option", { name: "已完成" }));
    await user.click(screen.getByRole("button", { name: "确认完成" }));

    await waitFor(() =>
      expect(completeProjectAction).toHaveBeenCalledWith({
        projectId: "project-b",
        expectedVersion: 2,
      }),
    );
    expect(screen.queryByText("BCT-26065 小鼠模型")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("项目已完成");
    expect(onProjectCompleted).toHaveBeenCalledWith("project-b");
    expect(router.refresh).toHaveBeenCalledOnce();
  });

  it("keeps the confirmation open and reusable when the completion action rejects", async () => {
    const user = userEvent.setup();
    vi.mocked(updateNodeAction).mockResolvedValueOnce({
      ok: true,
      result: {
        projectVersion: 2,
        changedNodes: [
          {
            id: "node-b-1",
            status: "COMPLETED",
            plannedCompletedAt: null,
            actualCompletedAt: new Date("2026-07-22T02:30:00.000Z"),
          },
        ],
        shouldPromptProjectCompletion: true,
      },
    });
    vi.mocked(completeProjectAction).mockRejectedValueOnce(
      new Error("network failed"),
    );
    render(<ProjectTimeline actorId="member-1" projects={[projectB]} />);

    const node = screen.getByTestId("timeline-node-node-b-1");
    await user.click(
      within(node).getByRole("combobox", { name: "节点状态：阻塞" }),
    );
    await user.click(screen.getByRole("option", { name: "已完成" }));
    await user.click(screen.getByRole("button", { name: "确认完成" }));

    expect(
      await screen.findByText("操作失败，请重试"),
    ).toBeVisible();
    expect(screen.getByRole("button", { name: "确认完成" })).toBeEnabled();
    expect(screen.getByText("BCT-26065 小鼠模型")).toBeVisible();
  });

  it("redirects to login when completion sees an expired session", async () => {
    const user = userEvent.setup();
    vi.mocked(updateNodeAction).mockResolvedValueOnce({
      ok: true,
      result: {
        projectVersion: 2,
        changedNodes: [
          {
            id: "node-b-1",
            status: "COMPLETED",
            plannedCompletedAt: null,
            actualCompletedAt: new Date("2026-07-22T02:30:00.000Z"),
          },
        ],
        shouldPromptProjectCompletion: true,
      },
    });
    vi.mocked(completeProjectAction).mockResolvedValueOnce({
      ok: false,
      code: "UNAUTHENTICATED",
      message: "登录状态已失效，请重新登录",
    });
    render(<ProjectTimeline actorId="member-1" projects={[projectB]} />);

    const node = screen.getByTestId("timeline-node-node-b-1");
    await user.click(
      within(node).getByRole("combobox", { name: "节点状态：阻塞" }),
    );
    await user.click(screen.getByRole("option", { name: "已完成" }));
    await user.click(screen.getByRole("button", { name: "确认完成" }));

    await waitFor(() => expect(redirectToLogin).toHaveBeenCalledOnce());
    expect(screen.queryByText("登录状态已失效，请重新登录")).not.toBeInTheDocument();
  });

  it("resizes the project column on pointer drag, clamps to bounds, persists width, and restores body styles", () => {
    document.body.style.userSelect = "text";
    document.body.style.cursor = "auto";
    render(<ProjectTimeline actorId="member-1" projects={[projectA]} />);

    const separator = screen.getByRole("separator", { name: "调整项目列宽度" });
    const grid = screen.getByTestId("project-timeline-grid");

    fireEvent.pointerDown(separator, { clientX: 240, button: 0 });
    expect(document.body.style.userSelect).toBe("none");
    expect(document.body.style.cursor).toBe("col-resize");

    fireEvent.pointerMove(window, { clientX: 360 });
    expect(grid).toHaveStyle({ gridTemplateColumns: "360px minmax(0, 1fr)" });
    expect(separator).toHaveAttribute("aria-valuenow", "360");

    fireEvent.pointerMove(window, { clientX: 900 });
    expect(grid).toHaveStyle({
      gridTemplateColumns: `${MAX_PROJECT_COLUMN_WIDTH}px minmax(0, 1fr)`,
    });

    fireEvent.pointerMove(window, { clientX: -100 });
    expect(grid).toHaveStyle({
      gridTemplateColumns: `${MIN_PROJECT_COLUMN_WIDTH}px minmax(0, 1fr)`,
    });

    fireEvent.pointerMove(window, { clientX: 320 });
    fireEvent.pointerUp(window);

    expect(grid).toHaveStyle({ gridTemplateColumns: "320px minmax(0, 1fr)" });
    expect(
      window.localStorage.getItem(PROJECT_COLUMN_WIDTH_STORAGE_KEY),
    ).toBe("320");
    expect(document.body.style.userSelect).toBe("text");
    expect(document.body.style.cursor).toBe("auto");
  });

  it("resets the project column width to default on double-click", () => {
    window.localStorage.setItem(PROJECT_COLUMN_WIDTH_STORAGE_KEY, "380");
    render(<ProjectTimeline actorId="member-1" projects={[projectA]} />);

    const separator = screen.getByRole("separator", { name: "调整项目列宽度" });
    const grid = screen.getByTestId("project-timeline-grid");
    expect(grid).toHaveStyle({ gridTemplateColumns: "380px minmax(0, 1fr)" });

    fireEvent.doubleClick(separator);
    expect(grid).toHaveStyle({
      gridTemplateColumns: `${DEFAULT_PROJECT_COLUMN_WIDTH}px minmax(0, 1fr)`,
    });
    expect(
      window.localStorage.getItem(PROJECT_COLUMN_WIDTH_STORAGE_KEY),
    ).toBe(String(DEFAULT_PROJECT_COLUMN_WIDTH));
  });

  it("adjusts project column width via keyboard navigation", async () => {
    const user = userEvent.setup();
    render(<ProjectTimeline actorId="member-1" projects={[projectA]} />);

    const separator = screen.getByRole("separator", { name: "调整项目列宽度" });
    separator.focus();

    await user.keyboard("{ArrowRight}");
    expect(separator).toHaveAttribute("aria-valuenow", "256");

    await user.keyboard("{ArrowLeft}");
    expect(separator).toHaveAttribute("aria-valuenow", "240");

    await user.keyboard("{End}");
    expect(separator).toHaveAttribute(
      "aria-valuenow",
      String(MAX_PROJECT_COLUMN_WIDTH),
    );

    await user.keyboard("{Home}");
    expect(separator).toHaveAttribute(
      "aria-valuenow",
      String(MIN_PROJECT_COLUMN_WIDTH),
    );
  });

  it("clamps out-of-range persisted column width from localStorage on mount", () => {
    window.localStorage.setItem(PROJECT_COLUMN_WIDTH_STORAGE_KEY, "999");
    render(<ProjectTimeline actorId="member-1" projects={[projectA]} />);

    expect(screen.getByTestId("project-timeline-grid")).toHaveStyle({
      gridTemplateColumns: `${MAX_PROJECT_COLUMN_WIDTH}px minmax(0, 1fr)`,
    });
    expect(
      screen.getByRole("separator", { name: "调整项目列宽度" }),
    ).toHaveAttribute("aria-valuenow", String(MAX_PROJECT_COLUMN_WIDTH));
  });
});
