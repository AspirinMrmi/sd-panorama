import type { NodeStatus, TimelineNode, TransitionResult } from "./types";

type Input = { nodes: TimelineNode[]; nodeId: string; nextStatus: NodeStatus; now: Date };

export function transitionNode({ nodes, nodeId, nextStatus, now }: Input): TransitionResult {
  const ordered = [...nodes].sort((a, b) => a.order - b.order);
  const targetIndex = ordered.findIndex((node) => node.id === nodeId);
  if (targetIndex < 0) throw new Error("NODE_NOT_FOUND");

  const next = ordered.map((node) => ({ ...node }));
  next[targetIndex].status = nextStatus;
  next[targetIndex].actualCompletedAt = nextStatus === "COMPLETED" ? now : null;
  const changedNodeIds = [nodeId];

  const hasLaterInProgress = next.slice(targetIndex + 1).some((node) => node.status === "IN_PROGRESS");
  if (nextStatus === "COMPLETED" && !hasLaterInProgress) {
    const candidate = next.slice(targetIndex + 1).find((node) => node.status === "NOT_STARTED");
    if (candidate) {
      candidate.status = "IN_PROGRESS";
      changedNodeIds.push(candidate.id);
    }
  }

  return {
    nodes: next,
    changedNodeIds,
    shouldPromptProjectCompletion: next.every((node) => node.status === "COMPLETED"),
  };
}
