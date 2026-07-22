import { render, screen, within } from "@testing-library/react";
import type { ProjectTimelineView } from "@/features/projects/server/project-queries";
import { ProjectTimeline } from "./project-timeline";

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
});
