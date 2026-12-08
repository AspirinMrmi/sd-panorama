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

describe("我的项目搜索", () => {
  const actor = { id: "member-1", role: "MEMBER" as const, teamId: "team-1" };

  function makeProject(
    overrides: Partial<{
      id: string;
      code: string;
      name: string;
      customer: string;
    }> = {},
  ) {
    return {
      id: "project-1",
      code: "SD-001",
      name: "抗体项目",
      customer: "启明生物",
      description: "",
      owner: { id: "member-1", name: "林悦" },
      version: 1,
      updatedAt: "2026-07-22T02:24:00.000Z",
      nodes: [],
      ...overrides,
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireUser).mockResolvedValue(actor);
    vi.mocked(listTeamTemplateOptions).mockResolvedValue([]);
    vi.mocked(listTeamMemberOptions).mockResolvedValue([
      { id: "member-1", name: "林悦" },
    ]);
  });

  it("filters projects by trimmed case-insensitive project code while keeping overview total intact", async () => {
    const user = userEvent.setup();
    vi.mocked(listOwnedActiveProjectOverview).mockResolvedValue({
      projectCount: 2,
      blockedCount: 1,
      overdueCount: 0,
      projects: [
        makeProject({ id: "project-1", code: "SD-26071", name: "抗体项目" }),
        makeProject({
          id: "project-2",
          code: "BCT-26088",
          name: "蛋白纯化",
          customer: "华成制药",
        }),
      ],
    });

    render(await ProjectsPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText("共 2 个项目")).toBeVisible();

    const searchInput = screen.getByRole("searchbox", { name: "搜索项目" });
    await user.type(searchInput, "  bct-26  ");

    expect(screen.getByText("共 1 个项目")).toBeVisible();
    expect(screen.getByText("在行项目 2")).toBeVisible();
    expect(screen.getByTestId("project-cell-project-2")).toBeVisible();
    expect(
      screen.queryByTestId("project-cell-project-1"),
    ).not.toBeInTheDocument();
  });

  it("places project code matches before name or customer matches", async () => {
    const user = userEvent.setup();
    vi.mocked(listOwnedActiveProjectOverview).mockResolvedValue({
      projectCount: 2,
      blockedCount: 0,
      overdueCount: 0,
      projects: [
        makeProject({
          id: "project-name-only",
          code: "BCT-26001",
          name: "SD 大鼠实验",
        }),
        makeProject({
          id: "project-code-match",
          code: "SD-002",
          name: "蛋白表达",
        }),
      ],
    });

    render(await ProjectsPage({ searchParams: Promise.resolve({}) }));
    expect(
      screen
        .getAllByTestId(/^project-cell-/)
        .map((node) => node.getAttribute("data-testid")),
    ).toEqual([
      "project-cell-project-name-only",
      "project-cell-project-code-match",
    ]);

    await user.type(screen.getByRole("searchbox", { name: "搜索项目" }), "sd");

    expect(
      screen
        .getAllByTestId(/^project-cell-/)
        .map((node) => node.getAttribute("data-testid")),
    ).toEqual([
      "project-cell-project-code-match",
      "project-cell-project-name-only",
    ]);
  });

  it("restores all projects when clicking the input clear button", async () => {
    const user = userEvent.setup();
    vi.mocked(listOwnedActiveProjectOverview).mockResolvedValue({
      projectCount: 2,
      blockedCount: 0,
      overdueCount: 0,
      projects: [
        makeProject({ id: "project-1", code: "SD-001", name: "抗体项目" }),
        makeProject({ id: "project-2", code: "BCT-002", name: "蛋白项目" }),
      ],
    });

    render(await ProjectsPage({ searchParams: Promise.resolve({}) }));
    const searchInput = screen.getByRole("searchbox", { name: "搜索项目" });
    await user.type(searchInput, "bct");

    expect(screen.getByText("共 1 个项目")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "清空搜索" }));

    expect(searchInput).toHaveValue("");
    expect(screen.getByText("共 2 个项目")).toBeVisible();
    expect(screen.getByTestId("project-cell-project-1")).toBeVisible();
    expect(screen.getByTestId("project-cell-project-2")).toBeVisible();
  });

  it("renders search empty state and clears query via empty-state action", async () => {
    const user = userEvent.setup();
    vi.mocked(listOwnedActiveProjectOverview).mockResolvedValue({
      projectCount: 2,
      blockedCount: 0,
      overdueCount: 0,
      projects: [
        makeProject({ id: "project-1", code: "SD-001", name: "抗体项目" }),
        makeProject({ id: "project-2", code: "BCT-002", name: "蛋白项目" }),
      ],
    });

    render(await ProjectsPage({ searchParams: Promise.resolve({}) }));
    const searchInput = screen.getByRole("searchbox", { name: "搜索项目" });
    await user.type(searchInput, "NO-SUCH-CODE");

    expect(screen.getByText("共 0 个项目")).toBeVisible();
    expect(screen.getByText("未找到匹配的项目")).toBeVisible();

    const clearButtons = screen.getAllByRole("button", { name: "清空搜索" });
    expect(clearButtons).toHaveLength(2);
    await user.click(clearButtons[1]);

    expect(searchInput).toHaveValue("");
    expect(screen.getByText("共 2 个项目")).toBeVisible();
    expect(screen.getByTestId("project-cell-project-1")).toBeVisible();
    expect(screen.getByTestId("project-cell-project-2")).toBeVisible();
  });
});
