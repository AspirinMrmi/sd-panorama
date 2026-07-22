import { transitionNode } from "./transition-node";
import type { TimelineNode } from "./types";

const now = new Date("2026-07-22T02:00:00.000Z");
const nodes: TimelineNode[] = [
  { id: "n1", order: 100, status: "IN_PROGRESS", actualCompletedAt: null },
  { id: "n2", order: 200, status: "NOT_STARTED", actualCompletedAt: null },
  { id: "n3", order: 300, status: "NOT_STARTED", actualCompletedAt: null },
];

describe("transitionNode", () => {
  it("completes a node and advances the next node atomically", () => {
    const result = transitionNode({ nodes, nodeId: "n1", nextStatus: "COMPLETED", now });
    expect(result.nodes.map(({ status }) => status)).toEqual(["COMPLETED", "IN_PROGRESS", "NOT_STARTED"]);
    expect(result.nodes[0].actualCompletedAt).toEqual(now);
    expect(result.shouldPromptProjectCompletion).toBe(false);
  });

  it("does not advance when a later node is already in progress", () => {
    const input = nodes.map((node) => node.id === "n3" ? { ...node, status: "IN_PROGRESS" as const } : node);
    const result = transitionNode({ nodes: input, nodeId: "n1", nextStatus: "COMPLETED", now });
    expect(result.nodes[1].status).toBe("NOT_STARTED");
  });

  it("clears actual completion time when completion is reverted", () => {
    const input = [{ ...nodes[0], status: "COMPLETED" as const, actualCompletedAt: now }];
    const result = transitionNode({ nodes: input, nodeId: "n1", nextStatus: "IN_PROGRESS", now });
    expect(result.nodes[0].actualCompletedAt).toBeNull();
  });

  it("prompts for project completion when every node is complete", () => {
    const input = nodes.slice(0, 1);
    const result = transitionNode({ nodes: input, nodeId: "n1", nextStatus: "COMPLETED", now });
    expect(result.shouldPromptProjectCompletion).toBe(true);
  });
});
