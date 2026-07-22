"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";
import type { ProjectAuditView } from "@/features/audit/server/audit-queries";
import type { ProjectTimelineView } from "@/features/projects/server/project-queries";
import type { TeamProjectGroup } from "@/features/team/server/team-project-queries";
import { ProjectTimeline } from "@/features/timeline/components/project-timeline";

type TeamProjectGroupsProps = {
  actorId: string;
  groups: TeamProjectGroup[];
  members: Array<{ id: string; name: string }>;
  auditByProjectId?: Record<string, ProjectAuditView[]>;
  onProjectMutationCommitted?: (project: ProjectTimelineView) => void;
  onProjectCompleted?: (projectId: string) => void;
};

export function TeamProjectGroups({
  actorId,
  groups,
  members,
  auditByProjectId = {},
  onProjectMutationCommitted,
  onProjectCompleted,
}: TeamProjectGroupsProps) {
  const [collapsedMemberIds, setCollapsedMemberIds] = useState<Set<string>>(
    () => new Set(),
  );

  function toggleMember(memberId: string) {
    setCollapsedMemberIds((current) => {
      const next = new Set(current);
      if (next.has(memberId)) next.delete(memberId);
      else next.add(memberId);
      return next;
    });
  }

  return (
    <div className="divide-y divide-slate-200 border-y border-slate-200 bg-white">
      {groups.map((group) => {
        const expanded = !collapsedMemberIds.has(group.member.id);
        const contentId = `team-projects-${group.member.id}`;

        return (
          <section key={group.member.id} aria-labelledby={`${contentId}-title`}>
            <div className="flex h-11 items-center bg-slate-50 px-4">
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={contentId}
                aria-label={`${expanded ? "折叠" : "展开"}${group.member.name}的项目`}
                onClick={() => toggleMember(group.member.id)}
                className="mr-2 grid size-7 place-items-center rounded text-slate-500 hover:bg-slate-200 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600"
              >
                {expanded ? (
                  <ChevronDown className="size-4" aria-hidden="true" />
                ) : (
                  <ChevronRight className="size-4" aria-hidden="true" />
                )}
              </button>
              <span
                id={`${contentId}-title`}
                className="text-xs font-semibold text-slate-800"
              >
                {group.member.name} · {group.projectCount} 个项目 ·{" "}
                {group.exceptionProjectCount} 个异常
              </span>
              <div className="ml-auto flex items-center gap-3 text-[11px] text-slate-500">
                <span>阻塞 {group.blockedCount}</span>
                <span>逾期 {group.overdueCount}</span>
              </div>
            </div>

            {expanded ? (
              <div id={contentId}>
                {group.projects.length > 0 ? (
                  <div className="overflow-hidden">
                    <ProjectTimeline
                      actorId={actorId}
                      projects={group.projects}
                      members={members}
                      auditByProjectId={auditByProjectId}
                      onProjectMutationCommitted={onProjectMutationCommitted}
                      onProjectCompleted={onProjectCompleted}
                    />
                  </div>
                ) : (
                  <div className="flex h-20 items-center justify-center bg-white text-xs text-slate-500">
                    当前筛选下暂无项目
                  </div>
                )}
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
