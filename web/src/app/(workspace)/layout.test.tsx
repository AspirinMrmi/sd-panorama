import { render, screen } from "@testing-library/react";
import type { Session } from "next-auth";
import WorkspaceLayout from "./layout";

const { authMock } = vi.hoisted(() => ({
  authMock: vi.fn<() => Promise<Session | null>>(),
}));

vi.mock("@/auth", () => ({ auth: authMock }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn(),
  usePathname: () => "/projects",
}));

function session(role: "MEMBER" | "SUPERVISOR" | "ADMIN"): Session {
  return {
    user: {
      id: "user-1",
      name: "林悦",
      role,
      teamId: "team-1",
    },
    expires: "2099-01-01T00:00:00.000Z",
  };
}

describe("WorkspaceLayout team navigation", () => {
  it("hides the team projects entry from members", async () => {
    authMock.mockResolvedValue(session("MEMBER"));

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
    authMock.mockResolvedValue(session("SUPERVISOR"));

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
    authMock.mockResolvedValue(session("ADMIN"));

    render(await WorkspaceLayout({ children: <div>内容</div> }));

    expect(screen.getByRole("link", { name: "团队管理" })).toHaveAttribute(
      "href",
      "/team",
    );
    expect(screen.queryByRole("link", { name: "团队项目" })).toBeNull();
  });
});
