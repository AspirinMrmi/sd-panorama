import { render, screen, within } from "@testing-library/react";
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
      filters={filters}
      now="2026-07-21T16:00:00.000Z"
    />,
  );
}

describe("TeamProjectsWorkspace supervisor read-only convergence", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("keeps a subordinate's blocked project visible and disables inline mutation for a supervisor", async () => {
    renderWorkspace({ exception: "blocked" });

    const node = screen.getByTestId("timeline-node-node-blocked");
    const statusSelect = within(node).getByRole("combobox", {
      name: "节点状态：阻塞",
    });
    expect(statusSelect).toBeDisabled();

    expect(updateNodeAction).not.toHaveBeenCalled();
    expect(screen.getByText("SD-001 抗体项目")).toBeVisible();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("opens a subordinate's project drawer in read-only mode without committing metadata", async () => {
    const user = userEvent.setup();
    renderWorkspace({ q: "抗体" });

    await user.click(
      screen.getByRole("button", { name: "打开项目详情：SD-001 抗体项目" }),
    );
    expect(screen.getByLabelText("项目名称")).toBeDisabled();
    expect(screen.getByText("仅可查看，无编辑权限")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "保存项目资料" }),
    ).not.toBeInTheDocument();

    expect(updateProjectMetadataAction).not.toHaveBeenCalled();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("shows read-only node controls and disables deletion for a subordinate's project", async () => {
    const user = userEvent.setup();
    renderWorkspace({ exception: "blocked" }, group([blockedNode, normalNode]));

    await user.click(
      screen.getByRole("button", { name: "打开项目详情：SD-001 抗体项目" }),
    );
    await user.click(screen.getByRole("tab", { name: "节点设置" }));

    expect(screen.getByText("仅可查看，无编辑权限")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "删除节点：方案确认" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "新增节点" }),
    ).not.toBeInTheDocument();

    expect(deleteProjectNodeAction).not.toHaveBeenCalled();
  });

  it("does not allow a supervisor to complete a subordinate's project inline", async () => {
    renderWorkspace({});

    const node = screen.getByTestId("timeline-node-node-blocked");
    expect(
      within(node).getByRole("combobox", { name: "节点状态：阻塞" }),
    ).toBeDisabled();

    expect(completeProjectAction).not.toHaveBeenCalled();
    expect(screen.getByText("SD-001 抗体项目")).toBeVisible();
  });
});
