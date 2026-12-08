import { OwnedProjectsWorkspace } from "@/features/projects/components/owned-projects-workspace";
import {
  listOwnedActiveProjectOverview,
  listTeamMemberOptions,
  listTeamTemplateOptions,
} from "@/features/projects/server/project-queries";
import { requireUser } from "@/lib/authorization";

type ProjectsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ProjectsPage({ searchParams }: ProjectsPageProps) {
  const actor = await requireUser();
  const rawFilters = await searchParams;
  const [overview, templates, members] = await Promise.all([
    listOwnedActiveProjectOverview(actor, {
      exception: rawFilters.exception,
    }),
    listTeamTemplateOptions(actor),
    listTeamMemberOptions(actor),
  ]);
  const exception =
    typeof rawFilters.exception === "string"
      ? rawFilters.exception
      : undefined;

  return (
    <OwnedProjectsWorkspace
      actorId={actor.id}
      actorRole={actor.role}
      overview={overview}
      templates={templates}
      members={members}
      exception={exception}
    />
  );
}
