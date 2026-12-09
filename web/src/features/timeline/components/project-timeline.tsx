"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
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

export const DEFAULT_PROJECT_COLUMN_WIDTH = 240;
export const MIN_PROJECT_COLUMN_WIDTH = 180;
export const MAX_PROJECT_COLUMN_WIDTH = 520;
export const PROJECT_COLUMN_WIDTH_STORAGE_KEY =
  "sd-panorama.timeline.project-column-width";

let widthMemoryFallback = DEFAULT_PROJECT_COLUMN_WIDTH;
const widthListeners = new Set<() => void>();

export function clampProjectColumnWidth(value: number): number {
  return Math.min(
    MAX_PROJECT_COLUMN_WIDTH,
    Math.max(MIN_PROJECT_COLUMN_WIDTH, Math.round(value)),
  );
}

const projectColumnWidthStore = {
  read(): number {
    try {
      const raw = window.localStorage.getItem(PROJECT_COLUMN_WIDTH_STORAGE_KEY);
      if (raw === null || raw.trim() === "") {
        return DEFAULT_PROJECT_COLUMN_WIDTH;
      }
      const parsed = Number(raw);
      if (!Number.isFinite(parsed)) return DEFAULT_PROJECT_COLUMN_WIDTH;
      return clampProjectColumnWidth(parsed);
    } catch {
      return widthMemoryFallback;
    }
  },
  getServerSnapshot(): number {
    return DEFAULT_PROJECT_COLUMN_WIDTH;
  },
  write(next: number): void {
    const clamped = clampProjectColumnWidth(next);
    widthMemoryFallback = clamped;
    try {
      window.localStorage.setItem(
        PROJECT_COLUMN_WIDTH_STORAGE_KEY,
        String(clamped),
      );
    } catch {
      // Retain in-memory width when browser storage is restricted.
    }
    for (const listener of widthListeners) {
      listener();
    }
  },
  subscribe(listener: () => void): () => void {
    widthListeners.add(listener);
    const onStorage = (event: StorageEvent) => {
      if (
        event.key === null ||
        event.key === PROJECT_COLUMN_WIDTH_STORAGE_KEY
      ) {
        listener();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      widthListeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  },
};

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
  const projectColumnWidth = useSyncExternalStore(
    projectColumnWidthStore.subscribe,
    projectColumnWidthStore.read,
    projectColumnWidthStore.getServerSnapshot,
  );
  const [isResizing, setIsResizing] = useState(false);
  const cleanupDragRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupDragRef.current?.();
    };
  }, []);

  function handleResizePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();

    cleanupDragRef.current?.();
    const startX = event.clientX;
    const startWidth = projectColumnWidth;
    const prevUserSelect = document.body.style.userSelect;
    const prevCursor = document.body.style.cursor;

    setIsResizing(true);
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";

    const onPointerMove = (moveEvent: PointerEvent) => {
      projectColumnWidthStore.write(startWidth + (moveEvent.clientX - startX));
    };

    const stopDrag = () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", stopDrag);
      window.removeEventListener("pointercancel", stopDrag);
      document.body.style.userSelect = prevUserSelect;
      document.body.style.cursor = prevCursor;
      cleanupDragRef.current = null;
      setIsResizing(false);
    };

    cleanupDragRef.current = stopDrag;
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", stopDrag);
    window.addEventListener("pointercancel", stopDrag);
  }

  function handleResizeKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      projectColumnWidthStore.write(projectColumnWidth - 16);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      projectColumnWidthStore.write(projectColumnWidth + 16);
    } else if (event.key === "Home") {
      event.preventDefault();
      projectColumnWidthStore.write(MIN_PROJECT_COLUMN_WIDTH);
    } else if (event.key === "End") {
      event.preventDefault();
      projectColumnWidthStore.write(MAX_PROJECT_COLUMN_WIDTH);
    }
  }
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
        style={{ gridTemplateColumns: `${projectColumnWidth}px minmax(0, 1fr)` }}
        className="grid bg-surface-2"
      >
        <aside className="sticky left-0 z-20 min-w-0 border-r border-border bg-surface-2 shadow-[4px_0_10px_rgba(15,23,42,0.04)]">
          <div className="flex h-12 items-center border-b border-border bg-muted px-4 text-[11px] font-semibold text-muted-foreground">
            <span className="truncate">项目 / 负责人</span>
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
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="调整项目列宽度"
            aria-valuenow={projectColumnWidth}
            aria-valuemin={MIN_PROJECT_COLUMN_WIDTH}
            aria-valuemax={MAX_PROJECT_COLUMN_WIDTH}
            tabIndex={0}
            title="拖动调整列宽，双击恢复默认宽度"
            onPointerDown={handleResizePointerDown}
            onDoubleClick={() =>
              projectColumnWidthStore.write(DEFAULT_PROJECT_COLUMN_WIDTH)
            }
            onKeyDown={handleResizeKeyDown}
            className="group absolute top-0 right-0 bottom-0 z-30 -mr-1 w-2 cursor-col-resize select-none touch-none outline-none"
          >
            <span
              aria-hidden="true"
              className={`mx-auto block h-full w-0.5 transition-colors ${
                isResizing
                  ? "bg-brand"
                  : "bg-transparent group-hover:bg-brand/60 group-focus-visible:bg-brand"
              }`}
            />
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute top-4 left-1/2 h-4 w-1 -translate-x-1/2 rounded-full transition-colors ${
                isResizing
                  ? "bg-brand"
                  : "bg-border group-hover:bg-brand group-focus-visible:bg-brand"
              }`}
            />
          </div>
        </aside>

        <section
          className="min-w-0 overflow-x-auto"
          aria-label="项目完整节点时间轴"
        >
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
