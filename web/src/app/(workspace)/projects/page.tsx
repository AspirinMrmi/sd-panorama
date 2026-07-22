import { Circle, CircleAlert, Check, LoaderCircle } from "lucide-react";
import { NewProjectDialog } from "@/features/projects/components/new-project-dialog";
import {
  listOwnedActiveProjects,
  listTeamMemberOptions,
  listTeamTemplateOptions,
} from "@/features/projects/server/project-queries";
import { listProjectAudit } from "@/features/audit/server/audit-queries";
import { ProjectTimeline } from "@/features/timeline/components/project-timeline";
import { requireUser } from "@/lib/authorization";

const legend = [
  { label: "已完成", Icon: Check, className: "bg-emerald-600" },
  { label: "进行中", Icon: LoaderCircle, className: "bg-blue-600" },
  { label: "阻塞", Icon: CircleAlert, className: "bg-red-600" },
  { label: "未开始", Icon: Circle, className: "bg-slate-300" },
];

export default async function ProjectsPage() {
  const actor = await requireUser();
  const [projects, templates, members] = await Promise.all([
    listOwnedActiveProjects(actor),
    listTeamTemplateOptions(actor),
    listTeamMemberOptions(actor),
  ]);
  const auditByProjectId = Object.fromEntries(
    await Promise.all(
      projects.map(async (project) => [
        project.id,
        await listProjectAudit(actor, project.id),
      ] as const),
    ),
  );

  return (
    <div className="flex min-h-full flex-col bg-slate-100">
      <div className="flex h-14 items-center border-b border-slate-200 bg-white px-4">
        <div>
          <h1 className="text-sm font-semibold text-slate-800">我的在行项目</h1>
          <p className="mt-0.5 text-[11px] text-slate-500">共 {projects.length} 个项目</p>
        </div>
        <div className="ml-7 inline-flex h-7 items-center rounded border border-blue-200 bg-blue-50 px-2.5 text-xs font-medium text-blue-700">
          全流程时间轴
        </div>
        <div className="ml-auto">
          <NewProjectDialog templates={templates} />
        </div>
      </div>

      <div className="flex h-9 items-center gap-5 border-b border-slate-200 bg-slate-50 px-4">
        {legend.map(({ label, Icon, className }) => (
          <span key={label} className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
            <span className={`grid size-4 place-items-center rounded-full text-white ${className}`}>
              <Icon className="size-2.5" aria-hidden="true" />
            </span>
            {label}
          </span>
        ))}
      </div>

      {projects.length > 0 ? (
        <div className="min-h-0 flex-1 overflow-hidden">
          <ProjectTimeline
            actorId={actor.id}
            projects={projects}
            members={members}
            auditByProjectId={auditByProjectId}
          />
        </div>
      ) : (
        <div className="flex min-h-80 flex-1 flex-col items-center justify-center border-t border-slate-200 bg-white">
          <p className="mb-4 text-sm font-medium text-slate-600">还没有在行项目</p>
          <NewProjectDialog templates={templates} />
        </div>
      )}
    </div>
  );
}
