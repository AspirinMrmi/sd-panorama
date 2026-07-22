import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { listProjectAudit } from "@/features/audit/server/audit-queries";
import {
  listOwnedActiveProjects,
  listTeamMemberOptions,
  listTeamTemplateOptions,
} from "@/features/projects/server/project-queries";
import { requireUser } from "@/lib/authorization";
import ProjectsPage from "./page";

vi.mock("@/lib/authorization", () => ({ requireUser: vi.fn() }));
vi.mock("@/features/projects/server/project-queries", () => ({
  listOwnedActiveProjects: vi.fn(),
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
  vi.mocked(listOwnedActiveProjects).mockResolvedValue([
    {
      id: "project-1",
      code: "SD-001",
      name: "抗体项目",
      customer: "启明生物",
      description: "抗体药物开发支持",
      owner: { id: "member-1", name: "林悦" },
      version: 2,
      updatedAt: "2026-07-22T02:24:00.000Z",
      nodes: [],
    },
  ]);

  render(await ProjectsPage());
  await user.click(
    screen.getByRole("button", { name: "打开项目详情：SD-001 抗体项目" }),
  );

  expect(screen.getByRole("dialog", { name: "抗体项目" })).toBeVisible();
  expect(screen.getByRole("tab", { name: "项目资料" })).toBeVisible();
  expect(screen.getByRole("tab", { name: "节点设置" })).toBeVisible();
  expect(screen.getByRole("tab", { name: "操作记录" })).toBeVisible();
  expect(listProjectAudit).toHaveBeenCalledWith(
    expect.objectContaining({ id: "member-1" }),
    "project-1",
  );
});
