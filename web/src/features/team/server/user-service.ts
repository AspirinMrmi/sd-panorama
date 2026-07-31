import { hash } from "bcryptjs";
import type { Role } from "@/generated/prisma/enums";
import {
  createUserSchema,
  passwordSchema,
  roleSchema,
  userIdSchema,
  type CreateUserInput,
  type ReorderUsersInput,
} from "@/features/team/user-schemas";
import type { Actor } from "@/lib/authorization";
import { assertAdmin, assertTeamManager } from "@/lib/authorization";

const safeUserSelect = {
  id: true,
  name: true,
  login: true,
  role: true,
  active: true,
  managerId: true,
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
  | "USER_VERSION_CONFLICT"
  | "INVALID_ORDER";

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
 * 校验「直属主管」归属的合法性：目标主管必须同团队、启用中、且为
 * 主管或管理员（成员只能归属到主管）。返回通过校验的 managerId。
 */
async function resolveManager(actor: Actor, managerId: string): Promise<string> {
  const { db } = await import("@/lib/db");
  const manager = await db.user.findFirst({
    where: {
      id: managerId,
      teamId: actor.teamId,
      deletedAt: null,
      active: true,
      role: { in: ["SUPERVISOR", "ADMIN"] },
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

  // 成员才归属主管；主管/管理员是架构顶层（managerId 为空）。
  // 主管创建成员时自动归属到自己名下；超管按弹窗选择的主管指派。
  let managerId: string | null = null;
  if (data.role === "MEMBER") {
    if (actor.role === "SUPERVISOR") {
      managerId = actor.id;
    } else if (actor.role === "ADMIN" && data.managerId) {
      managerId = await resolveManager(actor, data.managerId);
    }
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
  if (target.role !== "MEMBER") {
    throw new UserServiceError("INVALID_MANAGER");
  }

  const nextManagerId = managerId ? await resolveManager(actor, managerId) : null;

  const updated = await db.user.update({
    where: { id: target.id },
    data: { managerId: nextManagerId },
    select: safeUserSelect,
  });
  return updated;
}

export async function updateUserRole(
  actor: Actor,
  userId: string,
  role: Role,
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
        const updated = await transaction.user.updateMany({
          where: {
            id: target.id,
            teamId: actor.teamId,
            sessionVersion: target.sessionVersion,
          },
          data: { role: nextRole, sessionVersion: { increment: 1 } },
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
