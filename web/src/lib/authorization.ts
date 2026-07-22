export type Actor = {
  id: string;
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

export async function requireUser(): Promise<Actor> {
  const { auth } = await import("@/auth");
  const session = await auth();

  if (!session?.user) throw new AuthorizationError();

  return {
    id: session.user.id,
    role: session.user.role,
    teamId: session.user.teamId,
  };
}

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
