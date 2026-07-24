import { hash } from "bcryptjs";
import type { Role } from "@/generated/prisma/enums";
import {
  createUserSchema,
  passwordSchema,
  roleSchema,
  userIdSchema,
  type CreateUserInput,
} from "@/features/team/user-schemas";
import type { Actor } from "@/lib/authorization";
import { assertAdmin } from "@/lib/authorization";

const safeUserSelect = {
  id: true,
  name: true,
  login: true,
  role: true,
  active: true,
  createdAt: true,
  updatedAt: true,
} as const;

export type TeamUser = {
  id: string;
  name: string;
  login: string;
  role: Role;
  active: boolean;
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
  | "USER_VERSION_CONFLICT";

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

export async function listTeamUsers(actor: Actor): Promise<TeamUser[]> {
  assertAdmin(actor);
  const { db } = await import("@/lib/db");
  return db.user.findMany({
    where: { teamId: actor.teamId, deletedAt: null },
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: safeUserSelect,
  });
}

export async function createUser(
  actor: Actor,
  input: CreateUserInput,
): Promise<TeamUser> {
  assertAdmin(actor);
  const data = createUserSchema.parse(input);
  const { db } = await import("@/lib/db");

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

export async function updateUserRole(
  actor: Actor,
  userId: string,
  role: Role,
): Promise<TeamUser> {
  assertAdmin(actor);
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
  assertAdmin(actor);
  const targetId = userIdSchema.parse(userId);
  const nextPassword = passwordSchema.parse(password);
  const { db } = await import("@/lib/db");

  return db.$transaction(async (transaction) => {
    const target = await transaction.user.findFirst({
      where: { id: targetId, teamId: actor.teamId },
      select: { id: true, sessionVersion: true },
    });
    if (!target) throw new UserServiceError("USER_NOT_FOUND");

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
  assertAdmin(actor);
  const targetId = userIdSchema.parse(userId);
  const { db } = await import("@/lib/db");

  return db.$transaction(
    async (transaction) => {
      const target = await transaction.user.findFirst({
        where: { id: targetId, teamId: actor.teamId },
        select: { id: true, role: true, active: true, sessionVersion: true },
      });
      if (!target) throw new UserServiceError("USER_NOT_FOUND");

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
  assertAdmin(actor);
  const targetId = userIdSchema.parse(userId);
  const { db } = await import("@/lib/db");

  return db.$transaction(
    async (transaction) => {
      const target = await transaction.user.findFirst({
        where: { id: targetId, teamId: actor.teamId },
        select: { id: true, role: true, active: true, sessionVersion: true, deletedAt: true },
      });
      if (!target) throw new UserServiceError("USER_NOT_FOUND");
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
