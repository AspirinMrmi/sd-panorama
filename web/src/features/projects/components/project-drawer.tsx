"use client";

import { useState } from "react";
import { AuditList } from "@/features/audit/components/audit-list";
import type { ProjectAuditView } from "@/features/audit/server/audit-queries";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import type { ProjectTimelineView } from "@/features/projects/server/project-queries";
import { NodeEditor } from "./node-editor";
import { ProjectForm } from "./project-form";

type Tab = "metadata" | "nodes" | "audit";

const tabs: Array<{ id: Tab; label: string }> = [
  { id: "metadata", label: "项目资料" },
  { id: "nodes", label: "节点设置" },
  { id: "audit", label: "操作记录" },
];

type Props = {
  project: ProjectTimelineView;
  members: Array<{ id: string; name: string }>;
  audits: ProjectAuditView[];
  onProjectChanged: (project: ProjectTimelineView) => void;
};

export function ProjectDrawer({
  project,
  members,
  audits: initialAudits,
  onProjectChanged,
}: Props) {
  const [auditOverride, setAuditOverride] = useState({
    source: initialAudits,
    value: initialAudits,
  });
  const [tab, setTab] = useState<Tab>("metadata");
  const audits =
    auditOverride.source === initialAudits
      ? auditOverride.value
      : initialAudits;

  function updateAudits(nextAudits: ProjectAuditView[]) {
    setAuditOverride({ source: initialAudits, value: nextAudits });
  }

  function commitProject(nextProject: ProjectTimelineView) {
    onProjectChanged(nextProject);
  }

  return (
    <Sheet>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label={`打开项目详情：${project.code} ${project.name}`}
          className="block max-w-full truncate text-left text-[13px] font-semibold text-slate-800 outline-none hover:text-blue-700 hover:underline focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {project.code} {project.name}
        </button>
      </SheetTrigger>
      <SheetContent
        side="right"
        aria-label={project.name}
        className="w-[680px]! max-w-[calc(100vw-24px)]! gap-0 sm:max-w-[680px]!"
      >
        <SheetHeader className="border-b border-slate-200 px-5 py-4">
          <SheetTitle>{project.name}</SheetTitle>
          <SheetDescription>
            {project.code} · {project.customer} · 负责人 {project.owner.name}
          </SheetDescription>
        </SheetHeader>
        <div role="tablist" className="flex h-10 border-b border-slate-200 px-5">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              aria-controls={`project-drawer-panel-${item.id}`}
              onClick={() => setTab(item.id)}
              className={`mr-6 border-b-2 px-0 text-xs font-medium ${
                tab === item.id
                  ? "border-blue-600 text-blue-700"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {tab === "metadata" && (
            <section id="project-drawer-panel-metadata" role="tabpanel">
              <ProjectForm
                project={project}
                onSaved={(result, nextAudits) => {
                  updateAudits(nextAudits);
                  commitProject({
                    ...project,
                    ...result.project,
                    version: result.projectVersion,
                  });
                }}
              />
            </section>
          )}
          {tab === "nodes" && (
            <section id="project-drawer-panel-nodes" role="tabpanel">
              <NodeEditor
                projectId={project.id}
                projectVersion={project.version}
                nodes={project.nodes}
                members={members}
                onCommitted={(projectVersion, nodes, nextAudits) => {
                  updateAudits(nextAudits);
                  commitProject({ ...project, version: projectVersion, nodes });
                }}
              />
            </section>
          )}
          {tab === "audit" && (
            <section id="project-drawer-panel-audit" role="tabpanel">
              <AuditList events={audits} />
            </section>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
