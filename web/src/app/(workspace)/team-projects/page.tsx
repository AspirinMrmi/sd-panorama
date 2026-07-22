import { listProjectAudit } from "@/features/audit/server/audit-queries";
import { listTeamMemberOptions } from "@/features/projects/server/project-queries";
import { TeamProjectFilters } from "@/features/team/components/team-project-filters";
import { TeamProjectGroups } from "@/features/team/components/team-project-groups";
import { listTeamActiveProjectGroups } from "@/features/team/server/team-project-queries";
import { teamProjectFilterSchema } from "@/features/team/server/team-project-queries";
import { requireUser } from "@/lib/authorization";

type TeamProjectsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function TeamProjectsPage({
  searchParams,
}: TeamProjectsPageProps) {
  const actor = await requireUser();
  const rawFilters = await searchParams;
  const groups = await listTeamActiveProjectGroups(actor, rawFilters);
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
  const projectCount = groups.reduce(
    (total, group) => total + group.projectCount,
    0,
  );
  const exceptionCount = groups.reduce(
    (total, group) => total + group.blockedCount + group.overdueCount,
    0,
  );

  return (
    <div className="flex min-h-full flex-col bg-slate-100">
      <div className="flex h-14 items-center border-b border-slate-200 bg-white px-4">
        <div>
          <h1 className="text-sm font-semibold text-slate-800">团队在行项目</h1>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {groups.length} 名成员 · {projectCount} 个项目 · {exceptionCount} 个异常
          </p>
        </div>
      </div>

      <TeamProjectFilters filters={filters} members={members} />

      {groups.length > 0 ? (
        <div className="min-h-0 flex-1 overflow-auto py-3">
          <TeamProjectGroups
            actorId={actor.id}
            groups={groups}
            members={members}
            auditByProjectId={auditByProjectId}
          />
        </div>
      ) : (
        <div className="flex min-h-80 flex-1 items-center justify-center border-t border-slate-200 bg-white text-sm text-slate-500">
          未找到符合条件的团队成员
        </div>
      )}
    </div>
  );
}
