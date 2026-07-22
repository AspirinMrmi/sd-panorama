import { requireUser } from "@/lib/authorization";
import Home from "./page";

const { redirectMock } = vi.hoisted(() => ({
  redirectMock: vi.fn(),
}));

vi.mock("@/lib/authorization", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/authorization")>();
  return { ...actual, requireUser: vi.fn() };
});
vi.mock("next/navigation", () => ({ redirect: redirectMock }));

describe("Home", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    redirectMock.mockImplementation(() => {
      throw new Error("NEXT_REDIRECT");
    });
  });

  it("redirects unauthenticated users to login", async () => {
    vi.mocked(requireUser).mockRejectedValue({ code: "UNAUTHENTICATED" });

    await expect(Home()).rejects.toThrow("NEXT_REDIRECT");

    expect(redirectMock).toHaveBeenCalledWith("/login");
  });

  it("redirects authenticated users to projects", async () => {
    vi.mocked(requireUser).mockResolvedValue({
      id: "u1",
      role: "MEMBER",
      teamId: "t1",
    });

    await expect(Home()).rejects.toThrow("NEXT_REDIRECT");

    expect(redirectMock).toHaveBeenCalledWith("/projects");
  });

  it("propagates a database failure for a valid JWT without redirecting", async () => {
    const databaseError = new Error("database unavailable");
    vi.mocked(requireUser).mockRejectedValue(databaseError);

    await expect(Home()).rejects.toBe(databaseError);
    expect(redirectMock).not.toHaveBeenCalled();
  });
});
