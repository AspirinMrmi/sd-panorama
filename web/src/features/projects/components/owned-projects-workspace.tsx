"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Check,
  Circle,
  CircleAlert,
  LoaderCircle,
  Search,
  X,
} from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NewProjectDialog } from "@/features/projects/components/new-project-dialog";
import type {
  OwnedActiveProjectOverview,
  ProjectMemberOption,
  ProjectTimelineView,
  TemplateOption,
} from "@/features/projects/server/project-queries";
import { ProjectTimeline } from "@/features/timeline/components/project-timeline";
import type { Actor } from "@/lib/authorization";

const legend = [
  { label: "已完成", Icon: Check, className: "bg-emerald-600" },
  { label: "进行中", Icon: LoaderCircle, className: "bg-blue-600" },
  { label: "阻塞", Icon: CircleAlert, className: "bg-red-600" },
  { label: "未开始", Icon: Circle, className: "bg-slate-300" },
];

/**
 * Filter owned active projects by search keyword, prioritizing project code matches
 * before name/customer matches while preserving relative ordering within each group.
 */
export function filterOwnedProjectsByQuery(
  projects: ProjectTimelineView[],
  rawQuery: string,
): ProjectTimelineView[] {
  const query = rawQuery.trim().toLocaleLowerCase("zh-CN");
  if (!query) return projects;

  const codeMatches: ProjectTimelineView[] = [];
  const otherMatches: ProjectTimelineView[] = [];
  for (const project of projects) {
    if (project.code.toLocaleLowerCase("zh-CN").includes(query)) {
      codeMatches.push(project);
    } else if (
      project.name.toLocaleLowerCase("zh-CN").includes(query) ||
      project.customer.toLocaleLowerCase("zh-CN").includes(query)
    ) {
      otherMatches.push(project);
    }
  }
  return [...codeMatches, ...otherMatches];
}

function PersonalProjectFilters({ exception }: { exception?: string }) {
  const options = [
    { label: "全部项目", href: "/projects", value: undefined },
    { label: "仅看阻塞", href: "/projects?exception=blocked", value: "blocked" },
    { label: "仅看逾期", href: "/projects?exception=overdue", value: "overdue" },
  ];

  return (
    <nav
      aria-label="我的项目异常筛选"
      className="inline-flex rounded border border-border bg-muted p-0.5"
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
                ? "rounded bg-surface-2 px-3 py-1 text-xs font-medium text-foreground shadow-sm"
                : "rounded px-3 py-1 text-xs text-muted-foreground hover:text-foreground"
            }
          >
            {option.label}
          </Link>
        );
      })}
    </nav>
  );
}

type OwnedProjectsWorkspaceProps = {
  actorId: string;
  actorRole: Actor["role"];
  overview: OwnedActiveProjectOverview;
  templates: TemplateOption[];
  members: ProjectMemberOption[];
  exception?: string;
};

/**
 * Client workspace for "我的在行项目", adding zero-latency search centered on project code.
 */
export function OwnedProjectsWorkspace({
  actorId,
  actorRole,
  overview,
  templates,
  members,
  exception,
}: OwnedProjectsWorkspaceProps) {
  const [query, setQuery] = useState("");
  const hasQuery = query.trim().length > 0;
  const visibleProjects = filterOwnedProjectsByQuery(overview.projects, query);

  return (
    <div className="flex min-h-full flex-col bg-surface-1">
      <div className="flex h-14 items-center border-b border-border bg-surface-2 px-4">
        <div>
          <h1 className="text-sm font-semibold text-foreground">我的在行项目</h1>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            共 {visibleProjects.length} 个项目
          </p>
        </div>
        <div className="ml-7 inline-flex h-7 items-center rounded border border-brand/30 bg-brand-muted px-2.5 text-xs font-medium text-brand">
          全流程时间轴
        </div>
        <div className="ml-auto">
          <NewProjectDialog templates={templates} />
        </div>
      </div>

      <div className="flex min-h-11 flex-wrap items-center gap-x-5 gap-y-2 border-b border-border bg-surface-2 px-4 py-1.5">
        <span className="text-xs font-medium text-foreground">
          在行项目 {overview.projectCount}
        </span>
        <span className="text-xs text-red-700">阻塞 {overview.blockedCount}</span>
        <span className="text-xs text-amber-700">逾期 {overview.overdueCount}</span>
        <div className="ml-auto flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="搜索项目"
              placeholder="搜索项目编号、名称或客户"
              className="h-8 w-56 rounded-md bg-surface-2 pr-7 pl-8 text-xs md:text-xs [&::-webkit-search-cancel-button]:hidden"
            />
            {query ? (
              <button
                type="button"
                aria-label="清空搜索"
                onClick={() => setQuery("")}
                className="absolute top-1/2 right-1.5 grid size-5 -translate-y-1/2 place-items-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <PersonalProjectFilters exception={exception} />
        </div>
      </div>

      <div className="flex h-9 items-center gap-5 border-b border-border bg-muted px-4">
        {legend.map(({ label, Icon, className }) => (
          <span
            key={label}
            className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground"
          >
            <span
              className={`grid size-4 place-items-center rounded-full text-white ${className}`}
            >
              <Icon className="size-2.5" aria-hidden="true" />
            </span>
            {label}
          </span>
        ))}
      </div>

      {visibleProjects.length > 0 ? (
        <div className="min-h-0 flex-1 overflow-hidden">
          <ProjectTimeline
            actorId={actorId}
            actorRole={actorRole}
            projects={visibleProjects}
            members={members}
          />
        </div>
      ) : (
        <EmptyState
          className="min-h-80 border-t border-border bg-surface-2"
          title={
            overview.projectCount === 0
              ? "还没有在行项目"
              : hasQuery
                ? "未找到匹配的项目"
                : "当前筛选下暂无项目"
          }
        >
          {overview.projectCount === 0 ? (
            <NewProjectDialog templates={templates} />
          ) : hasQuery ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setQuery("")}
            >
              清空搜索
            </Button>
          ) : null}
        </EmptyState>
      )}
    </div>
  );
}
