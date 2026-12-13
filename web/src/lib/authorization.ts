import { cache } from "react";
import {
  DEMO_ACCOUNTS,
  DEMO_ROLE_COOKIE,
  isDemoMode,
  parseDemoRole,
} from "@/features/demo/demo-config";

export type Actor = {
  id: string;
  name?: string | null;
  avatar?: string | null;
  role: "MEMBER" | "SUPERVISOR" | "ADMIN";
  teamId: string;
};

export type ProjectOwnership = {
  ownerId: string;
  teamId: string;
};

export class AuthorizationError extends Error {
  readonly code = "FORBIDDEN";

  constructor() {
    super("FORBIDDEN");
    this.name = "AuthorizationError";
  }
}

export class AuthenticationError extends Error {
  readonly code = "UNAUTHENTICATED";

  constructor() {
    super("UNAUTHENTICATED");
    this.name = "AuthenticationError";
  }
}

export function isAuthenticationError(
  error: unknown,
): error is AuthenticationError | { code: "UNAUTHENTICATED" } {
  return (
    error instanceof AuthenticationError ||
    (typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "UNAUTHENTICATED")
  );
}

export const requireUser = cache(async (): Promise<Actor> => {
  if (isDemoMode()) {
    const { cookies } = await import("next/headers");
    const cookieStore = await cookies();
    const roleKey = parseDemoRole(cookieStore.get(DEMO_ROLE_COOKIE)?.value);
    const demoAccount = DEMO_ACCOUNTS[roleKey];
    const { db } = await import("@/lib/db");
    const demoUser = await db.user.findUnique({
      where: { id: demoAccount.id },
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
    if (demoUser?.active && !demoUser.deletedAt) {
      return {
        id: demoUser.id,
        name: demoUser.name,
        avatar: demoUser.avatar ?? null,
        role: demoUser.role,
        teamId: demoUser.teamId,
      };
    }
    throw new AuthenticationError();
  }

  const { readSessionToken } = await import(
    "@/features/auth/server/read-session-token"
  );
  const token = await readSessionToken();

  if (
    !token ||
    typeof token.id !== "string" ||
    typeof token.sessionVersion !== "number" ||
    !Number.isInteger(token.sessionVersion) ||
    token.sessionVersion < 0
  ) {
    throw new AuthenticationError();
  }

  const { db } = await import("@/lib/db");
  const user = await db.user.findUnique({
    where: { id: token.id },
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

  if (
    !user?.active ||
    user.deletedAt ||
    user.sessionVersion !== token.sessionVersion
  ) {
    throw new AuthenticationError();
  }

  return {
    id: user.id,
    name: user.name,
    avatar: user.avatar ?? null,
    role: user.role,
    teamId: user.teamId,
  };
});

/**
 * 只读门禁：主管可查看团队内全部项目；成员/管理员仅可查看本人负责的项目。
 */
export function assertProjectAccess(actor: Actor, project: ProjectOwnership) {
  if (actor.teamId !== project.teamId) throw new AuthorizationError();
  if (actor.role !== "SUPERVISOR" && actor.id !== project.ownerId) {
    throw new AuthorizationError();
  }
}

/**
 * 写入门禁：任何角色都只能修改本人负责（owner）的项目。
 * 主管对下属/他人项目只读，不能改状态或编辑（项目恢复走 assertSupervisor 单独授权）。
 */
export function assertProjectWriteAccess(
  actor: Actor,
  project: ProjectOwnership,
) {
  if (actor.teamId !== project.teamId) throw new AuthorizationError();
  if (actor.id !== project.ownerId) throw new AuthorizationError();
}

export function assertSupervisor(actor: Actor) {
  if (actor.role !== "SUPERVISOR") throw new AuthorizationError();
}

export function assertAdmin(actor: Actor) {
  if (actor.role !== "ADMIN") throw new AuthorizationError();
}

/**
 * 团队管理门禁：超级管理员与主管均可维护本团队成员。
 * 主管仅能操作本团队（各 service 内部以 teamId 限定），且不可操作管理员账号
 * （见 user-service 内的细粒度校验：不能改管理员密码、不能改/删/停用管理员、不能赋管理员角色）。
 */
export function assertTeamManager(actor: Actor) {
  if (actor.role !== "ADMIN" && actor.role !== "SUPERVISOR") {
    throw new AuthorizationError();
  }
}
