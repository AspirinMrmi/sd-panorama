import {
  filterProjectsByException,
  projectIsBlocked,
  projectIsOverdue,
  toProjectTimelineView,
  type ProjectTimelineView,
} from "@/features/projects/server/project-queries";
import { assertSupervisor, type Actor } from "@/lib/authorization";
import { z } from "zod";

export type TeamProjectGroup = {
  member: { id: string; name: string };
  projectCount: number;
  blockedCount: number;
  overdueCount: number;
  exceptionProjectCount: number;
  projects: ProjectTimelineView[];
};

export const teamProjectFilterSchema = z.object({
  member: z.preprocess(
    (value) => (value === "" || value === "__all__" ? undefined : value),
    z.string().min(1).optional(),
  ),
  exception: z.enum(["blocked", "overdue"]).optional(),
  q: z.string().trim().max(100).optional(),
});

export type TeamProjectFilters = z.infer<typeof teamProjectFilterSchema>;

function matchesQuery(project: ProjectTimelineView, query: string | undefined) {
  if (!query) return true;
  const normalizedQuery = query.toLocaleLowerCase("zh-CN");
  return [project.code, project.name, project.customer].some((value) =>
    value.toLocaleLowerCase("zh-CN").includes(normalizedQuery),
  );
}

export async function listTeamActiveProjectGroups(
  actor: Actor,
  input: unknown = {},
  now: Date = new Date(),
): Promise<TeamProjectGroup[]> {
  assertSupervisor(actor);
  const filters = teamProjectFilterSchema.parse(input);
  const { db } = await import("@/lib/db");
  const members = await db.user.findMany({
      where: {
        ...(filters.member ? { id: filters.member } : {}),
        // 主管只看自己名下的直属成员（managerId），而非整个团队。
        managerId: actor.id,
        teamId: actor.teamId,
        active: true,
        deletedAt: null,
      },
    orderBy: { name: "asc" },
    include: {
      ownedProjects: {
        where: { teamId: actor.teamId, status: "ACTIVE" },
        orderBy: { updatedAt: "desc" },
        include: {
          owner: true,
          nodes: {
            orderBy: { sortOrder: "asc" },
            include: { responsibleUser: true },
          },
        },
      },
    },
  });

  return members
    .map((member) => {
      const matchingProjects = filterProjectsByException(
        member.ownedProjects
          .map(toProjectTimelineView)
          .filter((project) => matchesQuery(project, filters.q)),
        filters.exception,
        now,
      );

      return {
        member: { id: member.id, name: member.name },
        projectCount: matchingProjects.length,
        blockedCount: matchingProjects.filter(projectIsBlocked).length,
        overdueCount: matchingProjects.filter((project) =>
          projectIsOverdue(project, now),
        ).length,
        exceptionProjectCount: matchingProjects.filter(
          (project) => projectIsBlocked(project) || projectIsOverdue(project, now),
        ).length,
        projects: matchingProjects,
      };
    })
    .filter((group) => group.projects.length > 0);
}
