"use client";

import Link from "next/link";
import { useState } from "react";
import { ListFilter, Search } from "lucide-react";
import type { TeamProjectFilters as TeamProjectFilterValues } from "@/features/team/server/team-project-queries";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type TeamProjectFiltersProps = {
  filters: TeamProjectFilterValues;
  members: Array<{ id: string; name: string }>;
};

function exceptionHref(
  filters: TeamProjectFilterValues,
  exception?: "blocked" | "overdue",
) {
  const params = new URLSearchParams();
  if (filters.member) params.set("member", filters.member);
  if (filters.q) params.set("q", filters.q);
  if (exception) params.set("exception", exception);
  const query = params.toString();
  return query ? `/team-projects?${query}` : "/team-projects";
}

export function TeamProjectFilters({
  filters,
  members,
}: TeamProjectFiltersProps) {
  const [member, setMember] = useState(filters.member ?? "");

  const segments = [
    { label: "全部项目", value: undefined },
    { label: "仅看阻塞", value: "blocked" as const },
    { label: "仅看逾期", value: "overdue" as const },
  ];

  return (
    <div className="flex h-12 items-center gap-3 border-b border-border bg-surface-2 px-4">
      <form
        action="/team-projects"
        method="get"
        className="flex items-center gap-2"
      >
        <label className="sr-only" htmlFor="team-project-member">
          团队成员
        </label>
        <Select
          value={member}
          onValueChange={(value) => setMember(value === "__all__" ? "" : value)}
        >
          <SelectTrigger
            type="button"
            id="team-project-member"
            className="h-8 min-w-32 rounded border border-input bg-surface-2 px-2 text-xs text-foreground outline-none focus-visible:border-brand focus-visible:ring-0"
          >
            <SelectValue placeholder="全部成员" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">全部成员</SelectItem>
            {members.map((member) => (
              <SelectItem key={member.id} value={member.id}>
                {member.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <input type="hidden" name="member" value={member === "__all__" ? "" : member} />
        {filters.exception ? (
          <input type="hidden" name="exception" value={filters.exception} />
        ) : null}
        <label className="relative" htmlFor="team-project-query">
          <span className="sr-only">搜索项目</span>
          <Search
            className="pointer-events-none absolute top-2 left-2 size-4 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            id="team-project-query"
            type="search"
            name="q"
            defaultValue={filters.q ?? ""}
            placeholder="项目编号、名称或客户"
            className="h-8 w-56 rounded border border-border bg-surface-2 pr-2 pl-8 text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-brand focus:ring-2 focus:ring-brand-muted"
          />
        </label>
        <button
          type="submit"
          className="inline-flex h-8 items-center gap-1.5 rounded bg-slate-800 px-3 text-xs font-medium text-white hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slate-800"
        >
          <ListFilter className="size-3.5" aria-hidden="true" />
          应用筛选
        </button>
      </form>

      <nav
        className="ml-auto inline-flex rounded border border-border bg-muted p-0.5"
        aria-label="异常筛选"
      >
        {segments.map((segment) => {
          const active = filters.exception === segment.value;
          return (
            <Link
              key={segment.label}
              href={exceptionHref(filters, segment.value)}
              aria-current={active ? "page" : undefined}
              className={
                active
                  ? "rounded px-3 py-1 text-xs font-medium bg-surface-2 text-foreground shadow-sm"
                  : "rounded px-3 py-1 text-xs text-muted-foreground hover:text-foreground"
              }
            >
              {segment.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
