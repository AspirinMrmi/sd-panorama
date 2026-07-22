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
  | "LAST_ACTIVE_ADMIN";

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
    where: { teamId: actor.teamId },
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
        select: { id: true, role: true, active: true },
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

      return transaction.user.update({
        where: { id: target.id },
        data: { role: nextRole },
        select: safeUserSelect,
      });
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
      select: { id: true },
    });
    if (!target) throw new UserServiceError("USER_NOT_FOUND");

    return transaction.user.update({
      where: { id: target.id },
      data: { passwordHash: await hash(nextPassword, 12) },
      select: safeUserSelect,
    });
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
        select: { id: true, role: true, active: true },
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

      return transaction.user.update({
        where: { id: target.id },
        data: { active },
        select: safeUserSelect,
      });
    },
    { isolationLevel: "Serializable" },
  );
}
