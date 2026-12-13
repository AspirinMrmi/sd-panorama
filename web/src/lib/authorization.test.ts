import {
  assertAdmin,
  assertProjectAccess,
  assertProjectWriteAccess,
  assertSupervisor,
  AuthenticationError,
  AuthorizationError,
  isAuthenticationError,
  requireUser,
  type Actor,
} from "./authorization";
import { createUser } from "@/features/team/server/user-service";

const { readSessionTokenMock, findUnique, cookiesGetMock } = vi.hoisted(() => ({
  readSessionTokenMock: vi.fn(),
  findUnique: vi.fn(),
  cookiesGetMock: vi.fn(),
}));

vi.mock("@/features/auth/server/read-session-token", () => ({
  readSessionToken: readSessionTokenMock,
}));
vi.mock("@/lib/db", () => ({ db: { user: { findUnique } } }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: cookiesGetMock }),
}));

describe("requireUser", () => {
  const originalDemoMode = process.env.DEMO_MODE;

  beforeEach(() => {
    vi.clearAllMocks();
    cookiesGetMock.mockReturnValue(undefined);
  });

  afterEach(() => {
    if (originalDemoMode === undefined) delete process.env.DEMO_MODE;
    else process.env.DEMO_MODE = originalDemoMode;
  });

  function staleSession(
    role: Actor["role"] = "ADMIN",
    teamId = "old-team",
    sessionVersion = 0,
  ) {
    return {
      id: "user-1",
      name: "旧会话",
      role,
      teamId,
      sessionVersion,
    };
  }

  it("uses the database role and team instead of stale JWT claims", async () => {
    readSessionTokenMock.mockResolvedValue(staleSession("ADMIN", "team-1"));
    findUnique.mockResolvedValue({
      id: "user-1",
      name: "当前成员",
      role: "MEMBER",
      teamId: "team-2",
      active: true,
      sessionVersion: 0,
    });

    const actor = await requireUser();

    expect(findUnique).toHaveBeenCalledWith({
      where: { id: "user-1" },
      select: {
        id: true,
        name: true,
        avatar: true,
        role: true,
        teamId: true,
        active: true,
        sessionVersion: true,
        deletedAt: true,
      },
    });
    expect(actor).toEqual({
      id: "user-1",
      name: "当前成员",
      avatar: null,
      role: "MEMBER",
      teamId: "team-2",
    });
    expect(() => assertAdmin(actor)).toThrow(AuthorizationError);
    expect(() =>
      assertProjectAccess(actor, { ownerId: "user-1", teamId: "team-1" }),
    ).toThrow(AuthorizationError);
  });

  it("rejects an admin service after the database has downgraded the old JWT admin", async () => {
    readSessionTokenMock.mockResolvedValue(staleSession("ADMIN", "team-1"));
    findUnique.mockResolvedValue({
      id: "user-1",
      name: "已降级成员",
      role: "MEMBER",
      teamId: "team-1",
      active: true,
      sessionVersion: 0,
    });

    await expect(
      createUser(await requireUser(), {
        name: "越权创建",
        login: "forbidden.create",
        password: "ChangeMe123!",
        role: "MEMBER",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("rejects template supervision after a stale supervisor is demoted or moved", async () => {
    readSessionTokenMock.mockResolvedValue(staleSession("SUPERVISOR", "team-1"));
    findUnique.mockResolvedValue({
      id: "user-1",
      name: "已调整成员",
      role: "MEMBER",
      teamId: "team-2",
      active: true,
      sessionVersion: 0,
    });

    const actor = await requireUser();
    expect(() => assertSupervisor(actor)).toThrow(AuthorizationError);
  });

  it("applies a current supervisor promotion to template permissions", async () => {
    readSessionTokenMock.mockResolvedValue(staleSession("MEMBER", "team-1"));
    findUnique.mockResolvedValue({
      id: "user-1",
      name: "当前主管",
      role: "SUPERVISOR",
      teamId: "team-2",
      active: true,
      sessionVersion: 0,
    });

    const actor = await requireUser();
    expect(() => assertSupervisor(actor)).not.toThrow();
  });

  it("prevents a disabled stale admin from obtaining an actor to reactivate itself", async () => {
    readSessionTokenMock.mockResolvedValue(staleSession());
    findUnique.mockResolvedValue({
      id: "user-1",
      name: "停用管理员",
      role: "ADMIN",
      teamId: "old-team",
      active: false,
      sessionVersion: 1,
    });

    await expect(requireUser()).rejects.toEqual(new AuthenticationError());
  });

  it("rejects an active user when the JWT session version is stale", async () => {
    readSessionTokenMock.mockResolvedValue(staleSession("MEMBER", "team-1", 2));
    findUnique.mockResolvedValue({
      id: "user-1",
      name: "已重置密码成员",
      role: "MEMBER",
      teamId: "team-1",
      active: true,
      sessionVersion: 3,
    });

    await expect(requireUser()).rejects.toEqual(new AuthenticationError());
  });

  it("rejects a soft-deleted user", async () => {
    readSessionTokenMock.mockResolvedValue(staleSession());
    findUnique.mockResolvedValue({
      id: "user-1",
      name: "已删除成员",
      role: "MEMBER",
      teamId: "old-team",
      active: true,
      sessionVersion: 0,
      deletedAt: new Date("2026-07-23T00:00:00.000Z"),
    });

    await expect(requireUser()).rejects.toEqual(new AuthenticationError());
  });

  it("rejects a deleted user and a session without a stable user id", async () => {
    readSessionTokenMock.mockResolvedValueOnce(staleSession());
    findUnique.mockResolvedValueOnce(null);
    await expect(requireUser()).rejects.toMatchObject({ code: "UNAUTHENTICATED" });

    readSessionTokenMock.mockResolvedValueOnce(null);
    await expect(requireUser()).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  });

  it("propagates a database failure for a valid session", async () => {
    const databaseError = new Error("database unavailable");
    readSessionTokenMock.mockResolvedValue(staleSession("MEMBER", "team-1"));
    findUnique.mockRejectedValue(databaseError);

    await expect(requireUser()).rejects.toBe(databaseError);
  });

  it("keeps a current active member working", async () => {
    readSessionTokenMock.mockResolvedValue(staleSession("MEMBER", "team-1"));
    findUnique.mockResolvedValue({
      id: "user-1",
      name: "当前成员",
      role: "MEMBER",
      teamId: "team-1",
      active: true,
      sessionVersion: 0,
    });

    await expect(requireUser()).resolves.toEqual({
      id: "user-1",
      name: "当前成员",
      avatar: null,
      role: "MEMBER",
      teamId: "team-1",
    });
  });

  it("prioritizes demo account over existing session cookies when DEMO_MODE=true", async () => {
    readSessionTokenMock.mockResolvedValue(staleSession("SUPERVISOR", "old-team"));
    process.env.DEMO_MODE = "true";
    cookiesGetMock.mockReturnValue({ value: "member" });
    findUnique.mockResolvedValueOnce({
      id: "demo-member-1",
      name: "陈序",
      role: "MEMBER",
      teamId: "demo-team",
      active: true,
      deletedAt: null,
    });

    await expect(requireUser()).resolves.toEqual({
      id: "demo-member-1",
      name: "陈序",
      avatar: null,
      role: "MEMBER",
      teamId: "demo-team",
    });
    expect(readSessionTokenMock).not.toHaveBeenCalled();
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: "demo-member-1" },
      select: {
        id: true,
        name: true,
        avatar: true,
        role: true,
        teamId: true,
        active: true,
        deletedAt: true,
      },
    });

    findUnique.mockResolvedValueOnce(null);
    await expect(requireUser()).rejects.toEqual(new AuthenticationError());

    delete process.env.DEMO_MODE;
    readSessionTokenMock.mockResolvedValueOnce(null);
    await expect(requireUser()).rejects.toEqual(new AuthenticationError());
  });
});

describe("isAuthenticationError", () => {
  it("recognizes typed and structured unauthenticated errors without reading messages", () => {
    expect(isAuthenticationError(new AuthenticationError())).toBe(true);
    expect(isAuthenticationError({ code: "UNAUTHENTICATED" })).toBe(true);
    expect(
      isAuthenticationError({ code: "OTHER", message: "UNAUTHENTICATED" }),
    ).toBe(false);
    expect(isAuthenticationError(new Error("UNAUTHENTICATED"))).toBe(false);
  });
});

describe("assertProjectAccess", () => {
  const cases: Array<{
    name: string;
    actor: Actor;
    project: { ownerId: string; teamId: string };
    allowed: boolean;
  }> = [
    {
      name: "allows a member to access an owned project",
      actor: { id: "u1", role: "MEMBER", teamId: "t1" },
      project: { ownerId: "u1", teamId: "t1" },
      allowed: true,
    },
    {
      name: "rejects a member reading a peer project",
      actor: { id: "u1", role: "MEMBER", teamId: "t1" },
      project: { ownerId: "u2", teamId: "t1" },
      allowed: false,
    },
    {
      name: "allows a supervisor inside the same team",
      actor: { id: "s1", role: "SUPERVISOR", teamId: "t1" },
      project: { ownerId: "u2", teamId: "t1" },
      allowed: true,
    },
    {
      name: "allows an admin to access an owned project",
      actor: { id: "a1", role: "ADMIN", teamId: "t1" },
      project: { ownerId: "a1", teamId: "t1" },
      allowed: true,
    },
    {
      name: "rejects an admin reading a peer project",
      actor: { id: "a1", role: "ADMIN", teamId: "t1" },
      project: { ownerId: "u1", teamId: "t1" },
      allowed: false,
    },
  ];

  it.each(cases)("$name", ({ actor, project, allowed }) => {
    const access = () => assertProjectAccess(actor, project);

    if (allowed) {
      expect(access).not.toThrow();
    } else {
      expect(access).toThrow(AuthorizationError);
    }
  });

  it("rejects cross-team access for every role", () => {
    const roles: Actor["role"][] = ["MEMBER", "SUPERVISOR", "ADMIN"];

    for (const role of roles) {
      expect(() =>
        assertProjectAccess(
          { id: "u1", role, teamId: "t1" },
          { ownerId: "u1", teamId: "t2" },
        ),
      ).toThrow(AuthorizationError);
    }
  });
});

describe("assertProjectWriteAccess", () => {
  const cases: Array<{
    name: string;
    actor: Actor;
    project: { ownerId: string; teamId: string };
    allowed: boolean;
  }> = [
    {
      name: "allows a member to write an owned project",
      actor: { id: "u1", role: "MEMBER", teamId: "t1" },
      project: { ownerId: "u1", teamId: "t1" },
      allowed: true,
    },
    {
      name: "rejects a member editing a peer project",
      actor: { id: "u1", role: "MEMBER", teamId: "t1" },
      project: { ownerId: "u2", teamId: "t1" },
      allowed: false,
    },
    {
      name: "rejects a supervisor editing a subordinate's project",
      actor: { id: "s1", role: "SUPERVISOR", teamId: "t1" },
      project: { ownerId: "u2", teamId: "t1" },
      allowed: false,
    },
    {
      name: "allows a supervisor to edit their own project",
      actor: { id: "s1", role: "SUPERVISOR", teamId: "t1" },
      project: { ownerId: "s1", teamId: "t1" },
      allowed: true,
    },
    {
      name: "allows an admin to write an owned project",
      actor: { id: "a1", role: "ADMIN", teamId: "t1" },
      project: { ownerId: "a1", teamId: "t1" },
      allowed: true,
    },
    {
      name: "rejects an admin editing a peer project",
      actor: { id: "a1", role: "ADMIN", teamId: "t1" },
      project: { ownerId: "u1", teamId: "t1" },
      allowed: false,
    },
  ];

  it.each(cases)("$name", ({ actor, project, allowed }) => {
    const write = () => assertProjectWriteAccess(actor, project);

    if (allowed) {
      expect(write).not.toThrow();
    } else {
      expect(write).toThrow(AuthorizationError);
    }
  });

  it("rejects cross-team writes for every role", () => {
    const roles: Actor["role"][] = ["MEMBER", "SUPERVISOR", "ADMIN"];

    for (const role of roles) {
      expect(() =>
        assertProjectWriteAccess(
          { id: "u1", role, teamId: "t1" },
          { ownerId: "u1", teamId: "t2" },
        ),
      ).toThrow(AuthorizationError);
    }
  });
});

describe("role guards", () => {
  const member: Actor = { id: "u1", role: "MEMBER", teamId: "t1" };
  const supervisor: Actor = { id: "s1", role: "SUPERVISOR", teamId: "t1" };
  const admin: Actor = { id: "a1", role: "ADMIN", teamId: "t1" };

  it("allows only supervisors through the supervisor guard", () => {
    expect(() => assertSupervisor(supervisor)).not.toThrow();
    expect(() => assertSupervisor(member)).toThrow(AuthorizationError);
    expect(() => assertSupervisor(admin)).toThrow(AuthorizationError);
  });

  it("allows only admins through the admin guard", () => {
    expect(() => assertAdmin(admin)).not.toThrow();
    expect(() => assertAdmin(member)).toThrow(AuthorizationError);
    expect(() => assertAdmin(supervisor)).toThrow(AuthorizationError);
  });

  it("uses the stable forbidden error code", () => {
    expect(new AuthorizationError()).toMatchObject({ code: "FORBIDDEN" });
  });
});
