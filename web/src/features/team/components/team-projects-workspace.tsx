"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ProjectTimelineView } from "@/features/projects/server/project-queries";
import type {
  TeamProjectFilters as TeamProjectFilterValues,
  TeamProjectGroup,
} from "@/features/team/server/team-project-queries";
import {
  projectHasException,
  projectIsBlocked,
  projectIsOverdue,
} from "@/features/timeline/domain/exceptions";
import { TeamProjectFilters } from "./team-project-filters";
import { TeamProjectGroups } from "./team-project-groups";

type TeamProjectsWorkspaceProps = {
  actorId: string;
  actorRole?: "MEMBER" | "SUPERVISOR" | "ADMIN";
  groups: TeamProjectGroup[];
  members: Array<{ id: string; name: string }>;
  filters: TeamProjectFilterValues;
  now: string;
};

function matchesFilters(
  project: ProjectTimelineView,
  filters: TeamProjectFilterValues,
  now: Date,
) {
  if (filters.q) {
    const query = filters.q.toLocaleLowerCase("zh-CN");
    const matchesQuery = [project.code, project.name, project.customer].some(
      (value) => value.toLocaleLowerCase("zh-CN").includes(query),
    );
    if (!matchesQuery) return false;
  }
  if (filters.exception === "blocked") return projectIsBlocked(project);
  if (filters.exception === "overdue") return projectIsOverdue(project, now);
  return true;
}

function summarizeGroup(
  group: TeamProjectGroup,
  projects: ProjectTimelineView[],
  now: Date,
): TeamProjectGroup {
  return {
    ...group,
    projectCount: projects.length,
    blockedCount: projects.filter(projectIsBlocked).length,
    overdueCount: projects.filter((project) => projectIsOverdue(project, now))
      .length,
    exceptionProjectCount: projects.filter((project) =>
      projectHasException(project, now),
    ).length,
    projects,
  };
}

export function TeamProjectsWorkspace({
  actorId,
  actorRole,
  groups,
  members,
  filters,
  now: nowValue,
}: TeamProjectsWorkspaceProps) {
  const router = useRouter();
  const now = new Date(nowValue);
  const [groupOverride, setGroupOverride] = useState({
    source: groups,
    value: groups,
  });
  const visibleGroups =
    groupOverride.source === groups ? groupOverride.value : groups;
  const projectCount = visibleGroups.reduce(
    (total, group) => total + group.projectCount,
    0,
  );
  const exceptionCount = visibleGroups.reduce(
    (total, group) => total + group.exceptionProjectCount,
    0,
  );

  function commitProject(nextProject: ProjectTimelineView) {
    setGroupOverride((current) => {
      const currentGroups = current.source === groups ? current.value : groups;
      return {
        source: groups,
        value: currentGroups.map((group) => {
          if (!group.projects.some((project) => project.id === nextProject.id)) {
            return group;
          }
          const projects = group.projects
            .map((project) =>
              project.id === nextProject.id ? nextProject : project,
            )
            .filter((project) => matchesFilters(project, filters, now));
          return summarizeGroup(group, projects, now);
        }),
      };
    });
    router.refresh();
  }

  function completeProject(projectId: string) {
    setGroupOverride((current) => {
      const currentGroups = current.source === groups ? current.value : groups;
      return {
        source: groups,
        value: currentGroups.map((group) =>
          summarizeGroup(
            group,
            group.projects.filter((project) => project.id !== projectId),
            now,
          ),
        ),
      };
    });
  }

  return (
    <div className="flex min-h-full flex-col bg-surface-1">
      <div className="flex h-14 items-center border-b border-border bg-surface-2 px-4">
        <div>
          <h1 className="text-sm font-semibold text-foreground">团队在行项目</h1>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {visibleGroups.length} 名成员 · {projectCount} 个项目 ·{" "}
            {exceptionCount} 个异常
          </p>
        </div>
      </div>
      <TeamProjectFilters filters={filters} members={members} />
      {visibleGroups.length > 0 ? (
        <div className="min-h-0 flex-1 overflow-auto py-3">
          <TeamProjectGroups
            actorId={actorId}
            actorRole={actorRole}
            groups={visibleGroups}
            members={members}
            onProjectMutationCommitted={commitProject}
            onProjectCompleted={completeProject}
          />
        </div>
      ) : (
        <div className="flex min-h-80 flex-1 items-center justify-center border-t border-border bg-surface-2 text-sm text-muted-foreground">
          未找到符合条件的团队成员
        </div>
      )}
    </div>
  );
}
