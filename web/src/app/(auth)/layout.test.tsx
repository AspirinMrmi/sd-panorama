import { render, screen } from "@testing-library/react";
import { AuthenticationError, requireUser } from "@/lib/authorization";
import AuthLayout from "./layout";

const { redirectMock } = vi.hoisted(() => ({
  redirectMock: vi.fn(),
}));

vi.mock("@/lib/authorization", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/authorization")>();
  return { ...actual, requireUser: vi.fn() };
});

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));

describe("AuthLayout", () => {
  const originalDemoMode = process.env.DEMO_MODE;

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.DEMO_MODE;
  });

  afterEach(() => {
    if (originalDemoMode === undefined) delete process.env.DEMO_MODE;
    else process.env.DEMO_MODE = originalDemoMode;
  });

  it("renders children when DEMO_MODE is unset", async () => {
    const view = await AuthLayout({ children: <div>登录表单</div> });
    render(view);

    expect(screen.getByText("登录表单")).toBeInTheDocument();
    expect(requireUser).not.toHaveBeenCalled();
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("redirects to /projects when DEMO_MODE=true and demo actor exists", async () => {
    process.env.DEMO_MODE = "true";
    vi.mocked(requireUser).mockResolvedValue({
      id: "demo-supervisor-1",
      name: "林悦",
      role: "SUPERVISOR",
      teamId: "demo-team",
    });
    redirectMock.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });

    await expect(AuthLayout({ children: <div>登录表单</div> })).rejects.toThrow(
      "NEXT_REDIRECT",
    );
    expect(redirectMock).toHaveBeenCalledWith("/projects");
  });

  it("falls back to rendering children when DEMO_MODE=true and demo user lookup fails", async () => {
    process.env.DEMO_MODE = "true";
    vi.mocked(requireUser).mockRejectedValue(new AuthenticationError());

    const view = await AuthLayout({ children: <div>登录表单</div> });
    render(view);

    expect(screen.getByText("登录表单")).toBeInTheDocument();
    expect(redirectMock).not.toHaveBeenCalled();
  });
});
