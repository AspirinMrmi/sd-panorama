"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  isUnauthenticatedActionResult,
  redirectToLogin,
} from "@/features/auth/client/redirect-to-login";
import { completeProjectAction } from "@/features/projects/complete-actions";
import { CompleteProjectDialog } from "@/features/projects/components/complete-project-dialog";
import { CompletionCelebration } from "@/features/projects/components/completion-celebration";
import type { ProjectTimelineView } from "@/features/projects/server/project-queries";
import type { UpdateNodeResult } from "@/features/timeline/server/update-node";
import { ProjectCell, ProjectRow } from "./project-row";

type ProjectTimelineProps = {
  actorId: string;
  actorRole?: "MEMBER" | "SUPERVISOR" | "ADMIN";
  projects: ProjectTimelineView[];
  members?: Array<{ id: string; name: string }>;
  onProjectCompletionPrompt?: (
    projectId: string,
    result: UpdateNodeResult,
  ) => void;
  onProjectMutationCommitted?: (project: ProjectTimelineView) => void;
  onProjectCompleted?: (projectId: string) => void;
};

type ProjectOverride = {
  sourceVersion: number;
  project: ProjectTimelineView;
};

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
  actorRole,
  projects,
  members = [],
  onProjectCompletionPrompt,
  onProjectMutationCommitted,
  onProjectCompleted,
}: ProjectTimelineProps) {
  const router = useRouter();
  const [projectOverrides, setProjectOverrides] = useState<
    Record<string, ProjectOverride>
  >({});
  const [completionPrompt, setCompletionPrompt] = useState<{
    projectId: string;
    expectedVersion: number;
  } | null>(null);
  const [completionPending, setCompletionPending] = useState(false);
  const [completionError, setCompletionError] = useState<string | null>(null);
  const [completedProjectIds, setCompletedProjectIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [celebrationCount, setCelebrationCount] = useState(0);
  const timelineProjects = projects
    .map((project) => {
      const override = projectOverrides[project.id];
      return override?.sourceVersion === project.version
        ? override.project
        : project;
    })
    .filter((project) => !completedProjectIds.has(project.id));
  const slotCount = timelineProjects.length
    ? Math.max(...timelineProjects.map((project) => project.nodes.length))
    : 0;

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
      setCompletionError(null);
      setCompletionPrompt({
        projectId,
        expectedVersion: result.projectVersion,
      });
      onProjectCompletionPrompt?.(projectId, result);
    }
  }

  async function confirmProjectCompletion() {
    if (!completionPrompt || completionPending) return;
    setCompletionPending(true);
    setCompletionError(null);

    try {
      const response = await completeProjectAction(completionPrompt);
      if (!response.ok) {
        if (isUnauthenticatedActionResult(response)) {
          redirectToLogin();
          return;
        }
        setCompletionError(response.message);
        return;
      }

      const completedProjectId = completionPrompt.projectId;
      setCompletedProjectIds((current) => {
        const next = new Set(current);
        next.add(completedProjectId);
        return next;
      });
      setCompletionPrompt(null);
      setCelebrationCount((current) => current + 1);
      onProjectCompleted?.(completedProjectId);
      router.refresh();
    } catch {
      setCompletionError("操作失败，请重试");
    } finally {
      setCompletionPending(false);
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
    <>
      <div
        data-testid="project-timeline-grid"
        data-completion-prompt-project-id={
          completionPrompt?.projectId ?? undefined
        }
        className="grid min-w-[1180px] grid-cols-[240px_minmax(960px,1fr)] bg-surface-2"
      >
        <aside className="sticky left-0 z-20 border-r border-border bg-surface-2 shadow-[4px_0_10px_rgba(15,23,42,0.04)]">
          <div className="flex h-12 items-center border-b border-border bg-muted px-4 text-[11px] font-semibold text-muted-foreground">
            项目 / 负责人
          </div>
          {timelineProjects.map((project) => (
            <ProjectCell
              key={project.id}
              project={project}
              members={members}
              canEdit={project.owner.id === actorId}
              canDelete={
                actorRole === "SUPERVISOR" || project.owner.id === actorId
              }
              onProjectChanged={commitManagedProject}
              onRequestCompletion={(currentProject) => {
                setCompletionError(null);
                setCompletionPrompt({
                  projectId: currentProject.id,
                  expectedVersion: currentProject.version,
                });
              }}
            />
          ))}
        </aside>

        <section className="overflow-x-auto" aria-label="项目完整节点时间轴">
          <div className="min-w-max">
            <div className="flex h-12 border-b border-border bg-muted">
              {Array.from({ length: slotCount }).map((_, index) => (
                <div
                  key={index}
                  className="flex w-40 shrink-0 items-center justify-center border-r border-border/70 text-[11px] font-medium text-muted-foreground"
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
                canEdit={project.owner.id === actorId}
                onCommitted={(result) =>
                  commitProjectUpdate(project.id, result)
                }
              />
            ))}
          </div>
        </section>
      </div>
      <CompleteProjectDialog
        open={completionPrompt !== null}
        pending={completionPending}
        errorMessage={completionError}
        onOpenChange={(open) => {
          if (!open && !completionPending) {
            setCompletionPrompt(null);
            setCompletionError(null);
          }
        }}
        onConfirm={() => void confirmProjectCompletion()}
      />
      {celebrationCount > 0 ? (
        <CompletionCelebration key={celebrationCount} />
      ) : null}
    </>
  );
}
