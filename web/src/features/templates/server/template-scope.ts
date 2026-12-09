import type { Prisma } from "@/generated/prisma/client";
import type { Actor } from "@/lib/authorization";

export type TemplateVisibility = "TEAM" | "DEPARTMENT" | "PRIVATE";

type UserDepartmentReader = {
  user: {
    findUnique: (args: {
      where: { id: string };
      select: {
        departmentId: true;
        manager: { select: { departmentId: true } };
      };
    }) => Promise<{
      departmentId: string | null;
      manager: { departmentId: string | null } | null;
    } | null>;
  };
};

/**
 * Resolve the actor's effective department: supervisors hold `departmentId` directly,
 * members derive it from `manager.departmentId`, and admins are team-wide (`null`).
 */
export async function resolveActorDepartmentId(
  client: UserDepartmentReader,
  actor: Actor,
): Promise<string | null> {
  if (actor.role === "ADMIN") return null;

  const user = await client.user.findUnique({
    where: { id: actor.id },
    select: {
      departmentId: true,
      manager: { select: { departmentId: true } },
    },
  });

  return user?.departmentId ?? user?.manager?.departmentId ?? null;
}

/**
 * Shared library templates visible to and forkable by `actor` (never includes `PRIVATE` forks).
 */
export function reusableLibraryTemplateWhere(
  actor: Actor,
  departmentId: string | null,
): Prisma.NodeTemplateWhereInput {
  if (actor.role === "ADMIN") {
    return {
      teamId: actor.teamId,
      visibility: { in: ["TEAM", "DEPARTMENT"] },
    };
  }

  return {
    teamId: actor.teamId,
    OR: [
      { visibility: "TEAM" },
      { visibility: "DEPARTMENT", ownerId: actor.id },
      ...(departmentId
        ? [{ visibility: "DEPARTMENT" as const, departmentId }]
        : []),
    ],
  };
}

/**
 * All templates `actor` can view or select when creating a project
 * (shared library templates plus `actor`'s own `PRIVATE` forks).
 */
export function usableTemplateWhere(
  actor: Actor,
  departmentId: string | null,
): Prisma.NodeTemplateWhereInput {
  return {
    teamId: actor.teamId,
    OR: [
      reusableLibraryTemplateWhere(actor, departmentId),
      { visibility: "PRIVATE", ownerId: actor.id },
    ],
  };
}

/**
 * Write permission check: private forks belong strictly to owner; shared originals
 * are editable only by owner (with legacy unowned TEAM templates managed by supervisors/admins).
 */
export function canManageTemplate(
  actor: Actor,
  template: {
    teamId: string;
    ownerId: string | null;
    visibility: TemplateVisibility;
  },
): boolean {
  if (template.teamId !== actor.teamId) return false;
  if (template.visibility === "PRIVATE") return template.ownerId === actor.id;
  if (template.ownerId === null) {
    return actor.role === "SUPERVISOR" || actor.role === "ADMIN";
  }
  return template.ownerId === actor.id;
}
