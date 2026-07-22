import {
  assertAdmin,
  assertProjectAccess,
  assertSupervisor,
  AuthorizationError,
  type Actor,
} from "./authorization";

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
