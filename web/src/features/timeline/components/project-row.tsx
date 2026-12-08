import Link from "next/link";
import { CalendarRange, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ProjectTimelineView } from "@/features/projects/server/project-queries";
import { ProjectDrawer } from "@/features/projects/components/project-drawer";
import type { UpdateNodeResult } from "@/features/timeline/server/update-node";
import { TimelineNode } from "./timeline-node";

function formatUpdatedAt(value: string) {
  const date = new Date(value);
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function ProjectCell({
  project,
  members,
  canEdit = true,
  canDelete = false,
  onProjectChanged,
  onRequestCompletion,
}: {
  project: ProjectTimelineView;
  members: Array<{ id: string; name: string }>;
  canEdit?: boolean;
  canDelete?: boolean;
  onProjectChanged: (project: ProjectTimelineView) => void;
  onRequestCompletion: (project: ProjectTimelineView) => void;
}) {
  const blockedCount = project.nodes.filter((node) => node.status === "BLOCKED").length;
  const canComplete =
    canEdit &&
    project.nodes.length > 0 &&
    project.nodes.every((node) => node.status === "COMPLETED");

  return (
    <div
      data-testid={`project-cell-${project.id}`}
      className="h-40 border-b border-border px-4 py-3"
    >
      <ProjectDrawer
        project={project}
        members={members}
        canEdit={canEdit}
        canDelete={canDelete}
        onProjectChanged={onProjectChanged}
      />
      <div className="mt-1">
        <Link
          href={`/projects/${project.id}/timeline`}
          title={`打开 ${project.code} Timeline 日历`}
          className="inline-flex items-center gap-1 rounded-xs text-[11px] font-medium leading-4 text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        >
          <CalendarRange className="size-3" aria-hidden="true" />
          Timeline
        </Link>
      </div>
      <p className="mt-1 truncate text-[11px] leading-4 text-muted-foreground">
        客户：{project.customer}
      </p>
      <p className="truncate text-[11px] leading-4 text-muted-foreground">
        负责人：{project.owner.name}
      </p>
      <p className="truncate text-[11px] leading-4 text-muted-foreground">
        更新于 {formatUpdatedAt(project.updatedAt)}
      </p>
      {blockedCount > 0 && (
        <span className="mt-1 inline-flex h-5 items-center rounded bg-red-50 px-1.5 text-[10px] font-medium text-red-700">
          {blockedCount} 个阻塞节点
        </span>
      )}
      {canComplete ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-1 h-6 rounded-md px-2 text-[11px] text-emerald-700"
          onClick={() => onRequestCompletion(project)}
        >
          <CheckCircle2 aria-hidden="true" />
          完成项目
        </Button>
      ) : null}
    </div>
  );
}

type ProjectRowProps = {
  actorId: string;
  project: ProjectTimelineView;
  canEdit?: boolean;
  onCommitted: (result: UpdateNodeResult) => void;
};

export function ProjectRow({
  actorId,
  project,
  canEdit = true,
  onCommitted,
}: ProjectRowProps) {
  const completedPrefixLength = project.nodes.findIndex(
    (node) => node.status !== "COMPLETED",
  );
  const completedNodeCount =
    completedPrefixLength === -1 ? project.nodes.length : completedPrefixLength;
  const progressWidth = Math.max(completedNodeCount - 1, 0) * 160;

  return (
    <div className="relative flex h-40 min-w-max items-center border-b border-border bg-surface-2">
      {project.nodes.length > 1 && (
        <>
          <span
            className="absolute left-20 top-[84px] h-0.5 bg-border"
            style={{ width: Math.max(project.nodes.length - 1, 0) * 160 }}
          />
          <span
            className="absolute left-20 top-[84px] h-0.5 bg-emerald-500"
            style={{ width: progressWidth }}
          />
        </>
      )}
      {project.nodes.map((node) => (
        <TimelineNode
          key={node.id}
          actorId={actorId}
          projectId={project.id}
          projectVersion={project.version}
          node={node}
          canEdit={canEdit}
          onCommitted={onCommitted}
        />
      ))}
    </div>
  );
}
