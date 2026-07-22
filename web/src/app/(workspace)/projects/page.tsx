import Link from "next/link";
import { Circle, CircleAlert, Check, LoaderCircle } from "lucide-react";
import { NewProjectDialog } from "@/features/projects/components/new-project-dialog";
import {
  listOwnedActiveProjectOverview,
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

function PersonalProjectFilters({ exception }: { exception?: string }) {
  const options = [
    { label: "全部项目", href: "/projects", value: undefined },
    { label: "仅看阻塞", href: "/projects?exception=blocked", value: "blocked" },
    { label: "仅看逾期", href: "/projects?exception=overdue", value: "overdue" },
  ];

  return (
    <nav
      aria-label="我的项目异常筛选"
      className="inline-flex rounded border border-slate-300 bg-slate-50 p-0.5"
    >
      {options.map((option) => {
        const active = exception === option.value;
        return (
          <Link
            key={option.label}
            href={option.href}
            aria-current={active ? "page" : undefined}
            className={
              active
                ? "rounded bg-white px-3 py-1 text-xs font-medium text-slate-900 shadow-sm"
                : "rounded px-3 py-1 text-xs text-slate-500 hover:text-slate-800"
            }
          >
            {option.label}
          </Link>
        );
      })}
    </nav>
  );
}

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
  const { projects } = overview;
  const exception =
    typeof rawFilters.exception === "string"
      ? rawFilters.exception
      : undefined;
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

      <div className="flex h-11 items-center gap-5 border-b border-slate-200 bg-white px-4">
        <span className="text-xs font-medium text-slate-700">
          在行项目 {overview.projectCount}
        </span>
        <span className="text-xs text-red-700">阻塞 {overview.blockedCount}</span>
        <span className="text-xs text-amber-700">逾期 {overview.overdueCount}</span>
        <div className="ml-auto">
          <PersonalProjectFilters exception={exception} />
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
          <p className="mb-4 text-sm font-medium text-slate-600">
            {overview.projectCount > 0 ? "当前筛选下暂无项目" : "还没有在行项目"}
          </p>
          {overview.projectCount === 0 ? (
            <NewProjectDialog templates={templates} />
          ) : null}
        </div>
      )}
    </div>
  );
}
