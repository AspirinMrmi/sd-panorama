import { revalidatePath } from "next/cache";
import { listProjectAudit } from "@/features/audit/server/audit-queries";
import { deleteProjectNode } from "@/features/projects/server/manage-project";
import { ApplicationError } from "@/lib/application-error";
import { requireUser } from "@/lib/authorization";
import { deleteProjectNodeAction } from "./manage-actions";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/authorization", () => ({ requireUser: vi.fn() }));
vi.mock("@/features/audit/server/audit-queries", () => ({
  listProjectAudit: vi.fn(),
}));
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
    expect(listProjectAudit).not.toHaveBeenCalled();
  });

  it("returns fresh audit data and revalidates personal and team projects after success", async () => {
    vi.mocked(deleteProjectNode).mockResolvedValue({
      projectVersion: 3,
      deletedNodeId: "node-2",
    });
    vi.mocked(listProjectAudit).mockResolvedValue([]);

    await expect(
      deleteProjectNodeAction({
        projectId: "project-1",
        nodeId: "node-2",
        expectedVersion: 2,
      }),
    ).resolves.toEqual({
      ok: true,
      result: { projectVersion: 3, deletedNodeId: "node-2" },
      audits: [],
    });
    expect(listProjectAudit).toHaveBeenCalledWith(
      expect.objectContaining({ id: "member-1" }),
      "project-1",
    );
    expect(revalidatePath).toHaveBeenNthCalledWith(1, "/projects");
    expect(revalidatePath).toHaveBeenNthCalledWith(2, "/team-projects");
  });

  it("keeps a committed mutation successful when audit refresh rejects", async () => {
    vi.mocked(deleteProjectNode).mockResolvedValue({
      projectVersion: 3,
      deletedNodeId: "node-2",
    });
    vi.mocked(listProjectAudit).mockRejectedValue(new Error("audit unavailable"));

    await expect(
      deleteProjectNodeAction({
        projectId: "project-1",
        nodeId: "node-2",
        expectedVersion: 2,
      }),
    ).resolves.toEqual({
      ok: true,
      result: { projectVersion: 3, deletedNodeId: "node-2" },
      audits: [],
      auditRefreshFailed: true,
    });
    expect(revalidatePath).toHaveBeenNthCalledWith(1, "/projects");
    expect(revalidatePath).toHaveBeenNthCalledWith(2, "/team-projects");
    expect(vi.mocked(revalidatePath).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(listProjectAudit).mock.invocationCallOrder[0],
    );
  });
});
