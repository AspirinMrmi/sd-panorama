import type { Session } from "next-auth";
import Home from "./page";

const { authMock, redirectMock } = vi.hoisted(() => ({
  authMock: vi.fn<() => Promise<Session | null>>(),
  redirectMock: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: authMock }));
vi.mock("next/navigation", () => ({ redirect: redirectMock }));

describe("Home", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects unauthenticated users to login", async () => {
    authMock.mockResolvedValue(null);

    await Home();

    expect(redirectMock).toHaveBeenCalledWith("/login");
  });

  it("redirects authenticated users to projects", async () => {
    authMock.mockResolvedValue({
      user: { id: "u1", role: "MEMBER", teamId: "t1" },
      expires: "2099-01-01T00:00:00.000Z",
    });

    await Home();

    expect(redirectMock).toHaveBeenCalledWith("/projects");
  });
});
