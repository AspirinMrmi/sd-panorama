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

describe("TeamPage", () => {
  beforeEach(() => vi.clearAllMocks());

  it("redirects a non-admin to projects after the server guard", async () => {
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

  it("renders the safe team list for an admin", async () => {
    const actor = { id: "admin-1", role: "ADMIN" as const, teamId: "team-1" };
    vi.mocked(requireUser).mockResolvedValue(actor);
    vi.mocked(listTeamUsers).mockResolvedValue([
      {
        id: "member-1",
        name: "王明",
        login: "wang.ming",
        role: "MEMBER",
        active: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ]);

    render(await TeamPage());

    expect(listTeamUsers).toHaveBeenCalledWith(actor);
    expect(screen.getByRole("heading", { name: "团队管理" })).toBeVisible();
    expect(screen.getByText("成员表格:王明")).toBeVisible();
  });
});
