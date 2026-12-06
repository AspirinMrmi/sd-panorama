import { render, screen, within } from "@testing-library/react";
import { requireUser } from "@/lib/authorization";
import WorkspaceLayout from "./layout";

const { headersMock, redirectMock } = vi.hoisted(() => ({
  headersMock: vi.fn(),
  redirectMock: vi.fn(),
}));

vi.mock("@/lib/authorization", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/authorization")>();
  return { ...actual, requireUser: vi.fn() };
});
vi.mock("next/navigation", () => ({
  redirect: redirectMock,
  usePathname: () => "/projects",
}));
vi.mock("next/headers", () => ({ headers: headersMock }));

function actor(role: "MEMBER" | "SUPERVISOR" | "ADMIN") {
  return {
    id: "user-1",
    role,
    teamId: "team-1",
  };
}

describe("WorkspaceLayout team navigation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    headersMock.mockResolvedValue(
      new Headers({
        "x-workspace-callback-url": "/projects?exception=overdue",
      }),
    );
  });

  it("redirects only an unauthenticated request to login", async () => {
    vi.mocked(requireUser).mockRejectedValue({ code: "UNAUTHENTICATED" });
    redirectMock.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });

    await expect(
      WorkspaceLayout({ children: <div>内容</div> }),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(redirectMock).toHaveBeenCalledWith(
      "/login?callbackUrl=%2Fprojects%3Fexception%3Doverdue",
    );
  });

  it("falls back to projects when the callback header is unsafe", async () => {
    headersMock.mockResolvedValue(
      new Headers({ "x-workspace-callback-url": "//evil.example" }),
    );
    vi.mocked(requireUser).mockRejectedValue({ code: "UNAUTHENTICATED" });
    redirectMock.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });

    await expect(
      WorkspaceLayout({ children: <div>内容</div> }),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(redirectMock).toHaveBeenCalledWith(
      "/login?callbackUrl=%2Fprojects",
    );
  });

  it("propagates a database failure without redirecting", async () => {
    const databaseError = new Error("database unavailable");
    vi.mocked(requireUser).mockRejectedValue(databaseError);

    await expect(
      WorkspaceLayout({ children: <div>内容</div> }),
    ).rejects.toBe(databaseError);
    expect(redirectMock).not.toHaveBeenCalled();
  });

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

  it.each(["MEMBER", "SUPERVISOR", "ADMIN"] as const)(
    "shows the todos entry right after projects for %s",
    async (role) => {
      vi.mocked(requireUser).mockResolvedValue(actor(role));

      render(await WorkspaceLayout({ children: <div>内容</div> }));

      const primaryNav = screen.getByRole("navigation", {
        name: "SD 项目工作台",
      });
      const todosLink = within(primaryNav).getByRole("link", {
        name: "待办清单",
      });
      expect(todosLink).toHaveAttribute("href", "/todos");

      const navLinks = within(primaryNav)
        .getAllByRole("link")
        .map((link) => link.getAttribute("href"));
      expect(navLinks.indexOf("/todos")).toBe(navLinks.indexOf("/projects") + 1);
    },
  );
});
