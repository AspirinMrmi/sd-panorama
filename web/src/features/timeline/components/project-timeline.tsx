import type { ProjectTimelineView } from "@/features/projects/server/project-queries";
import { ProjectCell, ProjectRow } from "./project-row";

type ProjectTimelineProps = {
  actorId: string;
  projects: ProjectTimelineView[];
};

export function ProjectTimeline({ actorId, projects }: ProjectTimelineProps) {
  const slotCount = Math.max(6, ...projects.map((project) => project.nodes.length));

  return (
    <div
      data-testid="project-timeline-grid"
      className="grid min-w-[1180px] grid-cols-[240px_minmax(960px,1fr)] bg-white"
    >
      <aside className="sticky left-0 z-20 border-r border-slate-200 bg-white shadow-[4px_0_10px_rgba(15,23,42,0.04)]">
        <div className="flex h-12 items-center border-b border-slate-200 bg-slate-50 px-4 text-[11px] font-semibold text-slate-500">
          项目 / 负责人
        </div>
        {projects.map((project) => (
          <ProjectCell key={project.id} project={project} />
        ))}
      </aside>

      <section className="overflow-x-auto" aria-label="项目完整节点时间轴">
        <div className="min-w-max">
          <div className="flex h-12 border-b border-slate-200 bg-slate-50">
            {Array.from({ length: slotCount }).map((_, index) => (
              <div
                key={index}
                className="flex w-40 shrink-0 items-center justify-center border-r border-slate-200/70 text-[11px] font-medium text-slate-500"
              >
                节点 {index + 1}
              </div>
            ))}
          </div>
          {projects.map((project) => (
            <ProjectRow
              key={project.id}
              actorId={actorId}
              project={project}
              slotCount={slotCount}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
