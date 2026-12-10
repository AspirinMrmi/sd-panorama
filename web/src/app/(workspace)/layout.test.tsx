import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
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
  const originalDemoMode = process.env.DEMO_MODE;

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    delete process.env.DEMO_MODE;
    headersMock.mockResolvedValue(
      new Headers({
        "x-workspace-callback-url": "/projects?exception=overdue",
      }),
    );
  });

  afterEach(() => {
    if (originalDemoMode === undefined) delete process.env.DEMO_MODE;
    else process.env.DEMO_MODE = originalDemoMode;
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

  it("toggles sidebar collapse/expand with localStorage persistence while preserving navigation accessibility", async () => {
    const user = userEvent.setup();
    vi.mocked(requireUser).mockResolvedValue(actor("MEMBER"));

    render(await WorkspaceLayout({ children: <div>内容</div> }));

    const sidebar = screen.getByTestId("workspace-sidebar");
    expect(sidebar).toHaveAttribute("data-collapsed", "false");
    expect(sidebar).toHaveClass("w-60");
    expect(screen.getByText("SD 项目工作台")).toBeVisible();

    await user.click(screen.getByRole("button", { name: "收起侧边栏" }));

    expect(sidebar).toHaveAttribute("data-collapsed", "true");
    expect(sidebar).toHaveClass("w-16");
    expect(
      window.localStorage.getItem("sd-panorama.workspace.sidebar-collapsed"),
    ).toBe("1");
    expect(screen.queryByText("SD 项目工作台")).not.toBeInTheDocument();

    const primaryNav = screen.getByRole("navigation", {
      name: "SD 项目工作台",
    });
    expect(
      within(primaryNav).getByRole("link", { name: "我的项目" }),
    ).toHaveAttribute("href", "/projects");
    expect(
      within(primaryNav).getByRole("link", { name: "待办清单" }),
    ).toHaveAttribute("href", "/todos");
    expect(screen.getByRole("button", { name: "账户菜单" })).toBeVisible();
    expect(screen.getByRole("button", { name: "切换主题" })).toBeVisible();

    await user.click(screen.getByRole("button", { name: "展开侧边栏" }));

    expect(sidebar).toHaveAttribute("data-collapsed", "false");
    expect(sidebar).toHaveClass("w-60");
    expect(
      window.localStorage.getItem("sd-panorama.workspace.sidebar-collapsed"),
    ).toBe("0");
    expect(screen.getByText("SD 项目工作台")).toBeVisible();
  });

  it("restores collapsed sidebar preference from localStorage on initial render", async () => {
    window.localStorage.setItem("sd-panorama.workspace.sidebar-collapsed", "1");
    vi.mocked(requireUser).mockResolvedValue(actor("SUPERVISOR"));

    render(await WorkspaceLayout({ children: <div>内容</div> }));

    const sidebar = screen.getByTestId("workspace-sidebar");
    expect(sidebar).toHaveAttribute("data-collapsed", "true");
    expect(sidebar).toHaveClass("w-16");
    expect(
      screen.getByRole("button", { name: "展开侧边栏" }),
    ).toBeVisible();
  });

  it("locks shell viewport height and scrolls only the main content pane", async () => {
    vi.mocked(requireUser).mockResolvedValue(actor("MEMBER"));

    const { container } = render(await WorkspaceLayout({ children: <div>内容</div> }));

    expect(container.firstElementChild).toHaveClass("h-screen", "overflow-hidden");
    expect(screen.getByTestId("workspace-sidebar")).toHaveClass("h-full");
    expect(screen.getByRole("main")).toHaveClass("overflow-y-auto");
    expect(screen.queryByTestId("demo-banner")).not.toBeInTheDocument();
  });

  it("renders DemoBanner with role switcher and reset action only when DEMO_MODE=true", async () => {
    process.env.DEMO_MODE = "true";
    vi.mocked(requireUser).mockResolvedValue(actor("SUPERVISOR"));

    render(await WorkspaceLayout({ children: <div>内容</div> }));

    const banner = screen.getByTestId("demo-banner");
    expect(banner).toBeVisible();
    expect(within(banner).getByText("免注册演示版")).toBeVisible();
    expect(
      within(banner).getByRole("button", { name: "SD 主管" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(banner).getByRole("button", { name: "SD 成员" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      within(banner).getByRole("button", { name: "管理员" }),
    ).toBeVisible();
    expect(
      within(banner).getByRole("button", { name: "恢复初始数据" }),
    ).toBeVisible();
  });
});
