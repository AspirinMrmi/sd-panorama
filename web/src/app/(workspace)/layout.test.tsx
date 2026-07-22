import { render, screen } from "@testing-library/react";
import { requireUser } from "@/lib/authorization";
import WorkspaceLayout from "./layout";

vi.mock("@/lib/authorization", () => ({ requireUser: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  usePathname: () => "/projects",
}));

function actor(role: "MEMBER" | "SUPERVISOR" | "ADMIN") {
  return {
    id: "user-1",
    role,
    teamId: "team-1",
  };
}

describe("WorkspaceLayout team navigation", () => {
  it("hides the team projects entry from members", async () => {
    vi.mocked(requireUser).mockResolvedValue(actor("MEMBER"));

    render(await WorkspaceLayout({ children: <div>内容</div> }));

    expect(
      screen.queryByRole("link", { name: "团队项目" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "节点模板" })).toHaveAttribute(
      "href",
      "/templates",
    );
  });

  it("links supervisors to the real team projects route", async () => {
    vi.mocked(requireUser).mockResolvedValue(actor("SUPERVISOR"));

    render(await WorkspaceLayout({ children: <div>内容</div> }));

    expect(screen.getByRole("link", { name: "团队项目" })).toHaveAttribute(
      "href",
      "/team-projects",
    );
    expect(screen.getByRole("link", { name: "已完成项目" })).toHaveAttribute(
      "href",
      "/completed",
    );
  });

  it("shows the real team administration route only to administrators", async () => {
    vi.mocked(requireUser).mockResolvedValue(actor("ADMIN"));

    render(await WorkspaceLayout({ children: <div>内容</div> }));

    expect(screen.getByRole("link", { name: "团队管理" })).toHaveAttribute(
      "href",
      "/team",
    );
    expect(screen.queryByRole("link", { name: "团队项目" })).toBeNull();
  });
});
