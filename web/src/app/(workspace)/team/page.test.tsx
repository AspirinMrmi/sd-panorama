import { render, screen } from "@testing-library/react";
import { redirect } from "next/navigation";
import { listTeamUsers } from "@/features/team/server/user-service";
import { listDepartments } from "@/features/team/server/department-service";
import { requireUser } from "@/lib/authorization";
import TeamPage from "./page";

vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/lib/authorization", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/authorization")>();
  return { ...actual, requireUser: vi.fn() };
});
vi.mock("@/features/team/server/user-service", () => ({ listTeamUsers: vi.fn() }));
vi.mock("@/features/team/server/department-service", () => ({
  listDepartments: vi.fn(),
}));
vi.mock("@/features/team/components/team-member-table", () => ({
  TeamMemberTable: ({ users }: { users: Array<{ name: string }> }) => (
    <div>成员表格:{users.map((user) => user.name).join(",")}</div>
  ),
}));
vi.mock("@/features/team/components/team-org-tree", () => ({
  TeamOrgTree: ({
    users,
    managers,
    departments,
  }: {
    users: Array<{ name: string }>;
    managers: Array<{ name: string }>;
    departments: Array<{ name: string }>;
  }) => (
    <div>
      组织架构:{users.map((user) => user.name).join(",")}|主管:{managers
        .map((manager) => manager.name)
        .join(",")}|部门:{departments.map((department) => department.name).join(",")}
    </div>
  ),
}));

const baseUser = {
  login: "x",
  active: true,
  departmentId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
} as const;

describe("TeamPage", () => {
  beforeEach(() => vi.clearAllMocks());

  it("redirects a non-manager (member) to projects after the server guard", async () => {
    vi.mocked(requireUser).mockResolvedValue({
      id: "member-1",
      role: "MEMBER",
      teamId: "team-1",
    });
    vi.mocked(redirect).mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });

    await expect(TeamPage()).rejects.toThrow("NEXT_REDIRECT");
    expect(redirect).toHaveBeenCalledWith("/projects");
    expect(listTeamUsers).not.toHaveBeenCalled();
  });

  it("renders the flat table for a supervisor", async () => {
    const actor = { id: "supervisor-1", role: "SUPERVISOR" as const, teamId: "team-1" };
    vi.mocked(requireUser).mockResolvedValue(actor);
    vi.mocked(listTeamUsers).mockResolvedValue([
      { ...baseUser, id: "member-1", name: "王明", role: "MEMBER", managerId: null },
    ]);
    vi.mocked(listDepartments).mockResolvedValue([]);

    render(await TeamPage());

    expect(listTeamUsers).toHaveBeenCalledWith(actor);
    expect(screen.getByRole("heading", { name: "团队管理" })).toBeVisible();
    expect(screen.getByText("成员表格:王明")).toBeVisible();
  });

  it("renders the org tree for an admin with eligible managers (supervisors with department)", async () => {
    const actor = { id: "admin-1", role: "ADMIN" as const, teamId: "team-1" };
    vi.mocked(requireUser).mockResolvedValue(actor);
    vi.mocked(listTeamUsers).mockResolvedValue([
      {
        ...baseUser,
        id: "admin-1",
        name: "当前管理员",
        login: "admin",
        role: "ADMIN",
        managerId: null,
      },
      {
        ...baseUser,
        id: "supervisor-1",
        name: "李主管",
        login: "li.sup",
        role: "SUPERVISOR",
        managerId: null,
        departmentId: "dept-1",
      },
      {
        ...baseUser,
        id: "member-1",
        name: "王明",
        login: "wang.ming",
        role: "MEMBER",
        managerId: "supervisor-1",
      },
    ]);
    vi.mocked(listDepartments).mockResolvedValue([
      {
        id: "dept-1",
        name: "一部",
        teamId: "team-1",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    render(await TeamPage());

    expect(listTeamUsers).toHaveBeenCalledWith(actor);
    expect(screen.getByRole("heading", { name: /团队管理/ })).toBeVisible();
    // 仅「已设部门的主管」入选主管名单；管理员不再直接带成员。
    expect(
      screen.getByText("组织架构:当前管理员,李主管,王明|主管:李主管|部门:一部"),
    ).toBeVisible();
  });
});
