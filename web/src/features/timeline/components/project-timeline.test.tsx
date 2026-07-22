import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  updateNodeAction,
  type UpdateNodeActionResult,
} from "@/features/timeline/actions";
import type { ProjectTimelineView } from "@/features/projects/server/project-queries";
import { ProjectTimeline } from "./project-timeline";

vi.mock("@/features/timeline/actions", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/features/timeline/actions")
  >();
  return { ...actual, updateNodeAction: vi.fn() };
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

    expect(screen.getByTestId("project-timeline-grid")).toHaveClass(
      "min-w-[1180px]",
      "grid-cols-[240px_minmax(960px,1fr)]",
    );
    expect(screen.getByTestId("project-cell-project-a")).toHaveClass("h-36");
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
  });
});
