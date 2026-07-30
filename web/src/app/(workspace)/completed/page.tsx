import { CompletedProjectsList } from "@/features/projects/components/completed-projects-list";
import { listVisibleCompletedProjects } from "@/features/projects/server/completed-project-queries";
import { listTeamMemberOptions } from "@/features/projects/server/project-queries";
import { requireUser } from "@/lib/authorization";

export default async function CompletedProjectsPage() {
  const actor = await requireUser();
  const [projects, members] = await Promise.all([
    listVisibleCompletedProjects(actor),
    listTeamMemberOptions(actor),
  ]);

  return (
    <div className="flex min-h-full flex-col bg-surface-1">
      <div className="flex h-14 items-center border-b border-border bg-surface-2 px-5">
        <div>
          <h1 className="text-sm font-semibold text-foreground">已完成项目</h1>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            共 {projects.length} 个项目
          </p>
        </div>
      </div>
      <div className="min-h-0 flex-1 py-3">
        <CompletedProjectsList
          projects={projects}
          canRestore={actor.role === "SUPERVISOR"}
          canDelete={actor.role === "SUPERVISOR"}
          members={members}
        />
      </div>
    </div>
  );
}
