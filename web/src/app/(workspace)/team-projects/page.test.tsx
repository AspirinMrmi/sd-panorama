import { render, screen } from "@testing-library/react";
import { redirect } from "next/navigation";
import { listProjectAudit } from "@/features/audit/server/audit-queries";
import { listTeamMemberOptions } from "@/features/projects/server/project-queries";
import { listTeamActiveProjectGroups } from "@/features/team/server/team-project-queries";
import { requireUser } from "@/lib/authorization";
import TeamProjectsPage from "./page";

vi.mock("@/lib/authorization", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/authorization")>();
  return { ...actual, requireUser: vi.fn() };
});
vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/features/team/server/team-project-queries", () => ({
  listTeamActiveProjectGroups: vi.fn(),
  teamProjectFilterSchema: { parse: (input: unknown) => input },
}));
vi.mock("@/features/audit/server/audit-queries", () => ({
  listProjectAudit: vi.fn(),
}));
vi.mock("@/features/projects/server/project-queries", () => ({
  listTeamMemberOptions: vi.fn(),
}));

beforeEach(() => vi.clearAllMocks());

it("redirects a non-supervisor before querying team projects", async () => {
  vi.mocked(requireUser).mockResolvedValue({
    id: "member-1",
    role: "MEMBER",
    teamId: "team-1",
  });
  vi.mocked(redirect).mockImplementation(() => {
    throw new Error("NEXT_REDIRECT");
  });

  await expect(
    TeamProjectsPage({ searchParams: Promise.resolve({}) }),
  ).rejects.toThrow("NEXT_REDIRECT");

  expect(redirect).toHaveBeenCalledWith("/projects");
  expect(listTeamActiveProjectGroups).not.toHaveBeenCalled();
});

it("provides a real supervisor page entry and forwards URL filters", async () => {
  const actor = {
    id: "supervisor-1",
    role: "SUPERVISOR" as const,
    teamId: "team-1",
  };
  vi.mocked(requireUser).mockResolvedValue(actor);
  vi.mocked(listProjectAudit).mockResolvedValue([]);
  vi.mocked(listTeamMemberOptions).mockResolvedValue([
    { id: "clz0000000000000000000001", name: "林悦" },
  ]);
  vi.mocked(listTeamActiveProjectGroups).mockResolvedValue([
    {
      member: { id: "clz0000000000000000000001", name: "林悦" },
      projectCount: 1,
      blockedCount: 1,
      overdueCount: 1,
      exceptionProjectCount: 1,
      projects: [],
    },
  ]);

  render(
    await TeamProjectsPage({
      searchParams: Promise.resolve({
        member: "clz0000000000000000000001",
        exception: "blocked",
        q: "抗体",
      }),
    }),
  );

  expect(screen.getByRole("heading", { name: "团队在行项目" })).toBeVisible();
  expect(listTeamActiveProjectGroups).toHaveBeenCalledWith(
    actor,
    {
      member: "clz0000000000000000000001",
      exception: "blocked",
      q: "抗体",
    },
    expect.any(Date),
  );
  expect(screen.getByText("1 名成员 · 1 个项目 · 1 个异常")).toBeVisible();
  expect(screen.getByText("林悦 · 1 个项目 · 1 个异常")).toBeVisible();
});
