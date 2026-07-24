import { hash } from "bcryptjs";
import { authorizeCredentials } from "./authorize-credentials";

const { findUnique } = vi.hoisted(() => ({ findUnique: vi.fn() }));

vi.mock("@/lib/db", () => ({ db: { user: { findUnique } } }));

describe("authorizeCredentials", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects an inactive user even when the password is correct", async () => {
    findUnique.mockResolvedValue({
      id: "user-1",
      name: "停用成员",
      login: "inactive.member",
      passwordHash: await hash("ChangeMe123!", 4),
      role: "MEMBER",
      teamId: "team-1",
      active: false,
    });

    await expect(
      authorizeCredentials({ login: "inactive.member", password: "ChangeMe123!" }),
    ).resolves.toBeNull();
  });

  it("returns only safe session fields for an active user", async () => {
    findUnique.mockResolvedValue({
      id: "user-1",
      name: "正常成员",
      login: "active.member",
      passwordHash: await hash("ChangeMe123!", 4),
      role: "MEMBER",
      teamId: "team-1",
      sessionVersion: 3,
      active: true,
    });

    await expect(
      authorizeCredentials({ login: "active.member", password: "ChangeMe123!" }),
    ).resolves.toEqual({
      id: "user-1",
      name: "正常成员",
      sessionVersion: 3,
    });
  });

  it("rejects a different suffix when bcrypt would truncate both after 72 bytes", async () => {
    const storedPassword = `${"a".repeat(72)}-stored-suffix`;
    const attemptedPassword = `${"a".repeat(72)}-different-suffix`;
    findUnique.mockResolvedValue({
      id: "user-1",
      name: "正常成员",
      passwordHash: await hash(storedPassword, 4),
      sessionVersion: 0,
      active: true,
    });

    await expect(
      authorizeCredentials({ login: "active.member", password: attemptedPassword }),
    ).resolves.toBeNull();
  });

  it("rejects multi-byte passwords over 72 bytes before querying the user", async () => {
    await expect(
      authorizeCredentials({ login: "active.member", password: "密".repeat(25) }),
    ).resolves.toBeNull();
    expect(findUnique).not.toHaveBeenCalled();
  });

  it("still authenticates a matching legacy password shorter than ten characters", async () => {
    findUnique.mockResolvedValue({
      id: "user-1",
      name: "旧账号",
      passwordHash: await hash("old-pass", 4),
      sessionVersion: 5,
      active: true,
    });

    await expect(
      authorizeCredentials({ login: "legacy.member", password: "old-pass" }),
    ).resolves.toEqual({ id: "user-1", name: "旧账号", sessionVersion: 5 });
  });

  it("rejects a soft-deleted user even when the password is correct", async () => {
    findUnique.mockResolvedValue({
      id: "user-1",
      name: "已删除成员",
      login: "deleted.member",
      passwordHash: await hash("ChangeMe123!", 4),
      role: "MEMBER",
      teamId: "team-1",
      active: true,
      deletedAt: new Date("2026-07-23T00:00:00.000Z"),
    });

    await expect(
      authorizeCredentials({ login: "deleted.member", password: "ChangeMe123!" }),
    ).resolves.toBeNull();
  });
});
