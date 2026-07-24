import { cache } from "react";

export type Actor = {
  id: string;
  name?: string | null;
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
    role: user.role,
    teamId: user.teamId,
  };
});

export function assertProjectAccess(actor: Actor, project: ProjectOwnership) {
  if (actor.teamId !== project.teamId) throw new AuthorizationError();
  if (actor.role === "MEMBER" && actor.id !== project.ownerId) {
    throw new AuthorizationError();
  }
  if (actor.role === "ADMIN" && actor.id !== project.ownerId) {
    throw new AuthorizationError();
  }
}

export function assertSupervisor(actor: Actor) {
  if (actor.role !== "SUPERVISOR") throw new AuthorizationError();
}

export function assertAdmin(actor: Actor) {
  if (actor.role !== "ADMIN") throw new AuthorizationError();
}
