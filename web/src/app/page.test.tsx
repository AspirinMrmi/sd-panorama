import { requireUser } from "@/lib/authorization";
import Home from "./page";

const { redirectMock } = vi.hoisted(() => ({
  redirectMock: vi.fn(),
}));

vi.mock("@/lib/authorization", () => ({ requireUser: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: redirectMock }));

describe("Home", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("redirects unauthenticated users to login", async () => {
    vi.mocked(requireUser).mockRejectedValue({ code: "UNAUTHENTICATED" });

    await Home();

    expect(redirectMock).toHaveBeenCalledWith("/login");
  });

  it("redirects authenticated users to projects", async () => {
    vi.mocked(requireUser).mockResolvedValue({
      id: "u1",
      role: "MEMBER",
      teamId: "t1",
    });

    await Home();

    expect(redirectMock).toHaveBeenCalledWith("/projects");
  });
});
