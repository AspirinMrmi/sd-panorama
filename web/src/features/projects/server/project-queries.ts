import type { NodeStatus } from "@/features/timeline/domain/types";
import type { Actor } from "@/lib/authorization";

export type ProjectTimelineNodeView = {
  id: string;
  name: string;
  sortOrder: number;
  status: NodeStatus;
  responsibleUserId: string | null;
  responsibleUserName: string | null;
  responsibleParty: string | null;
  requiresSdFollowUp: boolean;
  contextOnly: boolean;
  plannedCompletedAt: string | null;
  actualCompletedAt: string | null;
};

export type ProjectTimelineView = {
  id: string;
  code: string;
  name: string;
  customer: string;
  description: string;
  owner: { id: string; name: string };
  version: number;
  updatedAt: string;
  nodes: ProjectTimelineNodeView[];
};

export type TemplateOption = {
  id: string;
  name: string;
};

export type ProjectMemberOption = {
  id: string;
  name: string;
};

function toIsoString(value: Date | null) {
  return value?.toISOString() ?? null;
}

export async function listOwnedActiveProjects(
  actor: Actor,
): Promise<ProjectTimelineView[]> {
  const { db } = await import("@/lib/db");
  const projects = await db.project.findMany({
    where: { teamId: actor.teamId, ownerId: actor.id, status: "ACTIVE" },
    orderBy: { updatedAt: "desc" },
    include: {
      owner: true,
      nodes: {
        orderBy: { sortOrder: "asc" },
        include: { responsibleUser: true },
      },
    },
  });

  return projects.map((project) => ({
    id: project.id,
    code: project.code,
    name: project.name,
    customer: project.customer,
    description: project.description ?? "",
    owner: { id: project.owner.id, name: project.owner.name },
    version: project.version,
    updatedAt: project.updatedAt.toISOString(),
    nodes: project.nodes.map((node) => ({
      id: node.id,
      name: node.name,
      sortOrder: node.sortOrder,
      status: node.status,
      responsibleUserId: node.responsibleUserId,
      responsibleUserName: node.responsibleUser?.name ?? null,
      responsibleParty: node.responsibleParty,
      requiresSdFollowUp: node.requiresSdFollowUp,
      contextOnly: node.contextOnly,
      plannedCompletedAt: toIsoString(node.plannedCompletedAt),
      actualCompletedAt: toIsoString(node.actualCompletedAt),
    })),
  }));
}

export async function listTeamMemberOptions(
  actor: Actor,
): Promise<ProjectMemberOption[]> {
  const { db } = await import("@/lib/db");
  return db.user.findMany({
    where: { teamId: actor.teamId, active: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

export async function listTeamTemplateOptions(
  actor: Actor,
): Promise<TemplateOption[]> {
  const { db } = await import("@/lib/db");

  return db.nodeTemplate.findMany({
    where: { teamId: actor.teamId },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}
