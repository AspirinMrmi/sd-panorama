import { TZDate } from "@date-fns/tz";
import { isBefore, startOfDay } from "date-fns";
import type { NodeStatus } from "./types";

export type ExceptionNode = {
  status: NodeStatus;
  plannedCompletedAt: string | Date | null;
  actualCompletedAt: string | Date | null;
};

type ExceptionProject = { nodes: ExceptionNode[] };

export type NodeException = "OVERDUE" | "COMPLETED_LATE";

const TEAM_TIMEZONE = "Asia/Shanghai";

function shanghaiDay(value: string | Date) {
  const timestamp =
    typeof value === "string" ? Date.parse(value) : value.getTime();
  return startOfDay(new TZDate(timestamp, TEAM_TIMEZONE));
}

export function getNodeException(
  node: ExceptionNode,
  now: Date,
): NodeException | null {
  if (!node.plannedCompletedAt) return null;

  const plannedDay = shanghaiDay(node.plannedCompletedAt);

  if (node.status !== "COMPLETED") {
    return isBefore(plannedDay, shanghaiDay(now)) ? "OVERDUE" : null;
  }

  if (
    node.actualCompletedAt &&
    isBefore(plannedDay, shanghaiDay(node.actualCompletedAt))
  ) {
    return "COMPLETED_LATE";
  }

  return null;
}

export function projectIsBlocked(project: ExceptionProject) {
  return project.nodes.some((node) => node.status === "BLOCKED");
}

export function projectIsOverdue(project: ExceptionProject, now: Date) {
  return project.nodes.some((node) => getNodeException(node, now) !== null);
}

export function projectHasException(project: ExceptionProject, now: Date) {
  return projectIsBlocked(project) || projectIsOverdue(project, now);
}
