import { ChevronDown } from "lucide-react";
import type { ProjectTimelineNodeView } from "@/features/projects/server/project-queries";
import type { NodeStatus } from "@/features/timeline/domain/types";
import { cn } from "@/lib/cn";
import { StatusIcon } from "./status-icon";

const statusLabel: Record<NodeStatus, string> = {
  COMPLETED: "已完成",
  IN_PROGRESS: "进行中",
  BLOCKED: "阻塞",
  NOT_STARTED: "未开始",
};

const statusClass: Record<NodeStatus, string> = {
  COMPLETED: "bg-emerald-50 text-emerald-700",
  IN_PROGRESS: "bg-blue-50 text-blue-700",
  BLOCKED: "bg-red-50 text-red-700",
  NOT_STARTED: "bg-slate-100 text-slate-600",
};

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function formatDate(value: string) {
  const parts = Object.fromEntries(
    dateFormatter.formatToParts(new Date(value)).map((part) => [part.type, part.value]),
  );

  return `${parts.year}-${parts.month}-${parts.day}`;
}

function nodeDate(node: ProjectTimelineNodeView) {
  if (node.status === "COMPLETED" && node.actualCompletedAt) {
    return `实际 ${formatDate(node.actualCompletedAt)}`;
  }

  if (node.plannedCompletedAt) {
    return `计划 ${formatDate(node.plannedCompletedAt)}`;
  }

  return "未排期";
}

type TimelineNodeProps = {
  actorId: string;
  node: ProjectTimelineNodeView;
};

export function TimelineNode({ actorId, node }: TimelineNodeProps) {
  const isExternalFollowUp =
    node.requiresSdFollowUp && node.responsibleUserId !== actorId;
  const responsibleName = node.responsibleUserName ?? node.responsibleParty;
  const responsibilityLabel = isExternalFollowUp
    ? `${responsibleName ?? "外部责任方"}负责 · SD 跟进`
    : null;
  const dateText = nodeDate(node);

  return (
    <div
      data-testid={`timeline-node-${node.id}`}
      className={cn(
        "relative flex h-36 w-40 shrink-0 flex-col items-center px-2 pt-3",
        node.contextOnly && "opacity-55",
        isExternalFollowUp && "ring-1 ring-inset ring-blue-300",
      )}
    >
      <span
        className="h-4 max-w-32 truncate text-center text-xs font-semibold text-slate-700"
        title={node.name}
      >
        {node.name}
      </span>
      <span
        className={cn(
          "mt-1.5 inline-flex h-6 min-w-20 items-center justify-center gap-1 rounded px-2 text-[11px] font-medium",
          statusClass[node.status],
        )}
        aria-label={`节点状态：${statusLabel[node.status]}`}
      >
        {statusLabel[node.status]}
        <ChevronDown className="size-3" aria-hidden="true" />
      </span>
      <span className="mt-1.5">
        <StatusIcon status={node.status} />
      </span>
      <span
        className={cn(
          "mt-1.5 h-5 rounded px-1.5 text-[11px] leading-5 tabular-nums text-slate-500",
          dateText === "未排期" && "text-slate-400",
        )}
      >
        {dateText}
      </span>
      <span
        className={cn(
          "mt-0.5 h-4 max-w-36 truncate text-center text-[10px] leading-4",
          isExternalFollowUp ? "font-medium text-blue-700" : "text-transparent",
        )}
        aria-hidden={!isExternalFollowUp}
      >
        {responsibilityLabel ?? "占位"}
      </span>
    </div>
  );
}
