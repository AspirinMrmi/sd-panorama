import { revalidatePath } from "next/cache";
import { updateNode } from "@/features/timeline/server/update-node";
import { ApplicationError } from "@/lib/application-error";
import { requireUser, type Actor } from "@/lib/authorization";
import { updateNodeAction } from "./actions";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/authorization", () => ({ requireUser: vi.fn() }));
vi.mock("@/features/timeline/server/update-node", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/features/timeline/server/update-node")
  >();
  return { ...actual, updateNode: vi.fn() };
});

const actor: Actor = { id: "member-1", role: "MEMBER", teamId: "team-1" };
const input = {
  projectId: "project-1",
  nodeId: "node-1",
  expectedVersion: 1,
  status: "COMPLETED" as const,
};
const serviceResult = {
  projectVersion: 2,
  changedNodes: [
    {
      id: "node-1",
      status: "COMPLETED" as const,
      plannedCompletedAt: null,
      actualCompletedAt: new Date("2026-07-22T02:30:00.000Z"),
    },
  ],
  shouldPromptProjectCompletion: false,
};

describe("updateNodeAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireUser).mockResolvedValue(actor);
    vi.mocked(updateNode).mockResolvedValue(serviceResult);
  });

  it("authenticates, updates the node, and revalidates personal and team projects", async () => {
    const result = await updateNodeAction(input);

    expect(requireUser).toHaveBeenCalledOnce();
    expect(updateNode).toHaveBeenCalledWith(actor, input);
    expect(revalidatePath).toHaveBeenNthCalledWith(1, "/projects");
    expect(revalidatePath).toHaveBeenNthCalledWith(2, "/team-projects");
    expect(result).toEqual({ ok: true, result: serviceResult });
  });

  it("keeps a committed update successful when one cache invalidation throws", async () => {
    vi.mocked(revalidatePath).mockImplementationOnce(() => {
      throw new Error("cache unavailable");
    });

    await expect(updateNodeAction(input)).resolves.toEqual({
      ok: true,
      result: serviceResult,
    });
    expect(revalidatePath).toHaveBeenNthCalledWith(1, "/projects");
    expect(revalidatePath).toHaveBeenNthCalledWith(2, "/team-projects");
  });

  it("rejects an unsupported status before calling the service", async () => {
    const result = await updateNodeAction({
      ...input,
      status: "CANCELLED",
    } as never);

    expect(result).toEqual({
      ok: false,
      code: "VALIDATION_ERROR",
      message: "请检查节点修改内容",
    });
    expect(updateNode).not.toHaveBeenCalled();
  });

  it("returns a refresh instruction for version conflicts", async () => {
    vi.mocked(updateNode).mockRejectedValue(
      new ApplicationError("VERSION_CONFLICT"),
    );

    const result = await updateNodeAction(input);

    expect(result).toEqual({
      ok: false,
      code: "VERSION_CONFLICT",
      message: "数据已被他人更新，请刷新后重试",
    });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("distinguishes an expired session from a save failure", async () => {
    vi.mocked(requireUser).mockRejectedValue({ code: "UNAUTHENTICATED" });

    await expect(updateNodeAction(input)).resolves.toEqual({
      ok: false,
      code: "UNAUTHENTICATED",
      message: "登录状态已失效，请重新登录",
    });
    expect(updateNode).not.toHaveBeenCalled();
  });

  it("keeps an unexpected rejection classified as SAVE_FAILED", async () => {
    vi.mocked(updateNode).mockRejectedValue(new Error("database offline"));

    await expect(updateNodeAction(input)).resolves.toEqual({
      ok: false,
      code: "SAVE_FAILED",
      message: "保存失败，请重试",
    });
  });
});
