import { hash } from "bcryptjs";
import type { Role } from "@/generated/prisma/enums";
import {
  createUserSchema,
  passwordSchema,
  roleSchema,
  userIdSchema,
  type AssignDepartmentInput,
  type CreateUserInput,
  type ReorderUsersInput,
} from "@/features/team/user-schemas";
import {
  isDemoMode,
  PROTECTED_DEMO_USER_IDS,
} from "@/features/demo/demo-config";
import { resolveDepartment } from "@/features/team/server/department-service";
import type { Actor } from "@/lib/authorization";
import { assertAdmin, assertTeamManager } from "@/lib/authorization";

const safeUserSelect = {
  id: true,
  name: true,
  login: true,
  role: true,
  active: true,
  managerId: true,
  departmentId: true,
  createdAt: true,
  updatedAt: true,
} as const;

export type TeamUser = {
  id: string;
  name: string;
  login: string;
  role: Role;
  active: boolean;
  managerId: string | null;
  departmentId: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type UserServiceErrorCode =
  | "LOGIN_EXISTS"
  | "USER_NOT_FOUND"
  | "CANNOT_DISABLE_SELF"
  | "CANNOT_DEMOTE_SELF"
  | "CANNOT_DELETE_SELF"
  | "LAST_ACTIVE_ADMIN"
  | "CANNOT_MANAGE_ADMIN"
  | "INVALID_MANAGER"
  | "DEPARTMENT_REQUIRED"
  | "MANAGER_REQUIRED"
  | "USER_VERSION_CONFLICT"
  | "INVALID_ORDER"
  | "DEMO_ACCOUNT_PROTECTED";

export class UserServiceError extends Error {
  constructor(readonly code: UserServiceErrorCode) {
    super(code);
    this.name = "UserServiceError";
  }
}

function isUniqueConstraintError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

/**
 * 主管不可操作管理员账号（含改密码、改/删/停用）。
 * 管理员自己之间、管理员对主管/成员的管理不受影响。
 */
function denySupervisorOnAdmin(actor: Actor, targetRole: Role) {
  if (actor.role === "SUPERVISOR" && targetRole === "ADMIN") {
    throw new UserServiceError("CANNOT_MANAGE_ADMIN");
  }
}

/** 主管不能将任何人（含自己）提升为管理员。 */
function denySupervisorAssignAdmin(actor: Actor, nextRole: Role) {
  if (actor.role === "SUPERVISOR" && nextRole === "ADMIN") {
    throw new UserServiceError("CANNOT_MANAGE_ADMIN");
  }
}

function denyProtectedDemoUser(userId: string) {
  if (isDemoMode() && PROTECTED_DEMO_USER_IDS.has(userId)) {
    throw new UserServiceError("DEMO_ACCOUNT_PROTECTED");
  }
}

/**
 * 团队中已有成员只读列举，仅管理员和主管可调用。
 */
export async function listTeamUsers(actor: Actor): Promise<TeamUser[]> {
  assertTeamManager(actor);
  const { db } = await import("@/lib/db");

  // 主管只看自己名下的直属成员（+ 自己，便于重置自身密码）；
  // 超管看本团队全部成员（含 managerId，供组织架构树展示）。
  const where =
    actor.role === "SUPERVISOR"
      ? {
          teamId: actor.teamId,
          deletedAt: null,
          OR: [{ managerId: actor.id }, { id: actor.id }],
        }
      : { teamId: actor.teamId, deletedAt: null };

  return db.user.findMany({
    where,
    // sortOrder 为用户手动拖拽排序；相等时回退到「启用优先 + 姓名」保持既有展示。
    orderBy: [{ sortOrder: "asc" }, { active: "desc" }, { name: "asc" }],
    select: safeUserSelect,
  });
}

/**
 * 校验「直属主管」归属的合法性：目标主管必须同团队、启用中、为主管且已归属部门
 * （成员只能归属到有部门的主管，从而成员必有派生部门；管理员不再直接带成员）。
 * 返回通过校验的 managerId。
 */
async function resolveManager(actor: Actor, managerId: string): Promise<string> {
  const { db } = await import("@/lib/db");
  const manager = await db.user.findFirst({
    where: {
      id: managerId,
      teamId: actor.teamId,
      deletedAt: null,
      active: true,
      role: "SUPERVISOR",
      departmentId: { not: null },
    },
    select: { id: true },
  });
  if (!manager) throw new UserServiceError("INVALID_MANAGER");
  return manager.id;
}

export async function createUser(
  actor: Actor,
  input: CreateUserInput,
): Promise<TeamUser> {
  assertTeamManager(actor);
  const data = createUserSchema.parse(input);
  denySupervisorAssignAdmin(actor, data.role);
  const { db } = await import("@/lib/db");

  // 成员才归属主管（且必须有带部门的主管）；主管必须归属部门；管理员两者皆空。
  // 主管创建成员时自动归属到自己名下；超管按弹窗选择的主管指派。
  let managerId: string | null = null;
  let departmentId: string | null = null;
  if (data.role === "MEMBER") {
    if (actor.role === "SUPERVISOR") {
      managerId = actor.id;
    } else if (actor.role === "ADMIN") {
      if (!data.managerId) throw new UserServiceError("MANAGER_REQUIRED");
      managerId = await resolveManager(actor, data.managerId);
    }
  } else if (data.role === "SUPERVISOR") {
    if (!data.departmentId) throw new UserServiceError("DEPARTMENT_REQUIRED");
    departmentId = await resolveDepartment(actor, data.departmentId);
  }

  try {
    const passwordHash = await hash(data.password, 12);
    return await db.user.create({
      data: {
        name: data.name,
        login: data.login,
        passwordHash,
        role: data.role,
        active: true,
        teamId: actor.teamId,
        managerId,
        departmentId,
      },
      select: safeUserSelect,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new UserServiceError("LOGIN_EXISTS");
    }
    throw error;
  }
}

/**
 * 调整成员的「直属主管」归属（组织架构维护）。仅超管可操作；
 * 仅成员可设置主管，且主管必须是同团队、启用中的主管或管理员。
 */
export async function updateUserManager(
  actor: Actor,
  userId: string,
  managerId: string | null,
): Promise<TeamUser> {
  assertAdmin(actor);
  const targetId = userIdSchema.parse(userId);
  const { db } = await import("@/lib/db");

  const target = await db.user.findFirst({
    where: { id: targetId, teamId: actor.teamId, deletedAt: null },
    select: { id: true, role: true, managerId: true },
  });
  if (!target) throw new UserServiceError("USER_NOT_FOUND");
  denyProtectedDemoUser(target.id);
  if (target.role !== "MEMBER") {
    throw new UserServiceError("INVALID_MANAGER");
  }

  // 成员必须归属主管：不允许清空。
  if (!managerId) throw new UserServiceError("MANAGER_REQUIRED");
  const nextManagerId = await resolveManager(actor, managerId);

  const updated = await db.user.update({
    where: { id: target.id },
    data: { managerId: nextManagerId },
    select: safeUserSelect,
  });
  return updated;
}

/**
 * 调整成员角色。角色转换时按目标角色收口归属关系：
 * - 晋升为主管：必须提供部门（departmentId），并清空直属主管；
 * - 降级为成员：必须提供直属主管（managerId），并清空部门；
 * - 提升为管理员：同时清空主管与部门。
 */
export async function updateUserRole(
  actor: Actor,
  userId: string,
  role: Role,
  context: { departmentId?: string; managerId?: string } = {},
): Promise<TeamUser> {
  assertTeamManager(actor);
  const targetId = userIdSchema.parse(userId);
  const nextRole = roleSchema.parse(role);
  const { db } = await import("@/lib/db");

  return db.$transaction(
    async (transaction) => {
      const target = await transaction.user.findFirst({
        where: { id: targetId, teamId: actor.teamId },
        select: { id: true, role: true, active: true, sessionVersion: true },
      });
      if (!target) throw new UserServiceError("USER_NOT_FOUND");
      denySupervisorOnAdmin(actor, target.role);
      denyProtectedDemoUser(target.id);
      denySupervisorAssignAdmin(actor, nextRole);

      if (target.id === actor.id && target.role === "ADMIN" && nextRole !== "ADMIN") {
        throw new UserServiceError("CANNOT_DEMOTE_SELF");
      }
      if (target.active && target.role === "ADMIN" && nextRole !== "ADMIN") {
        const activeAdminCount = await transaction.user.count({
          where: { teamId: actor.teamId, role: "ADMIN", active: true },
        });
        if (activeAdminCount <= 1) throw new UserServiceError("LAST_ACTIVE_ADMIN");
      }

      if (target.role !== nextRole) {
        // 角色转换时按目标角色收口归属关系：
        // - 晋升主管：需部门，清空主管；
        // - 降级成员：需主管，清空部门；
        // - 提升管理员：同时清空主管与部门。
        let nextDepartmentId: string | null;
        let nextManagerId: string | null;
        if (nextRole === "SUPERVISOR") {
          if (!context.departmentId) {
            throw new UserServiceError("DEPARTMENT_REQUIRED");
          }
          nextDepartmentId = await resolveDepartment(actor, context.departmentId);
          nextManagerId = null;
        } else if (nextRole === "MEMBER") {
          if (!context.managerId) {
            throw new UserServiceError("MANAGER_REQUIRED");
          }
          nextManagerId = await resolveManager(actor, context.managerId);
          nextDepartmentId = null;
        } else {
          nextDepartmentId = null;
          nextManagerId = null;
        }

        const updated = await transaction.user.updateMany({
          where: {
            id: target.id,
            teamId: actor.teamId,
            sessionVersion: target.sessionVersion,
          },
          data: {
            role: nextRole,
            managerId: nextManagerId,
            departmentId: nextDepartmentId,
            sessionVersion: { increment: 1 },
          },
        });
        if (updated.count !== 1) {
          throw new UserServiceError("USER_VERSION_CONFLICT");
        }
      }

      const user = await transaction.user.findFirst({
        where: { id: target.id, teamId: actor.teamId },
        select: safeUserSelect,
      });
      if (!user) throw new UserServiceError("USER_NOT_FOUND");
      return user;
    },
    { isolationLevel: "Serializable" },
  );
}

/**
 * 调整主管所属部门（仅主管可设置部门；成员的部门由其主管派生）。
 * 主管换部门后，其名下成员的派生部门自动跟随。
 */
export async function assignSupervisorDepartment(
  actor: Actor,
  input: AssignDepartmentInput,
): Promise<TeamUser> {
  assertAdmin(actor);
  const { db } = await import("@/lib/db");
  const target = await db.user.findFirst({
    where: { id: input.userId, teamId: actor.teamId, deletedAt: null },
    select: { id: true, role: true },
  });
  if (!target) throw new UserServiceError("USER_NOT_FOUND");
  denyProtectedDemoUser(target.id);
  if (target.role !== "SUPERVISOR") {
    throw new UserServiceError("DEPARTMENT_REQUIRED");
  }
  const departmentId = await resolveDepartment(actor, input.departmentId);
  return db.user.update({
    where: { id: target.id },
    data: { departmentId },
    select: safeUserSelect,
  });
}

export async function resetPassword(
  actor: Actor,
  userId: string,
  password: string,
): Promise<TeamUser> {
  assertTeamManager(actor);
  const targetId = userIdSchema.parse(userId);
  const nextPassword = passwordSchema.parse(password);
  const { db } = await import("@/lib/db");

  return db.$transaction(async (transaction) => {
    const target = await transaction.user.findFirst({
      where: { id: targetId, teamId: actor.teamId },
      select: { id: true, role: true, sessionVersion: true },
    });
    if (!target) throw new UserServiceError("USER_NOT_FOUND");
    denySupervisorOnAdmin(actor, target.role);
    denyProtectedDemoUser(target.id);

    const updated = await transaction.user.updateMany({
      where: {
        id: target.id,
        teamId: actor.teamId,
        sessionVersion: target.sessionVersion,
      },
      data: {
        passwordHash: await hash(nextPassword, 12),
        sessionVersion: { increment: 1 },
      },
    });
    if (updated.count !== 1) {
      throw new UserServiceError("USER_VERSION_CONFLICT");
    }
    const user = await transaction.user.findFirst({
      where: { id: target.id, teamId: actor.teamId },
      select: safeUserSelect,
    });
    if (!user) throw new UserServiceError("USER_NOT_FOUND");
    return user;
  });
}

export async function setUserActive(
  actor: Actor,
  userId: string,
  active: boolean,
): Promise<TeamUser> {
  assertTeamManager(actor);
  const targetId = userIdSchema.parse(userId);
  const { db } = await import("@/lib/db");

  return db.$transaction(
    async (transaction) => {
      const target = await transaction.user.findFirst({
        where: { id: targetId, teamId: actor.teamId },
        select: { id: true, role: true, active: true, sessionVersion: true },
      });
      if (!target) throw new UserServiceError("USER_NOT_FOUND");
      denySupervisorOnAdmin(actor, target.role);
      denyProtectedDemoUser(target.id);

      if (!active && target.id === actor.id) {
        throw new UserServiceError("CANNOT_DISABLE_SELF");
      }
      if (!active && target.active && target.role === "ADMIN") {
        const activeAdminCount = await transaction.user.count({
          where: { teamId: actor.teamId, role: "ADMIN", active: true },
        });
        if (activeAdminCount <= 1) throw new UserServiceError("LAST_ACTIVE_ADMIN");
      }

      if (target.active !== active) {
        const updated = await transaction.user.updateMany({
          where: {
            id: target.id,
            teamId: actor.teamId,
            sessionVersion: target.sessionVersion,
          },
          data: { active, sessionVersion: { increment: 1 } },
        });
        if (updated.count !== 1) {
          throw new UserServiceError("USER_VERSION_CONFLICT");
        }
      }

      const user = await transaction.user.findFirst({
        where: { id: target.id, teamId: actor.teamId },
        select: safeUserSelect,
      });
      if (!user) throw new UserServiceError("USER_NOT_FOUND");
      return user;
    },
    { isolationLevel: "Serializable" },
  );
}

export async function deleteUser(
  actor: Actor,
  userId: string,
): Promise<TeamUser> {
  assertTeamManager(actor);
  const targetId = userIdSchema.parse(userId);
  const { db } = await import("@/lib/db");

  return db.$transaction(
    async (transaction) => {
      const target = await transaction.user.findFirst({
        where: { id: targetId, teamId: actor.teamId },
        select: { id: true, role: true, active: true, sessionVersion: true, deletedAt: true },
      });
      if (!target) throw new UserServiceError("USER_NOT_FOUND");
      denySupervisorOnAdmin(actor, target.role);
      denyProtectedDemoUser(target.id);
      if (target.deletedAt) throw new UserServiceError("USER_NOT_FOUND");
      if (target.id === actor.id) throw new UserServiceError("CANNOT_DELETE_SELF");

      if (target.active && target.role === "ADMIN") {
        const activeAdminCount = await transaction.user.count({
          where: { teamId: actor.teamId, role: "ADMIN", active: true, deletedAt: null },
        });
        if (activeAdminCount <= 1) throw new UserServiceError("LAST_ACTIVE_ADMIN");
      }

      const updated = await transaction.user.updateMany({
        where: {
          id: target.id,
          teamId: actor.teamId,
          sessionVersion: target.sessionVersion,
        },
        data: { deletedAt: new Date(), sessionVersion: { increment: 1 } },
      });
      if (updated.count !== 1) {
        throw new UserServiceError("USER_VERSION_CONFLICT");
      }

      const user = await transaction.user.findFirst({
        where: { id: target.id, teamId: actor.teamId },
        select: safeUserSelect,
      });
      if (!user) throw new UserServiceError("USER_NOT_FOUND");
      return user;
    },
    { isolationLevel: "Serializable" },
  );
}

/**
 * 拖拽排序：按传入的 id 顺序重排当前操作者可见成员。
 * 仅团队管理者（主管/管理员）可调；传入的 id 必须是其可见集合的一个排列
 * （不多、不少、不重复、不越权），否则视为非法顺序。
 */
export async function reorderTeamUsers(
  actor: Actor,
  userIds: ReorderUsersInput["userIds"],
): Promise<void> {
  assertTeamManager(actor);
  const { db } = await import("@/lib/db");

  const where =
    actor.role === "SUPERVISOR"
      ? {
          teamId: actor.teamId,
          deletedAt: null,
          OR: [{ managerId: actor.id }, { id: actor.id }],
        }
      : { teamId: actor.teamId, deletedAt: null };

  const visible = await db.user.findMany({ where, select: { id: true } });
  const visibleIds = new Set(visible.map((user) => user.id));
  const requested = new Set(userIds);

  const isPermutation =
    userIds.length === visibleIds.size &&
    requested.size === userIds.length &&
    userIds.every((id) => visibleIds.has(id));
  if (!isPermutation) {
    throw new UserServiceError("INVALID_ORDER");
  }

  await db.$transaction(
    async (transaction) => {
      for (let index = 0; index < userIds.length; index++) {
        await transaction.user.update({
          where: { id: userIds[index] },
          data: { sortOrder: index },
        });
      }
    },
    { isolationLevel: "Serializable" },
  );
}
