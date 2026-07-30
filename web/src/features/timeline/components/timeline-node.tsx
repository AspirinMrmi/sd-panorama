"use client";

import { useState } from "react";
import type { ProjectTimelineNodeView } from "@/features/projects/server/project-queries";
import type { NodeStatus } from "@/features/timeline/domain/types";
import type { UpdateNodeResult } from "@/features/timeline/server/update-node";
import { cn } from "@/lib/cn";
import { NodeDatePicker } from "./node-date-picker";
import { NodeStatusSelect } from "./node-status-select";
import { StatusIcon } from "./status-icon";

type TimelineNodeProps = {
  actorId: string;
  projectId: string;
  projectVersion: number;
  node: ProjectTimelineNodeView;
  canEdit?: boolean;
  onCommitted: (result: UpdateNodeResult) => void;
};

function optionalDate(value: string | null) {
  return value ? new Date(value) : null;
}

export function TimelineNode({
  actorId,
  projectId,
  projectVersion,
  node,
  canEdit = true,
  onCommitted,
}: TimelineNodeProps) {
  const [statusOverride, setStatusOverride] = useState<{
    sourceStatus: NodeStatus;
    status: NodeStatus;
  } | null>(null);
  const status =
    statusOverride?.sourceStatus === node.status
      ? statusOverride.status
      : node.status;
  const isExternalFollowUp =
    node.requiresSdFollowUp && node.responsibleUserId !== actorId;
  const responsibleName = node.responsibleUserName ?? node.responsibleParty;
  const responsibilityLabel = isExternalFollowUp
    ? `${responsibleName ?? "外部责任方"}负责 · SD 跟进`
    : null;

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
        className="h-4 max-w-32 truncate text-center text-xs font-semibold text-foreground"
        title={node.name}
      >
        {node.name}
      </span>
      <span className="mt-1">
        <NodeStatusSelect
          projectId={projectId}
          projectVersion={projectVersion}
          nodeId={node.id}
          value={status}
          showIcon={false}
          readOnly={!canEdit}
          onLocalValueChange={(nextStatus) =>
            setStatusOverride({
              sourceStatus: node.status,
              status: nextStatus,
            })
          }
          onCommitted={onCommitted}
        />
      </span>
      <span
        className="mt-1"
        data-testid="timeline-node-status-icon"
        data-status={status}
      >
        <StatusIcon status={status} />
      </span>
      <span className="mt-0.5">
        <NodeDatePicker
          projectId={projectId}
          projectVersion={projectVersion}
          nodeId={node.id}
          status={status}
          plannedCompletedAt={optionalDate(node.plannedCompletedAt)}
          actualCompletedAt={optionalDate(node.actualCompletedAt)}
          readOnly={!canEdit}
          onCommitted={onCommitted}
        />
      </span>
      <span
        className={cn(
          "h-4 max-w-36 truncate text-center text-[10px] leading-4",
          isExternalFollowUp ? "font-medium text-blue-700" : "text-transparent",
        )}
        aria-hidden={!isExternalFollowUp}
      >
        {responsibilityLabel ?? "占位"}
      </span>
    </div>
  );
}
