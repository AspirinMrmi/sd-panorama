"use client";

import { useState } from "react";
import type { ProjectAuditView } from "@/features/audit/server/audit-queries";
import type { ProjectTimelineView } from "@/features/projects/server/project-queries";
import type { UpdateNodeResult } from "@/features/timeline/server/update-node";
import { ProjectCell, ProjectRow } from "./project-row";

type ProjectTimelineProps = {
  actorId: string;
  projects: ProjectTimelineView[];
  members?: Array<{ id: string; name: string }>;
  auditByProjectId?: Record<string, ProjectAuditView[]>;
  onProjectCompletionPrompt?: (
    projectId: string,
    result: UpdateNodeResult,
  ) => void;
  onProjectMutationCommitted?: (project: ProjectTimelineView) => void;
};

type ProjectOverride = {
  sourceVersion: number;
  project: ProjectTimelineView;
};

const emptyAudits: ProjectAuditView[] = [];

function mergeUpdateResult(
  project: ProjectTimelineView,
  result: UpdateNodeResult,
): ProjectTimelineView {
  const changedNodes = new Map(
    result.changedNodes.map((node) => [node.id, node]),
  );

  return {
    ...project,
    version: result.projectVersion,
    nodes: project.nodes.map((node) => {
      const changedNode = changedNodes.get(node.id);
      return changedNode
        ? {
            ...node,
            status: changedNode.status,
            plannedCompletedAt:
              changedNode.plannedCompletedAt?.toISOString() ?? null,
            actualCompletedAt:
              changedNode.actualCompletedAt?.toISOString() ?? null,
          }
        : node;
    }),
  };
}

export function ProjectTimeline({
  actorId,
  projects,
  members = [],
  auditByProjectId = {},
  onProjectCompletionPrompt,
  onProjectMutationCommitted,
}: ProjectTimelineProps) {
  const [projectOverrides, setProjectOverrides] = useState<
    Record<string, ProjectOverride>
  >({});
  const [completionPromptProjectId, setCompletionPromptProjectId] = useState<
    string | null
  >(null);
  const timelineProjects = projects.map((project) => {
    const override = projectOverrides[project.id];
    return override?.sourceVersion === project.version
      ? override.project
      : project;
  });
  const slotCount = Math.max(
    6,
    ...timelineProjects.map((project) => project.nodes.length),
  );

  function commitProjectUpdate(projectId: string, result: UpdateNodeResult) {
    const sourceProject = projects.find((project) => project.id === projectId);
    const currentProject = timelineProjects.find(
      (project) => project.id === projectId,
    );
    if (!sourceProject || !currentProject) return;
    const nextProject = mergeUpdateResult(currentProject, result);

    setProjectOverrides((current) => ({
      ...current,
      [projectId]: {
        sourceVersion: sourceProject.version,
        project: nextProject,
      },
    }));
    onProjectMutationCommitted?.(nextProject);

    if (result.shouldPromptProjectCompletion) {
      setCompletionPromptProjectId(projectId);
      onProjectCompletionPrompt?.(projectId, result);
    }
  }

  function commitManagedProject(nextProject: ProjectTimelineView) {
    setProjectOverrides((current) => {
      const sourceProject = projects.find(
        (project) => project.id === nextProject.id,
      );
      if (!sourceProject) return current;
      return {
        ...current,
        [nextProject.id]: {
          sourceVersion: sourceProject.version,
          project: nextProject,
        },
      };
    });
    onProjectMutationCommitted?.(nextProject);
  }

  return (
    <div
      data-testid="project-timeline-grid"
      data-completion-prompt-project-id={
        completionPromptProjectId ?? undefined
      }
      className="grid min-w-[1180px] grid-cols-[240px_minmax(960px,1fr)] bg-white"
    >
      <aside className="sticky left-0 z-20 border-r border-slate-200 bg-white shadow-[4px_0_10px_rgba(15,23,42,0.04)]">
        <div className="flex h-12 items-center border-b border-slate-200 bg-slate-50 px-4 text-[11px] font-semibold text-slate-500">
          项目 / 负责人
        </div>
        {timelineProjects.map((project) => (
          <ProjectCell
            key={project.id}
            project={project}
            members={members}
            audits={auditByProjectId[project.id] ?? emptyAudits}
            onProjectChanged={commitManagedProject}
          />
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
          {timelineProjects.map((project) => (
            <ProjectRow
              key={project.id}
              actorId={actorId}
              project={project}
              slotCount={slotCount}
              onCommitted={(result) =>
                commitProjectUpdate(project.id, result)
              }
            />
          ))}
        </div>
      </section>
    </div>
  );
}
