import { redirect } from "next/navigation";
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
  const [groups, members] = await Promise.all([
    listTeamActiveProjectGroups(actor, rawFilters, now),
    listTeamMemberOptions(actor),
  ]);
  const filters = teamProjectFilterSchema.parse(rawFilters);

  return (
    <TeamProjectsWorkspace
      actorId={actor.id}
      actorRole={actor.role}
      groups={groups}
      members={members}
      filters={filters}
      now={now.toISOString()}
    />
  );
}
