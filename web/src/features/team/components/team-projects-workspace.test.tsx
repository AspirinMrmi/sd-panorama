import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { updateProjectMetadataAction, deleteProjectNodeAction } from "@/features/projects/manage-actions";
import { updateNodeAction } from "@/features/timeline/actions";
import { completeProjectAction } from "@/features/projects/complete-actions";
import type { ProjectTimelineNodeView } from "@/features/projects/server/project-queries";
import type { TeamProjectGroup, TeamProjectFilters } from "@/features/team/server/team-project-queries";
import { TeamProjectsWorkspace } from "./team-projects-workspace";

const router = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/features/timeline/actions", () => ({ updateNodeAction: vi.fn() }));
vi.mock("@/features/projects/complete-actions", () => ({
  completeProjectAction: vi.fn(),
}));
vi.mock("@/features/projects/components/completion-celebration", () => ({
  CompletionCelebration: () => <div role="status">项目已完成</div>,
}));
vi.mock("@/features/projects/manage-actions", () => ({
  updateProjectMetadataAction: vi.fn(),
  addProjectNodeAction: vi.fn(),
  updateProjectNodeAction: vi.fn(),
  deleteProjectNodeAction: vi.fn(),
  reorderProjectNodesAction: vi.fn(),
}));

const blockedNode: ProjectTimelineNodeView = {
  id: "node-blocked",
  name: "方案确认",
  sortOrder: 100,
  status: "BLOCKED",
  responsibleUserId: "member-1",
  responsibleUserName: "林悦",
  responsibleParty: null,
  requiresSdFollowUp: false,
  contextOnly: false,
  plannedCompletedAt: "2026-07-23T16:00:00.000Z",
  actualCompletedAt: null,
};

const normalNode: ProjectTimelineNodeView = {
  ...blockedNode,
  id: "node-normal",
  name: "项目交接",
  sortOrder: 200,
  status: "IN_PROGRESS",
};

function group(nodes: ProjectTimelineNodeView[] = [blockedNode]): TeamProjectGroup {
  return {
    member: { id: "member-1", name: "林悦" },
    projectCount: 1,
    blockedCount: 1,
    overdueCount: 0,
    exceptionProjectCount: 1,
    projects: [
      {
        id: "project-1",
        code: "SD-001",
        name: "抗体项目",
        customer: "启明生物",
        description: "抗体药物开发支持",
        owner: { id: "member-1", name: "林悦" },
        version: 2,
        updatedAt: "2026-07-22T02:24:00.000Z",
        nodes,
      },
    ],
  };
}

function renderWorkspace(
  filters: TeamProjectFilters,
  initialGroup = group(),
) {
  return render(
    <TeamProjectsWorkspace
      actorId="supervisor-1"
      groups={[initialGroup]}
      members={[initialGroup.member]}
      auditByProjectId={{ "project-1": [] }}
      filters={filters}
      now="2026-07-21T16:00:00.000Z"
    />,
  );
}

describe("TeamProjectsWorkspace mutation convergence", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("removes the only blocked project and updates group and page totals after an inline mutation", async () => {
    const user = userEvent.setup();
    vi.mocked(updateNodeAction).mockResolvedValue({
      ok: true,
      result: {
        projectVersion: 3,
        changedNodes: [
          {
            id: "node-blocked",
            status: "IN_PROGRESS",
            plannedCompletedAt: new Date("2026-07-23T16:00:00.000Z"),
            actualCompletedAt: null,
          },
        ],
        shouldPromptProjectCompletion: false,
      },
    });
    renderWorkspace({ exception: "blocked" });

    const node = screen.getByTestId("timeline-node-node-blocked");
    await user.click(
      within(node).getByRole("combobox", { name: "节点状态：阻塞" }),
    );
    await user.click(screen.getByRole("option", { name: "进行中" }));

    await waitFor(() =>
      expect(screen.queryByText("SD-001 抗体项目")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("林悦 · 0 个项目 · 0 个异常")).toBeVisible();
    expect(screen.getByText("1 名成员 · 0 个项目 · 0 个异常")).toBeVisible();
    expect(router.refresh).toHaveBeenCalledOnce();
  });

  it("removes a project from a q filter after drawer metadata is committed", async () => {
    const user = userEvent.setup();
    vi.mocked(updateProjectMetadataAction).mockResolvedValue({
      ok: true,
      result: {
        projectVersion: 3,
        project: {
          code: "SD-001",
          name: "其他项目",
          customer: "启明生物",
          description: "抗体药物开发支持",
        },
      },
      audits: [],
    });
    renderWorkspace({ q: "抗体" });

    await user.click(
      screen.getByRole("button", { name: "打开项目详情：SD-001 抗体项目" }),
    );
    const name = screen.getByLabelText("项目名称");
    await user.clear(name);
    await user.type(name, "其他项目");
    await user.click(screen.getByRole("button", { name: "保存项目资料" }));

    await waitFor(() =>
      expect(screen.queryByText("SD-001 抗体项目")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("1 名成员 · 0 个项目 · 0 个异常")).toBeVisible();
    expect(router.refresh).toHaveBeenCalledOnce();
  });

  it("recomputes blocked statistics after a drawer node deletion", async () => {
    const user = userEvent.setup();
    vi.mocked(deleteProjectNodeAction).mockResolvedValue({
      ok: true,
      result: { projectVersion: 3, deletedNodeId: "node-blocked" },
      audits: [],
    });
    renderWorkspace({ exception: "blocked" }, group([blockedNode, normalNode]));

    await user.click(
      screen.getByRole("button", { name: "打开项目详情：SD-001 抗体项目" }),
    );
    await user.click(screen.getByRole("tab", { name: "节点设置" }));
    await user.click(
      screen.getByRole("button", { name: "删除节点：方案确认" }),
    );
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "确认删除",
      }),
    );

    await waitFor(() =>
      expect(screen.queryByText("SD-001 抗体项目")).not.toBeInTheDocument(),
    );
    expect(screen.getByText("林悦 · 0 个项目 · 0 个异常")).toBeVisible();
    expect(screen.getByText("1 名成员 · 0 个项目 · 0 个异常")).toBeVisible();
    expect(router.refresh).toHaveBeenCalledOnce();
  });

  it("removes a completed project and synchronizes active totals after confirmation", async () => {
    const user = userEvent.setup();
    vi.mocked(updateNodeAction).mockResolvedValueOnce({
      ok: true,
      result: {
        projectVersion: 3,
        changedNodes: [
          {
            id: "node-blocked",
            status: "COMPLETED",
            plannedCompletedAt: new Date("2026-07-23T16:00:00.000Z"),
            actualCompletedAt: new Date("2026-07-22T06:30:00.000Z"),
          },
        ],
        shouldPromptProjectCompletion: true,
      },
    });
    vi.mocked(completeProjectAction).mockResolvedValueOnce({
      ok: true,
      result: {
        projectId: "project-1",
        projectVersion: 4,
        status: "COMPLETED",
        completedAt: new Date("2026-07-22T06:31:00.000Z"),
      },
    });
    renderWorkspace({});

    const node = screen.getByTestId("timeline-node-node-blocked");
    await user.click(
      within(node).getByRole("combobox", { name: "节点状态：阻塞" }),
    );
    await user.click(screen.getByRole("option", { name: "已完成" }));
    await user.click(screen.getByRole("button", { name: "确认完成" }));

    await waitFor(() =>
      expect(screen.getByText("林悦 · 0 个项目 · 0 个异常")).toBeVisible(),
    );
    expect(screen.getByText("1 名成员 · 0 个项目 · 0 个异常")).toBeVisible();
    expect(screen.queryByText("SD-001 抗体项目")).not.toBeInTheDocument();
  });
});
