import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { TeamProjectGroup } from "@/features/team/server/team-project-queries";
import { TeamProjectGroups } from "./team-project-groups";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const groups: TeamProjectGroup[] = [
  {
    member: { id: "member-1", name: "林悦" },
    projectCount: 1,
    blockedCount: 1,
    overdueCount: 1,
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
        nodes: [
          {
            id: "node-1",
            name: "方案确认",
            sortOrder: 100,
            status: "BLOCKED",
            responsibleUserId: "member-1",
            responsibleUserName: "林悦",
            responsibleParty: null,
            requiresSdFollowUp: false,
            contextOnly: false,
            plannedCompletedAt: null,
            actualCompletedAt: null,
          },
        ],
      },
    ],
  },
  {
    member: { id: "member-2", name: "陈序" },
    projectCount: 0,
    blockedCount: 0,
    overdueCount: 0,
    exceptionProjectCount: 0,
    projects: [],
  },
];

describe("TeamProjectGroups", () => {
  it("shows member counts and a useful zero-project state", () => {
    render(
      <TeamProjectGroups
        actorId="supervisor-1"
        groups={groups}
        members={groups.map(({ member }) => member)}
      />,
    );

    expect(screen.getByText("林悦 · 1 个项目 · 1 个异常")).toBeVisible();
    expect(screen.getByText("陈序 · 0 个项目 · 0 个异常")).toBeVisible();
    expect(screen.getByText("当前筛选下暂无项目")).toBeVisible();
  });

  it("hides project rows when a member group is collapsed", async () => {
    const user = userEvent.setup();
    render(
      <TeamProjectGroups
        actorId="supervisor-1"
        groups={groups}
        members={groups.map(({ member }) => member)}
      />,
    );

    expect(screen.getByText("SD-001 抗体项目")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "折叠林悦的项目" }));

    expect(screen.queryByText("SD-001 抗体项目")).not.toBeInTheDocument();
    expect(screen.getByText("林悦 · 1 个项目 · 1 个异常")).toBeVisible();
  });

  it("reuses the interactive timeline contract for inline editing and the project drawer", async () => {
    const user = userEvent.setup();
    render(
      <TeamProjectGroups
        actorId="supervisor-1"
        groups={groups.slice(0, 1)}
        members={groups.map(({ member }) => member)}
        auditByProjectId={{ "project-1": [] }}
      />,
    );

    const node = screen.getByTestId("timeline-node-node-1");
    expect(
      within(node).getByRole("combobox", { name: "节点状态：阻塞" }),
    ).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: "打开项目详情：SD-001 抗体项目" }),
    );

    expect(screen.getByRole("dialog", { name: "抗体项目" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "节点设置" })).toBeVisible();
  });
});
