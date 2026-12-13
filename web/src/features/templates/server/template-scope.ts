import type { Prisma } from "@/generated/prisma/client";
import type { Actor } from "@/lib/authorization";

// shortcut: keep existing visibility/departmentId/forkedFromId columns unused (PRIVATE/null) to avoid a destructive migration; drop or re-enable if sharing returns.

/**
 * Every user only sees and uses templates under their own account.
 */
export function usableTemplateWhere(actor: Actor): Prisma.NodeTemplateWhereInput {
  return {
    teamId: actor.teamId,
    ownerId: actor.id,
  };
}

export function canManageTemplate(
  actor: Actor,
  template: {
    teamId: string;
    ownerId: string | null;
  },
): boolean {
  return template.teamId === actor.teamId && template.ownerId === actor.id;
}
