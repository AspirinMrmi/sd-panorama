import { redirect } from "next/navigation";
import { listProjectAudit } from "@/features/audit/server/audit-queries";
import { listTeamMemberOptions } from "@/features/projects/server/project-queries";
import { TeamProjectsWorkspace } from "@/features/team/components/team-projects-workspace";
import { listTeamActiveProjectGroups } from "@/features/team/server/team-project-queries";
import { teamProjectFilterSchema } from "@/features/team/server/team-project-queries";
import {
  assertSupervisor,
  requireUser,
} from "@/lib/authorization";

type TeamProjectsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function TeamProjectsPage({
  searchParams,
}: TeamProjectsPageProps) {
  const actor = await requireUser();
  try {
    assertSupervisor(actor);
  } catch {
    redirect("/projects");
  }

  const rawFilters = await searchParams;
  const now = new Date();
  const groups = await listTeamActiveProjectGroups(actor, rawFilters, now);
  const filters = teamProjectFilterSchema.parse(rawFilters);
  const members = await listTeamMemberOptions(actor);
  const projects = groups.flatMap((group) => group.projects);
  const auditByProjectId = Object.fromEntries(
    await Promise.all(
      projects.map(
        async (project) =>
          [project.id, await listProjectAudit(actor, project.id)] as const,
      ),
    ),
  );

  return (
    <TeamProjectsWorkspace
      actorId={actor.id}
      groups={groups}
      members={members}
      auditByProjectId={auditByProjectId}
      filters={filters}
      now={now.toISOString()}
    />
  );
}
