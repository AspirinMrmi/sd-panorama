import { revalidatePath } from "next/cache";
import { deleteProjectNode } from "@/features/projects/server/manage-project";
import { ApplicationError } from "@/lib/application-error";
import { requireUser } from "@/lib/authorization";
import { deleteProjectNodeAction } from "./manage-actions";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/authorization", () => ({ requireUser: vi.fn() }));
vi.mock("@/features/projects/server/manage-project", () => ({
  deleteProjectNode: vi.fn(),
  addProjectNode: vi.fn(),
  updateProjectNode: vi.fn(),
  updateProjectMetadata: vi.fn(),
  reorderProjectNodes: vi.fn(),
}));

describe("project management actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireUser).mockResolvedValue({
      id: "member-1",
      role: "MEMBER",
      teamId: "team-1",
    });
  });

  it("maps the completed-project lock to a useful Chinese action error", async () => {
    vi.mocked(deleteProjectNode).mockRejectedValue(
      new ApplicationError("COMPLETED_PROJECT_LOCKED"),
    );

    await expect(
      deleteProjectNodeAction({
        projectId: "project-1",
        nodeId: "node-1",
        expectedVersion: 2,
      }),
    ).resolves.toEqual({
      ok: false,
      code: "COMPLETED_PROJECT_LOCKED",
      message: "已完成项目必须保留最后一个节点",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("returns only mutation data and revalidates personal and team projects after success", async () => {
    vi.mocked(deleteProjectNode).mockResolvedValue({
      projectVersion: 3,
      deletedNodeId: "node-2",
    });
    await expect(
      deleteProjectNodeAction({
        projectId: "project-1",
        nodeId: "node-2",
        expectedVersion: 2,
      }),
    ).resolves.toEqual({
      ok: true,
      result: { projectVersion: 3, deletedNodeId: "node-2" },
    });
    expect(revalidatePath).toHaveBeenNthCalledWith(1, "/projects");
    expect(revalidatePath).toHaveBeenNthCalledWith(2, "/team-projects");
  });

  it("keeps a committed mutation successful when cache refresh rejects", async () => {
    vi.mocked(deleteProjectNode).mockResolvedValue({
      projectVersion: 3,
      deletedNodeId: "node-2",
    });
    vi.mocked(revalidatePath).mockImplementationOnce(() => {
      throw new Error("cache unavailable");
    });

    await expect(
      deleteProjectNodeAction({
        projectId: "project-1",
        nodeId: "node-2",
        expectedVersion: 2,
      }),
    ).resolves.toEqual({
      ok: true,
      result: { projectVersion: 3, deletedNodeId: "node-2" },
    });
    expect(revalidatePath).toHaveBeenNthCalledWith(1, "/projects");
    expect(revalidatePath).toHaveBeenNthCalledWith(2, "/team-projects");
  });

  it("distinguishes an expired session from a management save failure", async () => {
    vi.mocked(requireUser).mockRejectedValue({ code: "UNAUTHENTICATED" });

    await expect(
      deleteProjectNodeAction({
        projectId: "project-1",
        nodeId: "node-2",
        expectedVersion: 2,
      }),
    ).resolves.toEqual({
      ok: false,
      code: "UNAUTHENTICATED",
      message: "登录状态已失效，请重新登录",
    });
    expect(deleteProjectNode).not.toHaveBeenCalled();
  });

  it("keeps an unexpected management rejection classified as SAVE_FAILED", async () => {
    vi.mocked(deleteProjectNode).mockRejectedValue(new Error("database offline"));

    await expect(
      deleteProjectNodeAction({
        projectId: "project-1",
        nodeId: "node-2",
        expectedVersion: 2,
      }),
    ).resolves.toEqual({
      ok: false,
      code: "SAVE_FAILED",
      message: "保存失败，请重试",
    });
  });
});
