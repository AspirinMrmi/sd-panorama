import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { listProjectAudit } from "@/features/audit/server/audit-queries";
import {
  listOwnedActiveProjectOverview,
  listTeamMemberOptions,
  listTeamTemplateOptions,
} from "@/features/projects/server/project-queries";
import { requireUser } from "@/lib/authorization";
import ProjectsPage from "./page";

vi.mock("@/lib/authorization", () => ({ requireUser: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/features/projects/server/project-queries", () => ({
  listOwnedActiveProjectOverview: vi.fn(),
  listTeamMemberOptions: vi.fn(),
  listTeamTemplateOptions: vi.fn(),
}));
vi.mock("@/features/audit/server/audit-queries", () => ({
  listProjectAudit: vi.fn(),
}));
vi.mock("@/features/projects/components/new-project-dialog", () => ({
  NewProjectDialog: () => <button type="button">新建项目</button>,
}));

it("opens the project management drawer from the actual projects page", async () => {
  const user = userEvent.setup();
  vi.mocked(requireUser).mockResolvedValue({
    id: "member-1",
    role: "MEMBER",
    teamId: "team-1",
  });
  vi.mocked(listTeamTemplateOptions).mockResolvedValue([]);
  vi.mocked(listTeamMemberOptions).mockResolvedValue([
    { id: "member-1", name: "林悦" },
  ]);
  vi.mocked(listProjectAudit).mockResolvedValue([]);
  vi.mocked(listOwnedActiveProjectOverview).mockResolvedValue({
    projectCount: 1,
    blockedCount: 0,
    overdueCount: 0,
    projects: [{
      id: "project-1",
      code: "SD-001",
      name: "抗体项目",
      customer: "启明生物",
      description: "抗体药物开发支持",
      owner: { id: "member-1", name: "林悦" },
      version: 2,
      updatedAt: "2026-07-22T02:24:00.000Z",
      nodes: [],
    }],
  });

  render(await ProjectsPage({ searchParams: Promise.resolve({}) }));
  await user.click(
    screen.getByRole("button", { name: "打开项目详情：SD-001 抗体项目" }),
  );

  expect(screen.getByRole("dialog", { name: "抗体项目" })).toBeVisible();
  expect(screen.getByRole("tab", { name: "项目资料" })).toBeVisible();
  expect(screen.getByRole("tab", { name: "节点设置" })).toBeVisible();
  expect(screen.getByRole("tab", { name: "操作记录" })).toBeVisible();
  expect(listProjectAudit).not.toHaveBeenCalled();

  await user.click(screen.getByRole("tab", { name: "操作记录" }));
  await waitFor(() =>
    expect(listProjectAudit).toHaveBeenCalledWith(
      expect.objectContaining({ id: "member-1" }),
      "project-1",
    ),
  );
  expect(listProjectAudit).toHaveBeenCalledOnce();
});

it("forwards only the personal exception URL filter and renders overview counts", async () => {
  const actor = { id: "member-1", role: "MEMBER" as const, teamId: "team-1" };
  vi.mocked(requireUser).mockResolvedValue(actor);
  vi.mocked(listTeamTemplateOptions).mockResolvedValue([]);
  vi.mocked(listTeamMemberOptions).mockResolvedValue([]);
  vi.mocked(listOwnedActiveProjectOverview).mockResolvedValue({
    projects: [],
    projectCount: 4,
    blockedCount: 2,
    overdueCount: 1,
  });

  render(
    await ProjectsPage({
      searchParams: Promise.resolve({
        exception: "overdue",
        ownerId: "member-2",
      }),
    }),
  );

  expect(listOwnedActiveProjectOverview).toHaveBeenCalledWith(actor, {
    exception: "overdue",
  });
  expect(screen.getByText("在行项目 4")).toBeVisible();
  expect(screen.getByText("阻塞 2")).toBeVisible();
  expect(screen.getByText("逾期 1")).toBeVisible();
  expect(screen.getByRole("link", { name: "仅看逾期" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});
