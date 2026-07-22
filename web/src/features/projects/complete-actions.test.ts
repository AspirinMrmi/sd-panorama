import { revalidatePath } from "next/cache";
import {
  completeProject,
  restoreProject,
} from "@/features/projects/server/complete-project";
import { ApplicationError } from "@/lib/application-error";
import { requireUser, type Actor } from "@/lib/authorization";
import {
  completeProjectAction,
  restoreProjectAction,
} from "./complete-actions";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/authorization", () => ({ requireUser: vi.fn() }));
vi.mock("@/features/projects/server/complete-project", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/features/projects/server/complete-project")
  >();
  return {
    ...actual,
    completeProject: vi.fn(),
    restoreProject: vi.fn(),
  };
});

const actor: Actor = { id: "member-1", role: "MEMBER", teamId: "team-1" };
const input = { projectId: "project-1", expectedVersion: 5 };
const completedResult = {
  projectId: "project-1",
  projectVersion: 6,
  status: "COMPLETED" as const,
  completedAt: new Date("2026-07-22T06:30:00.000Z"),
};

describe("project completion actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireUser).mockResolvedValue(actor);
    vi.mocked(completeProject).mockResolvedValue(completedResult);
    vi.mocked(restoreProject).mockResolvedValue({
      ...completedResult,
      projectVersion: 7,
      status: "ACTIVE",
      completedAt: null,
    });
  });

  it("completes a project and refreshes personal, team, and archive routes", async () => {
    await expect(completeProjectAction(input)).resolves.toEqual({
      ok: true,
      result: completedResult,
    });

    expect(completeProject).toHaveBeenCalledWith(actor, input);
    expect(revalidatePath).toHaveBeenNthCalledWith(1, "/projects");
    expect(revalidatePath).toHaveBeenNthCalledWith(2, "/team-projects");
    expect(revalidatePath).toHaveBeenNthCalledWith(3, "/completed");
  });

  it("maps open nodes and version conflicts to actionable Chinese messages", async () => {
    vi.mocked(completeProject).mockRejectedValueOnce(
      new ApplicationError("PROJECT_HAS_OPEN_NODES"),
    );
    await expect(completeProjectAction(input)).resolves.toEqual({
      ok: false,
      code: "PROJECT_HAS_OPEN_NODES",
      message: "项目仍有未完成节点，请刷新后检查",
    });

    vi.mocked(completeProject).mockRejectedValueOnce(
      new ApplicationError("VERSION_CONFLICT"),
    );
    await expect(completeProjectAction(input)).resolves.toEqual({
      ok: false,
      code: "VERSION_CONFLICT",
      message: "数据已被他人更新，请刷新后重试",
    });
  });

  it("keeps a committed completion successful when refresh fails", async () => {
    vi.mocked(revalidatePath).mockImplementationOnce(() => {
      throw new Error("cache unavailable");
    });

    await expect(completeProjectAction(input)).resolves.toEqual({
      ok: true,
      result: completedResult,
    });
    expect(revalidatePath).toHaveBeenCalledTimes(3);
  });

  it("restores through the authenticated actor and refreshes all project views", async () => {
    const result = await restoreProjectAction({
      projectId: "project-1",
      expectedVersion: 6,
    });

    expect(restoreProject).toHaveBeenCalledWith(actor, {
      projectId: "project-1",
      expectedVersion: 6,
    });
    expect(result).toMatchObject({ ok: true, result: { status: "ACTIVE" } });
    expect(revalidatePath).toHaveBeenCalledTimes(3);
  });

  it("rejects malformed input before calling a service", async () => {
    await expect(
      completeProjectAction({ projectId: "", expectedVersion: 0 }),
    ).resolves.toEqual({
      ok: false,
      code: "VALIDATION_ERROR",
      message: "请刷新后重试",
    });
    expect(completeProject).not.toHaveBeenCalled();
  });

  it("returns a distinct result when the session expires at mutation time", async () => {
    vi.mocked(requireUser).mockRejectedValue({ code: "UNAUTHENTICATED" });

    await expect(completeProjectAction(input)).resolves.toEqual({
      ok: false,
      code: "UNAUTHENTICATED",
      message: "登录状态已失效，请重新登录",
    });
    expect(completeProject).not.toHaveBeenCalled();
  });

  it("does not turn an unexpected failure into an authentication result", async () => {
    vi.mocked(completeProject).mockRejectedValue(new Error("database offline"));

    await expect(completeProjectAction(input)).resolves.toEqual({
      ok: false,
      code: "SAVE_FAILED",
      message: "操作失败，请重试",
    });
  });
});
