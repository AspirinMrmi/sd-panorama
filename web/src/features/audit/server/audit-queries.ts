import { ApplicationError } from "@/lib/application-error";
import { assertProjectAccess, type Actor } from "@/lib/authorization";

export type ProjectAuditView = {
  id: string;
  actorName: string;
  action: string;
  actionLabel: string;
  summary: string;
  createdAt: string;
};

const actionLabels: Record<string, string> = {
  PROJECT_METADATA_UPDATED: "编辑项目资料",
  PROJECT_NODE_ADDED: "新增项目节点",
  PROJECT_NODE_UPDATED: "编辑项目节点",
  PROJECT_NODE_DELETED: "删除项目节点",
  PROJECT_NODES_REORDERED: "调整节点顺序",
  NODE_STATUS_CHANGED: "更新节点状态",
  NODE_AUTO_ADVANCED: "自动推进节点",
  NODE_PLANNED_DATE_CHANGED: "更新计划时间",
  NODE_ACTUAL_DATE_CHANGED: "更新完成时间",
  PROJECT_COMPLETED: "完成项目",
  PROJECT_RESTORED: "恢复项目",
};

const fieldLabels: Record<string, string> = {
  code: "项目编号",
  name: "项目名称",
  customer: "客户",
  description: "项目说明",
  status: "状态",
  responsibleUserId: "内部责任人",
  responsibleParty: "外部责任方",
  requiresSdFollowUp: "需要 SD 跟进",
  contextOnly: "仅作为上下文",
  plannedCompletedAt: "计划完成时间",
  actualCompletedAt: "实际完成时间",
};

const statusLabels: Record<string, string> = {
  NOT_STARTED: "未开始",
  IN_PROGRESS: "进行中",
  BLOCKED: "阻塞",
  COMPLETED: "已完成",
};

function recordValue(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function displayValue(key: string, value: unknown) {
  if (key === "status" && typeof value === "string") {
    return statusLabels[value] ?? "已更新";
  }
  if (typeof value === "boolean") return value ? "是" : "否";
  if (typeof value === "string" || typeof value === "number") {
    return String(value) || "未填写";
  }
  if (value === null || value === undefined) return "未填写";
  return "已更新";
}

function changedFieldSummary(beforeValue: unknown, afterValue: unknown) {
  const before = recordValue(beforeValue);
  const after = recordValue(afterValue);
  const changed = Object.keys(fieldLabels).filter(
    (key) =>
      key in before ||
      (key in after && displayValue(key, before[key]) !== displayValue(key, after[key])),
  );

  return changed
    .filter(
      (key) => displayValue(key, before[key]) !== displayValue(key, after[key]),
    )
    .slice(0, 3)
    .map(
      (key) =>
        `${fieldLabels[key]}：${displayValue(key, before[key])} → ${displayValue(key, after[key])}`,
    )
    .join("；");
}

function eventSummary(event: {
  action: string;
  beforeValue: unknown;
  afterValue: unknown;
  projectNode: { name: string } | null;
}) {
  const before = recordValue(event.beforeValue);
  const after = recordValue(event.afterValue);
  const nodeName =
    (typeof after.name === "string" ? after.name : null) ??
    (typeof before.name === "string" ? before.name : null) ??
    event.projectNode?.name;

  if (event.action === "PROJECT_NODE_ADDED") {
    return `新增节点：${nodeName ?? "未命名节点"}`;
  }
  if (event.action === "PROJECT_NODE_DELETED") {
    return `删除节点：${nodeName ?? "未命名节点"}`;
  }
  if (event.action === "PROJECT_NODES_REORDERED") return "更新节点排列顺序";

  const fields = changedFieldSummary(event.beforeValue, event.afterValue);
  if (fields && nodeName && event.action !== "PROJECT_METADATA_UPDATED") {
    return `${nodeName} · ${fields}`;
  }
  return fields || "已记录本次操作";
}

export async function listProjectAudit(
  actor: Actor,
  projectId: string,
): Promise<ProjectAuditView[]> {
  const { db } = await import("@/lib/db");
  const project = await db.project.findUnique({
    where: { id: projectId },
    select: { ownerId: true, teamId: true },
  });
  if (!project) throw new ApplicationError("NOT_FOUND");
  assertProjectAccess(actor, project);

  const events = await db.auditEvent.findMany({
    where: { projectId },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      action: true,
      beforeValue: true,
      afterValue: true,
      createdAt: true,
      actor: { select: { id: true, name: true } },
      projectNode: { select: { name: true } },
    },
  });

  return events.map((event) => ({
    id: event.id,
    actorName: event.actor.name,
    action: event.action,
    actionLabel: actionLabels[event.action] ?? "项目操作",
    summary: eventSummary(event),
    createdAt: event.createdAt.toISOString(),
  }));
}
