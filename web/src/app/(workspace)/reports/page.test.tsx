import { render, screen } from "@testing-library/react";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/authorization";
import { listTeamActiveProjectGroups } from "@/features/team/server/team-project-queries";
import ReportsPage from "./page";

vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/authorization", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/authorization")>();
  return { ...actual, requireUser: vi.fn() };
});
vi.mock("@/features/team/server/team-project-queries", () => ({
  listTeamActiveProjectGroups: vi.fn(),
}));
vi.mock("@/features/reports/components/weekly-report", () => ({
  WeeklyReport: ({ hasSubordinates }: { hasSubordinates: boolean }) => (
    <div>weekly-report:{hasSubordinates ? "yes" : "no"}</div>
  ),
}));

describe("ReportsPage", () => {
  beforeEach(() => vi.clearAllMocks());

  it("redirects a non-supervisor to projects", async () => {
    vi.mocked(requireUser).mockResolvedValue({
      id: "member-1",
      role: "MEMBER",
      teamId: "team-1",
    });
    vi.mocked(redirect).mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });

    await expect(ReportsPage()).rejects.toThrow("NEXT_REDIRECT");
    expect(redirect).toHaveBeenCalledWith("/projects");
    expect(listTeamActiveProjectGroups).not.toHaveBeenCalled();
  });

  it("renders the weekly report view for a supervisor with subordinates", async () => {
    const actor = {
      id: "supervisor-1",
      role: "SUPERVISOR" as const,
      teamId: "team-1",
    };
    vi.mocked(requireUser).mockResolvedValue(actor);
    vi.mocked(listTeamActiveProjectGroups).mockResolvedValue([
      {
        member: { id: "member-1", name: "王明" },
        projectCount: 1,
        blockedCount: 0,
        overdueCount: 0,
        exceptionProjectCount: 0,
        projects: [],
      },
    ]);

    render(await ReportsPage());

    expect(listTeamActiveProjectGroups).toHaveBeenCalledWith(
      actor,
      {},
      expect.any(Date),
    );
    expect(screen.getByText("weekly-report:yes")).toBeVisible();
  });

  it("renders the empty state for a supervisor without subordinates", async () => {
    const actor = {
      id: "supervisor-2",
      role: "SUPERVISOR" as const,
      teamId: "team-1",
    };
    vi.mocked(requireUser).mockResolvedValue(actor);
    vi.mocked(listTeamActiveProjectGroups).mockResolvedValue([]);

    render(await ReportsPage());

    expect(screen.getByText("weekly-report:no")).toBeVisible();
  });
});
