import { TZDate } from "@date-fns/tz";
import { isBefore, startOfDay } from "date-fns";
import type { NodeStatus } from "./types";

type ExceptionNode = {
  status: NodeStatus;
  plannedCompletedAt: string | Date | null;
  actualCompletedAt: string | Date | null;
};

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
