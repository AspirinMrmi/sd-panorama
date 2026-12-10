import { compare } from "bcryptjs";
import type { Role } from "@/generated/prisma/enums";
import { AuthorizationError } from "@/lib/authorization";
import type { Actor } from "@/lib/authorization";
import {
  assignSupervisorDepartment,
  createUser,
  deleteUser,
  listTeamUsers,
  reorderTeamUsers,
  resetPassword,
  setUserActive,
  updateUserManager,
  updateUserRole,
  UserServiceError,
} from "./user-service";

type StoredUser = {
  id: string;
  name: string;
  login: string;
  passwordHash: string;
  role: Role;
  active: boolean;
  managerId: string | null;
  departmentId: string | null;
  sessionVersion: number;
  sortOrder: number;
  teamId: string;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

type StoredDepartment = {
  id: string;
  name: string;
  teamId: string;
  createdAt: Date;
  updatedAt: Date;
};

const { state, transaction, dbMock } = vi.hoisted(() => {
  const state = {
    users: [] as StoredUser[],
    departments: [] as StoredDepartment[],
    nextId: 1,
    nextDeptId: 1,
  };
  const safeSelect = (user: StoredUser, select?: Record<string, boolean>) => {
    if (!select) return { ...user };
    return Object.fromEntries(
      Object.entries(select)
        .filter(([, included]) => included)
        .map(([key]) => [key, user[key as keyof StoredUser]]),
    );
  };
  const matches = (user: StoredUser, where: Record<string, unknown>): boolean =>
    Object.entries(where).every(([key, value]) => {
      if (key === "OR") {
        return Array.isArray(value) && value.some((clause) => matches(user, clause));
      }
      if (
        value &&
        typeof value === "object" &&
        !Array.isArray(value)
      ) {
        if ("in" in value && Array.isArray((value as { in: unknown }).in)) {
          return ((value as { in: unknown[] }).in as unknown[]).includes(
            user[key as keyof StoredUser],
          );
        }
        if ("not" in value) {
          return user[key as keyof StoredUser] !== (value as { not: unknown }).not;
        }
      }
      return user[key as keyof StoredUser] === value;
    });

  const deptMatches = (
    department: StoredDepartment,
    where: Record<string, unknown>,
  ): boolean =>
    Object.entries(where).every(([key, value]) => {
      if (
        value &&
        typeof value === "object" &&
        !Array.isArray(value) &&
        "in" in value &&
        Array.isArray((value as { in: unknown }).in)
      ) {
        return ((value as { in: unknown[] }).in as unknown[]).includes(
          department[key as keyof StoredDepartment],
        );
      }
      return department[key as keyof StoredDepartment] === value;
    });

  const transaction = {
    user: {
      findMany: vi.fn(async ({ where, select, orderBy }) => {
        const users = state.users.filter((user) => matches(user, where));
        if (orderBy) users.sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));
        return users.map((user) => safeSelect(user, select));
      }),
      findFirst: vi.fn(async ({ where, select }) => {
        const user = state.users.find((candidate) => matches(candidate, where));
        return user ? safeSelect(user, select) : null;
      }),
      count: vi.fn(async ({ where }) =>
        state.users.filter((user) => matches(user, where)).length,
      ),
      create: vi.fn(async ({ data, select }) => {
        if (state.users.some((user) => user.login === data.login)) {
          throw { code: "P2002", meta: { target: ["login"] } };
        }
        const now = new Date("2026-07-22T08:00:00.000Z");
        const user: StoredUser = {
          id: `user-${state.nextId++}`,
          active: true,
          sessionVersion: 0,
          sortOrder: 0,
          departmentId: null,
          deletedAt: null,
          createdAt: now,
          updatedAt: now,
          ...data,
        };
        state.users.push(user);
        return safeSelect(user, select);
      }),
      update: vi.fn(async ({ where, data, select }) => {
        const user = state.users.find((candidate) => candidate.id === where.id);
        if (!user) throw new Error("missing test user");
        Object.assign(user, data, { updatedAt: new Date("2026-07-22T09:00:00.000Z") });
        return safeSelect(user, select);
      }),
      updateMany: vi.fn(async ({ where, data }) => {
        const user = state.users.find((candidate) => matches(candidate, where));
        if (!user) return { count: 0 };
        const nextData = { ...data };
        if (
          typeof nextData.sessionVersion === "object" &&
          nextData.sessionVersion !== null &&
          "increment" in nextData.sessionVersion
        ) {
          user.sessionVersion += Number(nextData.sessionVersion.increment);
          delete nextData.sessionVersion;
        }
        Object.assign(user, nextData, {
          updatedAt: new Date("2026-07-22T09:00:00.000Z"),
        });
        return { count: 1 };
      }),
    },
    department: {
      findFirst: vi.fn(async ({ where, select }) => {
        const department = state.departments.find((candidate) =>
          deptMatches(candidate, where),
        );
        if (!department) return null;
        if (!select) return { ...department };
        return Object.fromEntries(
          Object.entries(select)
            .filter(([, included]) => included)
            .map(([key]) => [key, department[key as keyof StoredDepartment]]),
        );
      }),
      findMany: vi.fn(async ({ where }) =>
        state.departments.filter((department) => deptMatches(department, where)),
      ),
      count: vi.fn(async ({ where }) =>
        state.departments.filter((department) => deptMatches(department, where)).length,
      ),
      create: vi.fn(async ({ data }) => {
        if (
          state.departments.some(
            (department) =>
              department.teamId === data.teamId && department.name === data.name,
          )
        ) {
          throw { code: "P2002", meta: { target: ["teamId", "name"] } };
        }
        const now = new Date("2026-07-22T08:00:00.000Z");
        const department: StoredDepartment = {
          id: `dept-${state.nextDeptId++}`,
          teamId: data.teamId,
          name: data.name,
          createdAt: now,
          updatedAt: now,
        };
        state.departments.push(department);
        return { ...department };
      }),
      update: vi.fn(async ({ where, data }) => {
        const department = state.departments.find(
          (candidate) => candidate.id === where.id,
        );
        if (!department) throw new Error("missing test department");
        Object.assign(department, data, {
          updatedAt: new Date("2026-07-22T09:00:00.000Z"),
        });
        return { ...department };
      }),
      delete: vi.fn(async ({ where }) => {
        const index = state.departments.findIndex(
          (candidate) => candidate.id === where.id,
        );
        if (index === -1) throw new Error("missing test department");
        const [removed] = state.departments.splice(index, 1);
        return { ...removed };
      }),
    },
  };
  return {
    state,
    transaction,
    dbMock: {
      user: transaction.user,
      department: transaction.department,
      $transaction: vi.fn(async (callback) => callback(transaction)),
    },
  };
});

vi.mock("@/lib/db", () => ({ db: dbMock }));

const admin: Actor = { id: "admin-1", role: "ADMIN", teamId: "team-1" };
const supervisor: Actor = {
  id: "supervisor-1",
  role: "SUPERVISOR",
  teamId: "team-1",
};
const member: Actor = { id: "member-1", role: "MEMBER", teamId: "team-1" };

function addUser(overrides: Partial<StoredUser> = {}) {
  const now = new Date("2026-07-22T08:00:00.000Z");
  const user: StoredUser = {
    id: `seed-${state.nextId++}`,
    name: "测试成员",
    login: `member.${state.nextId}`,
    passwordHash: "old-hash",
    role: "MEMBER",
    active: true,
    managerId: null,
    departmentId: null,
    sessionVersion: 0,
    sortOrder: 0,
    teamId: "team-1",
    deletedAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
  state.users.push(user);
  return user;
}

function addDepartment(overrides: Partial<StoredDepartment> = {}) {
  const now = new Date("2026-07-22T08:00:00.000Z");
  const department: StoredDepartment = {
    id: `dept-seed-${state.nextDeptId++}`,
    name: "测试部门",
    teamId: "team-1",
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
  state.departments.push(department);
  return department;
}

describe("team user service", () => {
  beforeEach(() => {
    state.users.length = 0;
    state.departments.length = 0;
    state.nextId = 1;
    state.nextDeptId = 1;
    vi.clearAllMocks();
    addUser({ id: admin.id, name: "当前管理员", login: "admin", role: "ADMIN" });
  });

  it("creates an active team member with a bcrypt hash and returns no passwordHash", async () => {
    addDepartment({ id: "dept-1", name: "一部" });
    addUser({ id: "sup-1", login: "sup", role: "SUPERVISOR", departmentId: "dept-1" });

    const created = await createUser(admin, {
      name: "王明",
      login: "wang.ming_01",
      password: "ChangeMe123!",
      role: "MEMBER",
      managerId: "sup-1",
    });

    const stored = state.users.find((user) => user.id === created.id);
    expect(stored?.passwordHash).not.toBe("ChangeMe123!");
    expect(await compare("ChangeMe123!", stored?.passwordHash ?? "")).toBe(true);
    expect(stored).toMatchObject({ teamId: "team-1", active: true, managerId: "sup-1" });
    expect(created).not.toHaveProperty("passwordHash");
  });

  it("forbids a non-manager (member) from creating a user", async () => {
    await expect(
      createUser(member, {
        name: "",
        login: "bad login",
        password: "short",
        role: "MEMBER",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(transaction.user.create).not.toHaveBeenCalled();
  });

  it("allows a supervisor to create a same-team member", async () => {
    const created = await createUser(supervisor, {
      name: "李雷",
      login: "li.lei",
      password: "ChangeMe123!",
      role: "MEMBER",
    });

    expect(transaction.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ teamId: "team-1", role: "MEMBER" }),
      }),
    );
    expect(state.users.find((user) => user.login === "li.lei")).toMatchObject({
      teamId: "team-1",
      role: "MEMBER",
    });
    expect(created).toMatchObject({ role: "MEMBER" });
    expect(created).not.toHaveProperty("passwordHash");
  });

  it("forbids a supervisor from creating an administrator", async () => {
    await expect(
      createUser(supervisor, {
        name: "越权成员",
        login: "power.user",
        password: "ChangeMe123!",
        role: "ADMIN",
      }),
    ).rejects.toEqual(new UserServiceError("CANNOT_MANAGE_ADMIN"));
    expect(transaction.user.create).not.toHaveBeenCalled();
  });

  it.each([
    ["ab", "ChangeMe123!"],
    ["has space", "ChangeMe123!"],
    ["valid.login", "too-short"],
  ])("validates login %s and password length", async (login, password) => {
    await expect(
      createUser(admin, { name: "成员", login, password, role: "MEMBER" }),
    ).rejects.toThrow();
    expect(state.users).toHaveLength(1);
  });

  it("rejects a create password that bcrypt would truncate", async () => {
    await expect(
      createUser(admin, {
        name: "超长密码成员",
        login: "long.password",
        password: "a".repeat(73),
        role: "MEMBER",
      }),
    ).rejects.toThrow("密码不能超过 72 个 UTF-8 字节");
    expect(state.users).toHaveLength(1);
  });

  it("maps a login P2002 race to LOGIN_EXISTS", async () => {
    addDepartment({ id: "dept-1", name: "一部" });
    addUser({ id: "sup-1", login: "sup", role: "SUPERVISOR", departmentId: "dept-1" });
    addUser({ login: "duplicate.login" });

    await expect(
      createUser(admin, {
        name: "重复成员",
        login: "duplicate.login",
        password: "ChangeMe123!",
        role: "MEMBER",
        managerId: "sup-1",
      }),
    ).rejects.toEqual(new UserServiceError("LOGIN_EXISTS"));
  });

  it("lists only safe users from the actor team", async () => {
    addUser({ id: "member-1", name: "乙成员", login: "member1" });
    addUser({ id: "other-1", name: "甲成员", login: "other1", teamId: "team-2" });

    const users = await listTeamUsers(admin);

    expect(transaction.user.findMany).toHaveBeenCalledWith({
      where: { teamId: "team-1", deletedAt: null },
      orderBy: [{ sortOrder: "asc" }, { active: "desc" }, { name: "asc" }],
      select: expect.not.objectContaining({ passwordHash: true }),
    });
    expect(users.map((user) => user.id)).toEqual(["admin-1", "member-1"]);
    expect(users[0]).not.toHaveProperty("passwordHash");
  });

  describe("reorder team users", () => {
    it("persists the new order as ascending sortOrder for the visible set", async () => {
      addUser({ id: "u-a", name: "甲" });
      addUser({ id: "u-b", name: "乙" });
      addUser({ id: "u-c", name: "丙" });

      // beforeEach 已注入 admin-1，可见集合为 [admin-1, u-a, u-b, u-c]。
      await reorderTeamUsers(admin, ["u-c", "u-a", "u-b", "admin-1"]);

      const stored = state.users.filter((user) =>
        ["admin-1", "u-a", "u-b", "u-c"].includes(user.id),
      );
      expect(stored.find((user) => user.id === "u-c")?.sortOrder).toBe(0);
      expect(stored.find((user) => user.id === "u-a")?.sortOrder).toBe(1);
      expect(stored.find((user) => user.id === "u-b")?.sortOrder).toBe(2);
      expect(stored.find((user) => user.id === "admin-1")?.sortOrder).toBe(3);
    });

    it("rejects a non-permutation of the visible set", async () => {
      addUser({ id: "u-a", name: "甲" });
      addUser({ id: "u-b", name: "乙" });

      await expect(reorderTeamUsers(admin, ["u-a"])).rejects.toEqual(
        new UserServiceError("INVALID_ORDER"),
      );
      await expect(reorderTeamUsers(admin, ["u-a", "u-b", "u-ghost"])).rejects.toEqual(
        new UserServiceError("INVALID_ORDER"),
      );
      await expect(reorderTeamUsers(admin, ["u-a", "u-a"])).rejects.toEqual(
        new UserServiceError("INVALID_ORDER"),
      );
    });

    it("scopes a supervisor reorder to their direct reports", async () => {
      addUser({ id: "r-1", managerId: "supervisor-1", name: "下属一" });
      addUser({ id: "r-2", managerId: "supervisor-1", name: "下属二" });
      // 跨团队成员不在主管可见集合内，不应被排序。
      addUser({ id: "r-x", managerId: "supervisor-1", teamId: "team-2" });

      await expect(
        reorderTeamUsers(supervisor, ["r-1", "r-2", "r-x"]),
      ).rejects.toEqual(new UserServiceError("INVALID_ORDER"));

      await reorderTeamUsers(supervisor, ["r-2", "r-1"]);
      expect(state.users.find((user) => user.id === "r-2")?.sortOrder).toBe(0);
      expect(state.users.find((user) => user.id === "r-1")?.sortOrder).toBe(1);
    });
  });

  it("does not update roles across teams", async () => {
    addUser({ id: "other-1", teamId: "team-2" });

    await expect(updateUserRole(admin, "other-1", "SUPERVISOR")).rejects.toEqual(
      new UserServiceError("USER_NOT_FOUND"),
    );
    expect(transaction.user.update).not.toHaveBeenCalled();
  });

  it("updates a team member to the exact Prisma role", async () => {
    addDepartment({ id: "dept-1", name: "一部" });
    addUser({ id: "member-1" });

    const updated = await updateUserRole(admin, "member-1", "SUPERVISOR", {
      departmentId: "dept-1",
    });

    expect(updated).toMatchObject({ id: "member-1", role: "SUPERVISOR" });
    expect(updated).not.toHaveProperty("passwordHash");
    expect(updated).not.toHaveProperty("sessionVersion");
    expect(state.users.find((user) => user.id === "member-1")?.sessionVersion).toBe(1);
    expect(transaction.user.updateMany).toHaveBeenCalledWith({
      where: { id: "member-1", teamId: "team-1", sessionVersion: 0 },
      data: {
        role: "SUPERVISOR",
        managerId: null,
        departmentId: "dept-1",
        sessionVersion: { increment: 1 },
      },
    });
    expect(dbMock.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      { isolationLevel: "Serializable" },
    );
  });

  it("prevents an administrator from demoting themself", async () => {
    addUser({ id: "admin-2", login: "admin2", role: "ADMIN" });

    await expect(updateUserRole(admin, admin.id, "MEMBER")).rejects.toEqual(
      new UserServiceError("CANNOT_DEMOTE_SELF"),
    );
  });

  it("prevents demoting the last active administrator", async () => {
    const onlyAdmin = addUser({ id: "admin-2", login: "admin2", role: "ADMIN" });
    state.users.find((user) => user.id === admin.id)!.active = false;

    await expect(updateUserRole(admin, onlyAdmin.id, "MEMBER")).rejects.toEqual(
      new UserServiceError("LAST_ACTIVE_ADMIN"),
    );
  });

  it("resets a same-team password with bcrypt and returns no sensitive field", async () => {
    addUser({ id: "member-1" });

    const updated = await resetPassword(admin, "member-1", "A-new-password-123");

    const stored = state.users.find((user) => user.id === "member-1")!;
    expect(await compare("A-new-password-123", stored.passwordHash)).toBe(true);
    expect(stored.sessionVersion).toBe(1);
    expect(updated).not.toHaveProperty("passwordHash");
    expect(updated).not.toHaveProperty("sessionVersion");
  });

  it("rejects a multi-byte reset password over the bcrypt byte limit", async () => {
    const target = addUser({ id: "member-1" });

    await expect(resetPassword(admin, target.id, "密".repeat(25))).rejects.toThrow(
      "密码不能超过 72 个 UTF-8 字节",
    );
    expect(target.passwordHash).toBe("old-hash");
  });

  it("does not reset a password across teams", async () => {
    addUser({ id: "other-1", teamId: "team-2" });

    await expect(resetPassword(admin, "other-1", "A-new-password-123")).rejects.toEqual(
      new UserServiceError("USER_NOT_FOUND"),
    );
  });

  it("disables and reactivates a same-team member", async () => {
    addUser({ id: "member-1" });

    expect(await setUserActive(admin, "member-1", false)).toMatchObject({ active: false });
    expect(await setUserActive(admin, "member-1", true)).toMatchObject({ active: true });
    expect(state.users.find((user) => user.id === "member-1")?.sessionVersion).toBe(2);
    expect(dbMock.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      { isolationLevel: "Serializable" },
    );
  });

  it("rejects disabling the current administrator", async () => {
    await expect(setUserActive(admin, admin.id, false)).rejects.toEqual(
      new UserServiceError("CANNOT_DISABLE_SELF"),
    );
  });

  it("prevents disabling the last active administrator", async () => {
    const onlyAdmin = addUser({ id: "admin-2", login: "admin2", role: "ADMIN" });
    state.users.find((user) => user.id === admin.id)!.active = false;

    await expect(setUserActive(admin, onlyAdmin.id, false)).rejects.toEqual(
      new UserServiceError("LAST_ACTIVE_ADMIN"),
    );
  });

  it("does not change activation across teams", async () => {
    addUser({ id: "other-1", teamId: "team-2" });

    await expect(setUserActive(admin, "other-1", false)).rejects.toEqual(
      new UserServiceError("USER_NOT_FOUND"),
    );
  });

  it("soft-deletes a same-team member and bumps sessionVersion", async () => {
    addUser({ id: "member-1" });

    const updated = await deleteUser(admin, "member-1");

    expect(updated).not.toHaveProperty("deletedAt");
    expect(updated).not.toHaveProperty("passwordHash");
    expect(state.users.find((user) => user.id === "member-1")?.deletedAt).toBeInstanceOf(Date);
    expect(state.users.find((user) => user.id === "member-1")?.sessionVersion).toBe(1);
    expect(transaction.user.updateMany).toHaveBeenCalledWith({
      where: { id: "member-1", teamId: "team-1", sessionVersion: 0 },
      data: { deletedAt: expect.any(Date), sessionVersion: { increment: 1 } },
    });
    expect(dbMock.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      { isolationLevel: "Serializable" },
    );
  });

  it("rejects deleting the current administrator", async () => {
    await expect(deleteUser(admin, admin.id)).rejects.toEqual(
      new UserServiceError("CANNOT_DELETE_SELF"),
    );
  });

  it("prevents deleting the last active administrator", async () => {
    const onlyAdmin = addUser({ id: "admin-2", login: "admin2", role: "ADMIN" });
    state.users.find((user) => user.id === admin.id)!.active = false;

    await expect(deleteUser(admin, onlyAdmin.id)).rejects.toEqual(
      new UserServiceError("LAST_ACTIVE_ADMIN"),
    );
  });

  it("does not delete across teams", async () => {
    addUser({ id: "other-1", teamId: "team-2" });

    await expect(deleteUser(admin, "other-1")).rejects.toEqual(
      new UserServiceError("USER_NOT_FOUND"),
    );
    expect(transaction.user.updateMany).not.toHaveBeenCalled();
  });

  it("rejects deleting an already-removed member", async () => {
    const target = addUser({
      id: "member-1",
      deletedAt: new Date("2026-07-23T00:00:00.000Z"),
    });

    await expect(deleteUser(admin, target.id)).rejects.toEqual(
      new UserServiceError("USER_NOT_FOUND"),
    );
  });

  describe("supervisor boundaries", () => {
    it("forbids a supervisor from resetting an administrator password", async () => {
      const target = addUser({ id: "admin-2", login: "admin2", role: "ADMIN" });

      await expect(resetPassword(supervisor, target.id, "A-new-password-123")).rejects.toEqual(
        new UserServiceError("CANNOT_MANAGE_ADMIN"),
      );
      expect(transaction.user.updateMany).not.toHaveBeenCalled();
    });

    it("allows a supervisor to reset a member password", async () => {
      const target = addUser({ id: "member-1" });

      const updated = await resetPassword(supervisor, target.id, "A-new-password-123");
      const stored = state.users.find((user) => user.id === "member-1")!;
      expect(await compare("A-new-password-123", stored.passwordHash)).toBe(true);
      expect(updated).toMatchObject({ id: "member-1" });
    });

    it("forbids a supervisor from changing an administrator role", async () => {
      const target = addUser({ id: "admin-2", login: "admin2", role: "ADMIN" });

      await expect(updateUserRole(supervisor, target.id, "MEMBER")).rejects.toEqual(
        new UserServiceError("CANNOT_MANAGE_ADMIN"),
      );
      expect(transaction.user.update).not.toHaveBeenCalled();
    });

    it("allows a supervisor to promote a member to supervisor", async () => {
      addDepartment({ id: "dept-1", name: "一部" });
      const target = addUser({ id: "member-1" });

      const updated = await updateUserRole(supervisor, target.id, "SUPERVISOR", {
        departmentId: "dept-1",
      });

      expect(updated).toMatchObject({ id: "member-1", role: "SUPERVISOR" });
      expect(transaction.user.updateMany).toHaveBeenCalledWith({
        where: { id: "member-1", teamId: "team-1", sessionVersion: 0 },
        data: {
          role: "SUPERVISOR",
          managerId: null,
          departmentId: "dept-1",
          sessionVersion: { increment: 1 },
        },
      });
    });

    it("forbids a supervisor from disabling an administrator", async () => {
      const target = addUser({ id: "admin-2", login: "admin2", role: "ADMIN" });

      await expect(setUserActive(supervisor, target.id, false)).rejects.toEqual(
        new UserServiceError("CANNOT_MANAGE_ADMIN"),
      );
      expect(transaction.user.updateMany).not.toHaveBeenCalled();
    });

    it("allows a supervisor to disable a member", async () => {
      const target = addUser({ id: "member-1" });

      expect(await setUserActive(supervisor, target.id, false)).toMatchObject({
        active: false,
      });
    });

    it("forbids a supervisor from deleting an administrator", async () => {
      const target = addUser({ id: "admin-2", login: "admin2", role: "ADMIN" });

      await expect(deleteUser(supervisor, target.id)).rejects.toEqual(
        new UserServiceError("CANNOT_MANAGE_ADMIN"),
      );
      expect(transaction.user.updateMany).not.toHaveBeenCalled();
    });

    it("allows a supervisor to delete a member", async () => {
      const target = addUser({ id: "member-1" });

      const updated = await deleteUser(supervisor, target.id);

      expect(updated).not.toHaveProperty("deletedAt");
      expect(state.users.find((user) => user.id === "member-1")?.deletedAt).toBeInstanceOf(Date);
    });
  });

  describe("org structure (managerId)", () => {
    it("scopes a supervisor to their direct reports plus themselves", async () => {
      addUser({ id: "report-1", managerId: "supervisor-1" });
      addUser({ id: "report-2", managerId: "supervisor-1" });
      addUser({ id: "other-report", managerId: "supervisor-2" });
      addUser({ id: "supervisor-1", login: "sup", role: "SUPERVISOR" });
      addUser({ id: "cross-team", teamId: "team-2", managerId: "supervisor-1" });

      const users = await listTeamUsers(supervisor);

      expect(transaction.user.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            teamId: "team-1",
            deletedAt: null,
            OR: [{ managerId: "supervisor-1" }, { id: "supervisor-1" }],
          }),
        }),
      );
      expect(users.map((user) => user.id).sort()).toEqual([
        "report-1",
        "report-2",
        "supervisor-1",
      ]);
    });

    it("lets an admin assign a new member to a supervisor", async () => {
      addDepartment({ id: "dept-1", name: "一部" });
      addUser({ id: "sup-1", login: "sup", role: "SUPERVISOR", departmentId: "dept-1" });
      const created = await createUser(admin, {
        name: "王明",
        login: "wang.ming_02",
        password: "ChangeMe123!",
        role: "MEMBER",
        managerId: "sup-1",
      });

      expect(state.users.find((user) => user.login === "wang.ming_02")).toMatchObject({
        role: "MEMBER",
        managerId: "sup-1",
      });
      expect(created).toMatchObject({ role: "MEMBER", managerId: "sup-1" });
    });

    it("rejects an admin assigning a member to an invalid manager", async () => {
      await expect(
        createUser(admin, {
          name: "越权成员",
          login: "bad.manager",
          password: "ChangeMe123!",
          role: "MEMBER",
          managerId: "ghost-supervisor",
        }),
      ).rejects.toEqual(new UserServiceError("INVALID_MANAGER"));
      expect(transaction.user.create).not.toHaveBeenCalled();
    });

    it("auto-assigns a supervisor's new member to that supervisor", async () => {
      const created = await createUser(supervisor, {
        name: "李雷",
        login: "li.lei_2",
        password: "ChangeMe123!",
        role: "MEMBER",
      });

      expect(state.users.find((user) => user.login === "li.lei_2")).toMatchObject({
        managerId: "supervisor-1",
      });
      expect(created).toMatchObject({ managerId: "supervisor-1" });
    });

    it("forbids a non-admin from reassigning a manager", async () => {
      addUser({ id: "member-1", managerId: "supervisor-1" });
      await expect(updateUserManager(supervisor, "member-1", null)).rejects.toBeInstanceOf(
        AuthorizationError,
      );
      expect(transaction.user.update).not.toHaveBeenCalled();
    });

    it("reassigns a member to another supervisor", async () => {
      addDepartment({ id: "dept-1", name: "一部" });
      addUser({ id: "member-1", managerId: "sup-old" });
      addUser({ id: "sup-old", login: "supold", role: "SUPERVISOR", departmentId: "dept-1" });
      addUser({ id: "sup-new", login: "supnew", role: "SUPERVISOR", departmentId: "dept-1" });

      const updated = await updateUserManager(admin, "member-1", "sup-new");

      expect(state.users.find((user) => user.id === "member-1")).toMatchObject({
        managerId: "sup-new",
      });
      expect(updated).toMatchObject({ id: "member-1", managerId: "sup-new" });
    });

    it("refuses to clear a member's manager (members must have a supervisor)", async () => {
      addDepartment({ id: "dept-1", name: "一部" });
      addUser({ id: "member-1", managerId: "sup-old" });
      addUser({ id: "sup-old", login: "supold", role: "SUPERVISOR", departmentId: "dept-1" });

      await expect(updateUserManager(admin, "member-1", null)).rejects.toEqual(
        new UserServiceError("MANAGER_REQUIRED"),
      );
      expect(transaction.user.update).not.toHaveBeenCalled();
    });

    it("refuses to set a manager on a non-member (supervisor/admin)", async () => {
      addUser({ id: "sup-1", login: "sup", role: "SUPERVISOR" });
      await expect(updateUserManager(admin, "sup-1", null)).rejects.toEqual(
        new UserServiceError("INVALID_MANAGER"),
      );
      expect(transaction.user.update).not.toHaveBeenCalled();
    });

    it("rejects reassignment to an invalid manager", async () => {
      addUser({ id: "member-1", managerId: null });
      await expect(
        updateUserManager(admin, "member-1", "ghost"),
      ).rejects.toEqual(new UserServiceError("INVALID_MANAGER"));
      expect(transaction.user.update).not.toHaveBeenCalled();
    });
  });

  describe("department invariants", () => {
    it("requires a department when creating a supervisor", async () => {
      await expect(
        createUser(admin, {
          name: "无部门主管",
          login: "no.dept.sup",
          password: "ChangeMe123!",
          role: "SUPERVISOR",
        }),
      ).rejects.toEqual(new UserServiceError("DEPARTMENT_REQUIRED"));
      expect(transaction.user.create).not.toHaveBeenCalled();
    });

    it("creates a supervisor with a department and no manager", async () => {
      addDepartment({ id: "dept-1", name: "一部" });
      const created = await createUser(admin, {
        name: "主管甲",
        login: "sup.alpha",
        password: "ChangeMe123!",
        role: "SUPERVISOR",
        departmentId: "dept-1",
      });
      expect(created).toMatchObject({
        role: "SUPERVISOR",
        departmentId: "dept-1",
        managerId: null,
      });
    });

    it("requires a manager when an admin creates a member", async () => {
      await expect(
        createUser(admin, {
          name: "无主管成员",
          login: "no.mgr.member",
          password: "ChangeMe123!",
          role: "MEMBER",
        }),
      ).rejects.toEqual(new UserServiceError("MANAGER_REQUIRED"));
      expect(transaction.user.create).not.toHaveBeenCalled();
    });

    it("rejects a member manager without a department", async () => {
      addUser({ id: "sup-nodept", login: "supnodept", role: "SUPERVISOR" });
      await expect(
        createUser(admin, {
          name: "成员甲",
          login: "mem.alpha",
          password: "ChangeMe123!",
          role: "MEMBER",
          managerId: "sup-nodept",
        }),
      ).rejects.toEqual(new UserServiceError("INVALID_MANAGER"));
    });

    it("rejects an admin as a member manager", async () => {
      addUser({ id: "admin-2", login: "admin2", role: "ADMIN" });
      await expect(
        createUser(admin, {
          name: "成员乙",
          login: "mem.beta",
          password: "ChangeMe123!",
          role: "MEMBER",
          managerId: "admin-2",
        }),
      ).rejects.toEqual(new UserServiceError("INVALID_MANAGER"));
    });

    it("requires a department when promoting to supervisor", async () => {
      addUser({ id: "member-1" });
      await expect(
        updateUserRole(admin, "member-1", "SUPERVISOR"),
      ).rejects.toEqual(new UserServiceError("DEPARTMENT_REQUIRED"));
      expect(transaction.user.updateMany).not.toHaveBeenCalled();
    });

    it("requires a manager when demoting to member", async () => {
      addDepartment({ id: "dept-1", name: "一部" });
      addUser({ id: "sup-1", login: "sup", role: "SUPERVISOR", departmentId: "dept-1" });
      await expect(
        updateUserRole(admin, "sup-1", "MEMBER"),
      ).rejects.toEqual(new UserServiceError("MANAGER_REQUIRED"));
      expect(transaction.user.updateMany).not.toHaveBeenCalled();
    });

    it("demotes a supervisor to a member, clearing department and setting manager", async () => {
      addDepartment({ id: "dept-1", name: "一部" });
      addUser({ id: "sup-old", login: "supold", role: "SUPERVISOR", departmentId: "dept-1" });
      addUser({ id: "sup-new", login: "supnew", role: "SUPERVISOR", departmentId: "dept-1" });

      const updated = await updateUserRole(admin, "sup-old", "MEMBER", {
        managerId: "sup-new",
      });

      expect(updated).toMatchObject({ role: "MEMBER", departmentId: null, managerId: "sup-new" });
      expect(transaction.user.updateMany).toHaveBeenCalledWith({
        where: { id: "sup-old", teamId: "team-1", sessionVersion: 0 },
        data: {
          role: "MEMBER",
          managerId: "sup-new",
          departmentId: null,
          sessionVersion: { increment: 1 },
        },
      });
    });

    it("promotes to admin, clearing both manager and department", async () => {
      addDepartment({ id: "dept-1", name: "一部" });
      addUser({ id: "sup-1", login: "sup", role: "SUPERVISOR", departmentId: "dept-1" });

      const updated = await updateUserRole(admin, "sup-1", "ADMIN");

      expect(updated).toMatchObject({ role: "ADMIN", managerId: null, departmentId: null });
    });

    it("assigns a supervisor to a different department", async () => {
      addDepartment({ id: "dept-1", name: "一部" });
      addDepartment({ id: "dept-2", name: "二部" });
      addUser({ id: "sup-1", login: "sup", role: "SUPERVISOR", departmentId: "dept-1" });

      const updated = await assignSupervisorDepartment(admin, {
        userId: "sup-1",
        departmentId: "dept-2",
      });

      expect(updated).toMatchObject({ id: "sup-1", departmentId: "dept-2" });
      expect(state.users.find((user) => user.id === "sup-1")?.departmentId).toBe("dept-2");
    });

    it("refuses to assign a department to a non-supervisor", async () => {
      addDepartment({ id: "dept-1", name: "一部" });
      addUser({ id: "member-1" });

      await expect(
        assignSupervisorDepartment(admin, { userId: "member-1", departmentId: "dept-1" }),
      ).rejects.toEqual(new UserServiceError("DEPARTMENT_REQUIRED"));
    });

    it("refuses to assign a non-existent department", async () => {
      addUser({ id: "sup-1", login: "sup", role: "SUPERVISOR", departmentId: null });

      await expect(
        assignSupervisorDepartment(admin, { userId: "sup-1", departmentId: "ghost-dept" }),
      ).rejects.toMatchObject({ code: "DEPARTMENT_NOT_FOUND" });
    });
  });

  describe("demo protected accounts", () => {
    const originalDemoMode = process.env.DEMO_MODE;

    afterEach(() => {
      if (originalDemoMode === undefined) delete process.env.DEMO_MODE;
      else process.env.DEMO_MODE = originalDemoMode;
    });

    it("blocks password reset, disabling, role change, and deletion of protected demo users in DEMO_MODE", async () => {
      process.env.DEMO_MODE = "true";
      addDepartment({ id: "dept-1", name: "一部" });
      addUser({ id: "demo-member-1", login: "demo-member", role: "MEMBER" });
      addUser({ id: "custom-user-1", login: "custom.user", role: "MEMBER" });

      await expect(
        resetPassword(admin, "demo-member-1", "NewPass123!"),
      ).rejects.toEqual(new UserServiceError("DEMO_ACCOUNT_PROTECTED"));
      await expect(setUserActive(admin, "demo-member-1", false)).rejects.toEqual(
        new UserServiceError("DEMO_ACCOUNT_PROTECTED"),
      );
      await expect(deleteUser(admin, "demo-member-1")).rejects.toEqual(
        new UserServiceError("DEMO_ACCOUNT_PROTECTED"),
      );
      await expect(
        updateUserRole(admin, "demo-member-1", "SUPERVISOR", { departmentId: "dept-1" }),
      ).rejects.toEqual(new UserServiceError("DEMO_ACCOUNT_PROTECTED"));

      // Non-protected custom visitors created in demo can still be edited normally
      const disabled = await setUserActive(admin, "custom-user-1", false);
      expect(disabled.active).toBe(false);

      // Outside demo mode, even matching IDs are not demo-protected
      delete process.env.DEMO_MODE;
      const deactivatedOutsideDemo = await setUserActive(admin, "demo-member-1", false);
      expect(deactivatedOutsideDemo.active).toBe(false);
    });
  });
});
