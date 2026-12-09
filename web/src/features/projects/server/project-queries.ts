import type { NodeStatus } from "@/features/timeline/domain/types";
import {
  projectIsBlocked,
  projectIsOverdue,
} from "@/features/timeline/domain/exceptions";
import {
  resolveActorDepartmentId,
  usableTemplateWhere,
  type TemplateVisibility,
} from "@/features/templates/server/template-scope";
import type { Actor } from "@/lib/authorization";
import { z } from "zod";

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
  visibility?: TemplateVisibility;
  ownerName?: string | null;
  departmentName?: string | null;
};

export type ProjectMemberOption = {
  id: string;
  name: string;
};

export type OwnedActiveProjectOverview = {
  projects: ProjectTimelineView[];
  projectCount: number;
  blockedCount: number;
  overdueCount: number;
};

type TimelineProjectRecord = {
  id: string;
  code: string;
  name: string;
  customer: string;
  description: string | null;
  version: number;
  updatedAt: Date;
  owner: { id: string; name: string };
  nodes: Array<{
    id: string;
    name: string;
    sortOrder: number;
    status: NodeStatus;
    responsibleUserId: string | null;
    responsibleUser: { name: string } | null;
    responsibleParty: string | null;
    requiresSdFollowUp: boolean;
    contextOnly: boolean;
    plannedCompletedAt: Date | null;
    actualCompletedAt: Date | null;
  }>;
};

export const activeProjectFilterSchema = z.object({
  exception: z.enum(["blocked", "overdue"]).optional(),
});

export type ActiveProjectFilters = z.infer<typeof activeProjectFilterSchema>;

function toIsoString(value: Date | null) {
  return value?.toISOString() ?? null;
}

export function toProjectTimelineView(
  project: TimelineProjectRecord,
): ProjectTimelineView {
  return {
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
  };
}

export { projectIsBlocked, projectIsOverdue };

export function filterProjectsByException(
  projects: ProjectTimelineView[],
  exception: ActiveProjectFilters["exception"],
  now: Date,
) {
  if (exception === "blocked") return projects.filter(projectIsBlocked);
  if (exception === "overdue") {
    return projects.filter((project) => projectIsOverdue(project, now));
  }
  return projects;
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

  return projects.map(toProjectTimelineView);
}

export async function listOwnedActiveProjectOverview(
  actor: Actor,
  input: unknown = {},
  now: Date = new Date(),
): Promise<OwnedActiveProjectOverview> {
  const filters = activeProjectFilterSchema.parse(input);
  const projects = await listOwnedActiveProjects(actor);
  return {
    projects: filterProjectsByException(projects, filters.exception, now),
    projectCount: projects.length,
    blockedCount: projects.filter(projectIsBlocked).length,
    overdueCount: projects.filter((project) => projectIsOverdue(project, now))
      .length,
  };
}

export async function listTeamMemberOptions(
  actor: Actor,
): Promise<ProjectMemberOption[]> {
  const { db } = await import("@/lib/db");
  return db.user.findMany({
    where: {
      teamId: actor.teamId,
      active: true,
      deletedAt: null,
      // 主管只看到自己名下的直属成员，不应出现其他主管或超管。
      ...(actor.role === "SUPERVISOR" ? { managerId: actor.id } : {}),
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

export async function listTeamTemplateOptions(
  actor: Actor,
): Promise<TemplateOption[]> {
  const { db } = await import("@/lib/db");
  const departmentId = await resolveActorDepartmentId(db, actor);

  const rows = await db.nodeTemplate.findMany({
    where: usableTemplateWhere(actor, departmentId),
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      visibility: true,
      owner: { select: { name: true } },
      department: { select: { name: true } },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    visibility: row.visibility,
    ownerName: row.owner?.name ?? null,
    departmentName: row.department?.name ?? null,
  }));
}
