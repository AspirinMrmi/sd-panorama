import { render, screen } from "@testing-library/react";
import { redirect } from "next/navigation";
import { listTeamUsers } from "@/features/team/server/user-service";
import { requireUser } from "@/lib/authorization";
import TeamPage from "./page";

vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/authorization", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/authorization")>();
  return { ...actual, requireUser: vi.fn() };
});
vi.mock("@/features/team/server/user-service", () => ({ listTeamUsers: vi.fn() }));
vi.mock("@/features/team/components/team-member-table", () => ({
  TeamMemberTable: ({ users }: { users: Array<{ name: string }> }) => (
    <div>成员表格:{users.map((user) => user.name).join(",")}</div>
  ),
}));
vi.mock("@/features/team/components/team-org-tree", () => ({
  TeamOrgTree: ({
    users,
    managers,
  }: {
    users: Array<{ name: string }>;
    managers: Array<{ name: string }>;
  }) => (
    <div>
      组织架构:{users.map((user) => user.name).join(",")}|主管:{managers
        .map((manager) => manager.name)
        .join(",")}
    </div>
  ),
}));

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
      {
        id: "member-1",
        name: "王明",
        login: "wang.ming",
        role: "MEMBER",
        active: true,
        managerId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    render(await TeamPage());

    expect(listTeamUsers).toHaveBeenCalledWith(actor);
    expect(screen.getByRole("heading", { name: "团队管理" })).toBeVisible();
    expect(screen.getByText("成员表格:王明")).toBeVisible();
  });

  it("renders the org tree for an admin with eligible managers", async () => {
    const actor = { id: "admin-1", role: "ADMIN" as const, teamId: "team-1" };
    vi.mocked(requireUser).mockResolvedValue(actor);
    vi.mocked(listTeamUsers).mockResolvedValue([
      {
        id: "admin-1",
        name: "当前管理员",
        login: "admin",
        role: "ADMIN",
        active: true,
        managerId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: "supervisor-1",
        name: "李主管",
        login: "li.sup",
        role: "SUPERVISOR",
        active: true,
        managerId: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: "member-1",
        name: "王明",
        login: "wang.ming",
        role: "MEMBER",
        active: true,
        managerId: "supervisor-1",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    render(await TeamPage());

    expect(listTeamUsers).toHaveBeenCalledWith(actor);
    expect(screen.getByRole("heading", { name: /团队管理/ })).toBeVisible();
    expect(
      screen.getByText("组织架构:当前管理员,李主管,王明|主管:当前管理员,李主管"),
    ).toBeVisible();
  });
});
