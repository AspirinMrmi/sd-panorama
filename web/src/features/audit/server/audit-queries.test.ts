import type { Actor } from "@/lib/authorization";
import { listProjectAudit } from "./audit-queries";

const database = vi.hoisted(() => ({
  project: {
    findUnique: vi.fn(),
  },
  auditEvent: {
    findMany: vi.fn(),
  },
}));

vi.mock("@/lib/db", () => ({ db: database }));

const member: Actor = { id: "member-1", role: "MEMBER", teamId: "team-1" };

describe("listProjectAudit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    database.project.findUnique.mockResolvedValue({
      ownerId: "member-1",
      teamId: "team-1",
    });
    database.auditEvent.findMany.mockResolvedValue([
      {
        id: "audit-1",
        action: "PROJECT_METADATA_UPDATED",
        beforeValue: {
          name: "旧名称",
          password: "never-render-this",
          rawPayload: { token: "secret-token" },
        },
        afterValue: {
          name: "新名称",
          password: "still-secret",
          rawPayload: { token: "new-secret-token" },
        },
        createdAt: new Date("2026-07-22T02:30:00.000Z"),
        actor: { id: "member-1", name: "林悦" },
        projectNode: null,
      },
    ]);
  });

  it("authorizes first and returns at most 100 newest safe summaries", async () => {
    const result = await listProjectAudit(member, "project-1");

    expect(database.project.findUnique).toHaveBeenCalledWith({
      where: { id: "project-1" },
      select: { ownerId: true, teamId: true },
    });
    expect(database.auditEvent.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { projectId: "project-1" },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    );
    expect(result).toEqual([
      {
        id: "audit-1",
        actorName: "林悦",
        action: "PROJECT_METADATA_UPDATED",
        actionLabel: "编辑项目资料",
        summary: "项目名称：旧名称 → 新名称",
        createdAt: "2026-07-22T02:30:00.000Z",
      },
    ]);
    expect(JSON.stringify(result)).not.toMatch(/password|rawPayload|secret/i);
  });

  it("rejects a member reading a peer project's history", async () => {
    database.project.findUnique.mockResolvedValue({
      ownerId: "member-2",
      teamId: "team-1",
    });

    await expect(listProjectAudit(member, "project-1")).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(database.auditEvent.findMany).not.toHaveBeenCalled();
  });

  it("keeps the historical node name from the audit snapshot after a rename", async () => {
    database.auditEvent.findMany.mockResolvedValue([
      {
        id: "audit-node-added",
        action: "PROJECT_NODE_ADDED",
        beforeValue: {},
        afterValue: { id: "node-1", name: "创建时名称", sortOrder: 100 },
        createdAt: new Date("2026-07-22T02:30:00.000Z"),
        actor: { id: "member-1", name: "林悦" },
        projectNode: { name: "后续改名" },
      },
    ]);

    const result = await listProjectAudit(member, "project-1");

    expect(result[0].summary).toBe("新增节点：创建时名称");
  });

  it("labels project completion and restoration audit events in Chinese", async () => {
    database.auditEvent.findMany.mockResolvedValue([
      {
        id: "audit-completed",
        action: "PROJECT_COMPLETED",
        beforeValue: { status: "ACTIVE" },
        afterValue: { status: "COMPLETED" },
        createdAt: new Date("2026-07-22T02:30:00.000Z"),
        actor: { id: "member-1", name: "林悦" },
        projectNode: null,
      },
      {
        id: "audit-restored",
        action: "PROJECT_RESTORED",
        beforeValue: { status: "COMPLETED" },
        afterValue: { status: "ACTIVE" },
        createdAt: new Date("2026-07-22T03:30:00.000Z"),
        actor: { id: "supervisor-1", name: "陈序" },
        projectNode: null,
      },
    ]);

    const result = await listProjectAudit(member, "project-1");

    expect(result.map((event) => event.actionLabel)).toEqual([
      "完成项目",
      "恢复项目",
    ]);
  });
});
