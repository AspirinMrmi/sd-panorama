import { listProjectAudit } from "@/features/audit/server/audit-queries";
import { ApplicationError } from "@/lib/application-error";
import { requireUser, type Actor } from "@/lib/authorization";
import { loadProjectAuditAction } from "./actions";

vi.mock("@/lib/authorization", () => ({ requireUser: vi.fn() }));
vi.mock("@/features/audit/server/audit-queries", () => ({
  listProjectAudit: vi.fn(),
}));

const actor: Actor = { id: "member-1", role: "MEMBER", teamId: "team-1" };
const events = [
  {
    id: "audit-1",
    actorName: "林悦",
    action: "PROJECT_METADATA_UPDATED",
    actionLabel: "编辑项目资料",
    summary: "项目名称：旧名称 → 新名称",
    createdAt: "2026-07-22T02:30:00.000Z",
  },
];

describe("loadProjectAuditAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireUser).mockResolvedValue(actor);
    vi.mocked(listProjectAudit).mockResolvedValue(events);
  });

  it("authenticates and delegates project access enforcement to the query", async () => {
    await expect(loadProjectAuditAction("project-1")).resolves.toEqual({
      ok: true,
      events,
    });
    expect(requireUser).toHaveBeenCalledOnce();
    expect(listProjectAudit).toHaveBeenCalledWith(actor, "project-1");
  });

  it("returns explicit authentication and permission failures", async () => {
    vi.mocked(requireUser).mockRejectedValueOnce({ code: "UNAUTHENTICATED" });
    await expect(loadProjectAuditAction("project-1")).resolves.toEqual({
      ok: false,
      code: "UNAUTHENTICATED",
      message: "登录状态已失效，请重新登录",
    });

    vi.mocked(listProjectAudit).mockRejectedValueOnce(
      new ApplicationError("FORBIDDEN"),
    );
    await expect(loadProjectAuditAction("project-1")).resolves.toEqual({
      ok: false,
      code: "FORBIDDEN",
      message: "无权查看该项目的操作记录",
    });
  });

  it("keeps malformed input and unknown failures distinct", async () => {
    await expect(loadProjectAuditAction("")).resolves.toEqual({
      ok: false,
      code: "VALIDATION_ERROR",
      message: "项目参数无效，请刷新后重试",
    });
    expect(requireUser).not.toHaveBeenCalled();

    vi.mocked(listProjectAudit).mockRejectedValueOnce(
      new Error("database offline"),
    );
    await expect(loadProjectAuditAction("project-1")).resolves.toEqual({
      ok: false,
      code: "SAVE_FAILED",
      message: "操作记录加载失败，请重试",
    });
  });
});
