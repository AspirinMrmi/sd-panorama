export type NodeStatus = "NOT_STARTED" | "IN_PROGRESS" | "BLOCKED" | "COMPLETED";

export type TimelineNode = {
  id: string;
  order: number;
  status: NodeStatus;
  actualCompletedAt: Date | null;
};

export type TransitionResult = {
  nodes: TimelineNode[];
  changedNodeIds: string[];
  shouldPromptProjectCompletion: boolean;
};
