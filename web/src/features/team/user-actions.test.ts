import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/authorization";
import {
  createUser,
  deleteUser,
  resetPassword,
  setUserActive,
  updateUserRole,
  UserServiceError,
} from "@/features/team/server/user-service";
import {
  createUserAction,
  deleteUserAction,
  resetPasswordAction,
  setUserActiveAction,
  updateUserRoleAction,
} from "./user-actions";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/authorization", () => ({ requireUser: vi.fn() }));
vi.mock("@/features/team/server/user-service", () => ({
  createUser: vi.fn(),
  deleteUser: vi.fn(),
  resetPassword: vi.fn(),
  setUserActive: vi.fn(),
  updateUserRole: vi.fn(),
  UserServiceError: class UserServiceError extends Error {
    constructor(readonly code: string) {
      super(code);
    }
  },
}));

const actor = { id: "admin-1", role: "ADMIN" as const, teamId: "team-1" };
const user = {
  id: "member-1",
  name: "王明",
  login: "wang.ming",
  role: "MEMBER" as const,
  active: true,
  managerId: null,
  departmentId: null,
  createdAt: new Date("2026-07-22T08:00:00.000Z"),
  updatedAt: new Date("2026-07-22T08:00:00.000Z"),
};

describe("team user actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(requireUser).mockResolvedValue(actor);
    vi.mocked(createUser).mockResolvedValue(user);
    vi.mocked(updateUserRole).mockResolvedValue({ ...user, role: "SUPERVISOR" });
    vi.mocked(resetPassword).mockResolvedValue(user);
    vi.mocked(setUserActive).mockResolvedValue({ ...user, active: false });
  });

  it("creates a user and refreshes the team page", async () => {
    const result = await createUserAction({
      name: "王明",
      login: "wang.ming",
      password: "ChangeMe123!",
      role: "MEMBER",
    });

    expect(createUser).toHaveBeenCalledWith(actor, {
      name: "王明",
      login: "wang.ming",
      password: "ChangeMe123!",
      role: "MEMBER",
    });
    expect(revalidatePath).toHaveBeenCalledWith("/team");
    expect(result).toEqual({ ok: true, user });
  });

  it("rejects invalid form values as a typed Chinese result", async () => {
    await expect(
      createUserAction({ name: "", login: "bad login", password: "short", role: "MEMBER" }),
    ).resolves.toEqual({
      ok: false,
      code: "VALIDATION_ERROR",
      message: "请检查成员信息后重试",
    });
    expect(createUser).not.toHaveBeenCalled();
  });

  it("does not leak details when a reset password exceeds bcrypt's byte limit", async () => {
    await expect(
      resetPasswordAction({ userId: "member-1", password: "密".repeat(25) }),
    ).resolves.toEqual({
      ok: false,
      code: "VALIDATION_ERROR",
      message: "请检查成员信息后重试",
    });
    expect(resetPassword).not.toHaveBeenCalled();
  });

  it.each([
    [
      () => updateUserRoleAction({ userId: "member-1", role: "SUPERVISOR" }),
      updateUserRole,
    ],
    [
      () => resetPasswordAction({ userId: "member-1", password: "A-new-password-123" }),
      resetPassword,
    ],
    [
      () => setUserActiveAction({ userId: "member-1", active: false }),
      setUserActive,
    ],
    [
      () => deleteUserAction({ userId: "member-1" }),
      deleteUser,
    ],
  ])("runs an authenticated mutation and refreshes /team", async (run, service) => {
    const result = await run();
    expect(requireUser).toHaveBeenCalledOnce();
    expect(service).toHaveBeenCalledOnce();
    expect(revalidatePath).toHaveBeenCalledWith("/team");
    expect(result.ok).toBe(true);
  });

  it("maps service and authorization failures to stable Chinese messages", async () => {
    vi.mocked(setUserActive).mockRejectedValueOnce(
      new UserServiceError("CANNOT_DISABLE_SELF"),
    );
    await expect(
      setUserActiveAction({ userId: "admin-1", active: false }),
    ).resolves.toEqual({
      ok: false,
      code: "CANNOT_DISABLE_SELF",
      message: "不能停用当前登录账号",
    });

    vi.mocked(requireUser).mockRejectedValueOnce({ code: "FORBIDDEN" });
    await expect(
      resetPasswordAction({ userId: "member-1", password: "A-new-password-123" }),
    ).resolves.toEqual({
      ok: false,
      code: "FORBIDDEN",
      message: "无权维护团队成员",
    });
  });

  it("maps a revoked session to a stable non-leaking authentication result", async () => {
    vi.mocked(requireUser).mockRejectedValueOnce({ code: "UNAUTHENTICATED" });

    await expect(
      setUserActiveAction({ userId: "admin-1", active: true }),
    ).resolves.toEqual({
      ok: false,
      code: "UNAUTHENTICATED",
      message: "登录状态已失效，请重新登录",
    });
    expect(setUserActive).not.toHaveBeenCalled();
  });

  it("turns an unexpected rejection into SAVE_FAILED", async () => {
    vi.mocked(updateUserRole).mockRejectedValueOnce(new Error("database offline"));

    await expect(
      updateUserRoleAction({ userId: "member-1", role: "SUPERVISOR" }),
    ).resolves.toEqual({
      ok: false,
      code: "SAVE_FAILED",
      message: "保存失败，请稍后重试",
    });
  });
});
