import { render, screen } from "@testing-library/react";
import { listVisibleCompletedProjects } from "@/features/projects/server/completed-project-queries";
import { requireUser } from "@/lib/authorization";
import CompletedProjectsPage from "./page";

vi.mock("@/lib/authorization", () => ({ requireUser: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/features/projects/server/completed-project-queries", () => ({
  listVisibleCompletedProjects: vi.fn(),
}));
vi.mock("@/features/projects/server/project-queries", () => ({
  listTeamMemberOptions: vi.fn().mockResolvedValue([]),
}));

it("provides a real completed route using server-derived visibility", async () => {
  const actor = {
    id: "member-1",
    role: "MEMBER" as const,
    teamId: "team-1",
  };
  vi.mocked(requireUser).mockResolvedValue(actor);
  vi.mocked(listVisibleCompletedProjects).mockResolvedValue([]);

  render(await CompletedProjectsPage());

  expect(screen.getByRole("heading", { name: "已完成项目" })).toBeVisible();
  expect(listVisibleCompletedProjects).toHaveBeenCalledWith(actor);
  expect(screen.getByText("暂无已完成项目")).toBeVisible();
});
