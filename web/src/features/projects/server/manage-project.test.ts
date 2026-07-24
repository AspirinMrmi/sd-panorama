import type { NodeStatus, ProjectStatus } from "@/generated/prisma/client";
import type { Actor } from "@/lib/authorization";
import {
  addProjectNode,
  deleteProjectNode,
  reorderProjectNodes,
  updateProjectMetadata,
  updateProjectNode,
} from "./manage-project";

type StoredNode = {
  id: string;
  projectId: string;
  name: string;
  sortOrder: number;
  status: NodeStatus;
  responsibleUserId: string | null;
  responsibleParty: string | null;
  requiresSdFollowUp: boolean;
  contextOnly: boolean;
  plannedCompletedAt: Date | null;
  actualCompletedAt: Date | null;
};

type StoredProject = {
  id: string;
  code: string;
  name: string;
  customer: string;
  description: string | null;
  ownerId: string;
  teamId: string;
  status: ProjectStatus;
  version: number;
  nodes: StoredNode[];
};

type StoredAuditEvent = {
  actorId: string;
  projectId: string;
  projectNodeId?: string | null;
  action: string;
  beforeValue: unknown;
  afterValue: unknown;
};

const database = vi.hoisted(() => {
  const state = {
    project: null as StoredProject | null,
    auditEvents: [] as StoredAuditEvent[],
    failAudit: false,
    forceCasMiss: false,
    duplicateCode: false,
    nextNodeNumber: 10,
    projectCodeUniqueConflict: false,
    nodeUniqueTarget: null as string[] | null,
  };

  const projectResult = () =>
    state.project
      ? {
          ...structuredClone(state.project),
          nodes: structuredClone(state.project.nodes).sort(
            (left, right) => left.sortOrder - right.sortOrder,
          ),
        }
      : null;

  const transaction = {
    project: {
      findUnique: vi.fn(async ({ where }: { where: { id?: string } }) =>
        where.id === state.project?.id ? projectResult() : null,
      ),
      findFirst: vi.fn(async () =>
        state.duplicateCode ? { id: "duplicate-project" } : null,
      ),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string; version: number };
          data: Partial<StoredProject> & { version: { increment: number } };
        }) => {
          if (state.projectCodeUniqueConflict && "code" in data) {
            throw {
              code: "P2002",
              meta: { target: ["teamId", "code"] },
            };
          }
          if (
            state.forceCasMiss ||
            !state.project ||
            state.project.id !== where.id ||
            state.project.version !== where.version
          ) {
            return { count: 0 };
          }

          const { version, nodes: _nodes, ...metadata } = data;
          void _nodes;
          Object.assign(state.project, metadata);
          state.project.version += version.increment;
          return { count: 1 };
        },
      ),
    },
    user: {
      findFirst: vi.fn(
        async ({ where }: { where: { id: string; teamId: string } }) =>
          where.teamId === state.project?.teamId
            ? { id: where.id, name: "责任成员" }
            : null,
      ),
    },
    projectNode: {
      create: vi.fn(async ({ data }: { data: Omit<StoredNode, "id"> }) => {
        if (!state.project) throw new Error("Missing project");
        if (state.nodeUniqueTarget) {
          throw { code: "P2002", meta: { target: state.nodeUniqueTarget } };
        }
        if (
          state.project.nodes.some(
            (node) =>
              node.projectId === data.projectId &&
              node.sortOrder === data.sortOrder,
          )
        ) {
          throw {
            code: "P2002",
            meta: { target: ["projectId", "sortOrder"] },
          };
        }
        const created = { id: `node-${state.nextNodeNumber++}`, ...data };
        state.project.nodes.push(created);
        return structuredClone(created);
      }),
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<StoredNode>;
        }) => {
          const node = state.project?.nodes.find((item) => item.id === where.id);
          if (!node) throw new Error("Node not found");
          if (
            data.sortOrder !== undefined &&
            state.project?.nodes.some(
              (item) =>
                item.id !== where.id && item.sortOrder === data.sortOrder,
            )
          ) {
            throw {
              code: "P2002",
              meta: { target: ["projectId", "sortOrder"] },
            };
          }
          Object.assign(node, data);
          return structuredClone(node);
        },
      ),
      delete: vi.fn(async ({ where }: { where: { id: string } }) => {
        if (!state.project) throw new Error("Missing project");
        const index = state.project.nodes.findIndex((node) => node.id === where.id);
        if (index < 0) throw new Error("Node not found");
        return structuredClone(state.project.nodes.splice(index, 1)[0]);
      }),
    },
    auditEvent: {
      create: vi.fn(async ({ data }: { data: StoredAuditEvent }) => {
        if (state.failAudit) throw new Error("Audit insert failed");
        state.auditEvents.push(structuredClone(data));
        return structuredClone(data);
      }),
    },
  };

  const fakeDb = {
    $transaction: vi.fn(
      async <T>(callback: (client: typeof transaction) => Promise<T>) => {
        const snapshot = structuredClone(state);
        try {
          return await callback(transaction);
        } catch (error) {
          Object.assign(state, snapshot);
          throw error;
        }
      },
    ),
  };

  return { state, transaction, fakeDb };
});

vi.mock("@/lib/db", () => ({ db: database.fakeDb }));

const projectId = "project-1";
const member: Actor = { id: "member-1", role: "MEMBER", teamId: "team-1" };
const supervisor: Actor = {
  id: "supervisor-1",
  role: "SUPERVISOR",
  teamId: "team-1",
};

function storedNode(id: string, sortOrder: number): StoredNode {
  return {
    id,
    projectId,
    name: `节点 ${id}`,
    sortOrder,
    status: sortOrder === 100 ? "IN_PROGRESS" : "NOT_STARTED",
    responsibleUserId: null,
    responsibleParty: null,
    requiresSdFollowUp: false,
    contextOnly: false,
    plannedCompletedAt: null,
    actualCompletedAt: null,
  };
}

function seedProject(nodes = [storedNode("node-1", 100), storedNode("node-2", 200)]) {
  return {
    id: projectId,
    code: "SD-001",
    name: "抗体项目",
    customer: "启明生物",
    description: "原始说明",
    ownerId: member.id,
    teamId: member.teamId,
    status: "ACTIVE" as const,
    version: 1,
    nodes,
  } satisfies StoredProject;
}

describe("project management services", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    database.state.project = seedProject();
    database.state.auditEvents = [];
    database.state.failAudit = false;
    database.state.forceCasMiss = false;
    database.state.duplicateCode = false;
    database.state.nextNodeNumber = 10;
    database.state.projectCodeUniqueConflict = false;
    database.state.nodeUniqueTarget = null;
  });

  it("starts the first node added to a blank project", async () => {
    database.state.project = seedProject([]);

    const result = await addProjectNode(member, {
      projectId,
      expectedVersion: 1,
      name: "需求确认",
      responsibleUserId: null,
      responsibleParty: "客户",
      requiresSdFollowUp: true,
      contextOnly: false,
    });

    expect(result.node).toMatchObject({
      name: "需求确认",
      status: "IN_PROGRESS",
      sortOrder: 100,
      responsibleParty: "客户",
      requiresSdFollowUp: true,
    });
    expect(result.projectVersion).toBe(2);
    expect(database.transaction.project.updateMany).toHaveBeenCalledTimes(1);
    expect(database.state.auditEvents).toHaveLength(1);
    expect(database.state.auditEvents[0].action).toBe("PROJECT_NODE_ADDED");
  });

  it("denies a peer member and a non-owner supervisor from editing", async () => {
    await expect(
      addProjectNode({ ...member, id: "member-2" }, {
        projectId,
        expectedVersion: 1,
        name: "无权节点",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    await expect(
      addProjectNode(supervisor, {
        projectId,
        expectedVersion: 1,
        name: "主管越权新增",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(database.transaction.projectNode.create).not.toHaveBeenCalled();
  });

  it("allows a supervisor to edit a project they own", async () => {
    database.state.project = seedProject();
    database.state.project.ownerId = supervisor.id;

    const result = await addProjectNode(supervisor, {
      projectId,
      expectedVersion: 1,
      name: "主管自有项目新增",
    });
    expect(result.projectVersion).toBe(2);
  });

  it("updates validated metadata, increments the version, and audits the change", async () => {
    const result = await updateProjectMetadata(member, {
      projectId,
      expectedVersion: 1,
      code: " SD-002 ",
      name: " 新项目名称 ",
      customer: " 新客户 ",
      description: " 新说明 ",
    });

    expect(result).toEqual({
      projectVersion: 2,
      project: {
        code: "SD-002",
        name: "新项目名称",
        customer: "新客户",
        description: "新说明",
      },
    });
    expect(database.state.project).toMatchObject(result.project);
    expect(database.state.auditEvents[0]).toMatchObject({
      action: "PROJECT_METADATA_UPDATED",
      beforeValue: { code: "SD-001", name: "抗体项目" },
      afterValue: { code: "SD-002", name: "新项目名称" },
    });
  });

  it("maps a duplicate project code to the application error model", async () => {
    database.state.duplicateCode = true;

    await expect(
      updateProjectMetadata(member, {
        projectId,
        expectedVersion: 1,
        code: "SD-OTHER",
        name: "项目",
        customer: "客户",
        description: "",
      }),
    ).rejects.toMatchObject({ code: "PROJECT_CODE_EXISTS" });
    expect(database.state.project?.version).toBe(1);
  });

  it("maps only the project code P2002 target to PROJECT_CODE_EXISTS", async () => {
    database.state.projectCodeUniqueConflict = true;

    await expect(
      updateProjectMetadata(member, {
        projectId,
        expectedVersion: 1,
        code: "SD-RACE",
        name: "项目",
        customer: "客户",
        description: "",
      }),
    ).rejects.toMatchObject({ code: "PROJECT_CODE_EXISTS" });
    expect(database.state.project?.version).toBe(1);
  });

  it("maps a node sortOrder P2002 to VERSION_CONFLICT and rolls CAS back", async () => {
    database.state.nodeUniqueTarget = ["projectId", "sortOrder"];

    await expect(
      addProjectNode(member, {
        projectId,
        expectedVersion: 1,
        name: "并发新增节点",
      }),
    ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(database.state.project?.version).toBe(1);
    expect(database.state.project?.nodes).toHaveLength(2);
    expect(database.state.auditEvents).toEqual([]);
  });

  it("does not misreport an unrelated P2002 as a project code conflict", async () => {
    database.state.nodeUniqueTarget = ["id"];

    await expect(
      addProjectNode(member, {
        projectId,
        expectedVersion: 1,
        name: "ID 冲突节点",
      }),
    ).rejects.toMatchObject({ code: "SAVE_FAILED" });
  });

  it("wins the project CAS before creating a node when a concurrent write races", async () => {
    database.state.forceCasMiss = true;

    await expect(
      addProjectNode(member, {
        projectId,
        expectedVersion: 1,
        name: "竞态节点",
      }),
    ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(database.transaction.projectNode.create).not.toHaveBeenCalled();
    expect(database.state.project?.version).toBe(1);
  });

  it("updates responsibility and follow-up fields atomically", async () => {
    const result = await updateProjectNode(member, {
      projectId,
      nodeId: "node-1",
      expectedVersion: 1,
      name: "方案确认",
      responsibleUserId: "member-2",
      responsibleParty: "医学部",
      requiresSdFollowUp: true,
      contextOnly: true,
    });

    expect(result.node).toMatchObject({
      name: "方案确认",
      responsibleUserId: "member-2",
      responsibleParty: "医学部",
      requiresSdFollowUp: true,
      contextOnly: true,
    });
    expect(result.projectVersion).toBe(2);
    expect(database.state.auditEvents[0].action).toBe("PROJECT_NODE_UPDATED");
  });

  it("deletes an authorized node and records the versioned audit", async () => {
    const deletedNode = storedNode("node-2", 200);
    deletedNode.status = "COMPLETED";
    deletedNode.responsibleUserId = "member-2";
    deletedNode.responsibleParty = "客户医学部";
    deletedNode.requiresSdFollowUp = true;
    deletedNode.contextOnly = true;
    deletedNode.plannedCompletedAt = new Date("2026-07-25T16:00:00.000Z");
    deletedNode.actualCompletedAt = new Date("2026-07-24T03:30:00.000Z");
    database.state.project = seedProject([
      storedNode("node-1", 100),
      deletedNode,
    ]);

    const result = await deleteProjectNode(member, {
      projectId,
      nodeId: "node-2",
      expectedVersion: 1,
    });

    expect(result).toEqual({ projectVersion: 2, deletedNodeId: "node-2" });
    expect(database.state.project?.nodes.map((node) => node.id)).toEqual([
      "node-1",
    ]);
    expect(database.state.auditEvents[0]).toMatchObject({
      action: "PROJECT_NODE_DELETED",
      projectNodeId: null,
      beforeValue: {
        id: "node-2",
        name: "节点 node-2",
        sortOrder: 200,
        status: "COMPLETED",
        responsibleUserId: "member-2",
        responsibleParty: "客户医学部",
        requiresSdFollowUp: true,
        contextOnly: true,
        plannedCompletedAt: "2026-07-25T16:00:00.000Z",
        actualCompletedAt: "2026-07-24T03:30:00.000Z",
      },
      afterValue: {},
    });
  });

  it("rejects deleting the final node from a completed project", async () => {
    database.state.project = seedProject([storedNode("node-1", 100)]);
    database.state.project.status = "COMPLETED";

    await expect(
      deleteProjectNode(member, {
        projectId,
        nodeId: "node-1",
        expectedVersion: 1,
      }),
    ).rejects.toMatchObject({ code: "COMPLETED_PROJECT_LOCKED" });
    expect(database.state.project.nodes).toHaveLength(1);
  });

  it("stores reordered nodes in 100-point increments", async () => {
    database.state.project = seedProject([
      storedNode("node-1", 100),
      storedNode("node-2", 200),
      storedNode("node-3", 300),
    ]);

    const result = await reorderProjectNodes(member, {
      projectId,
      expectedVersion: 1,
      orderedIds: ["node-3", "node-1", "node-2"],
    });

    expect(result.projectVersion).toBe(2);
    expect(result.nodes).toEqual([
      { id: "node-3", sortOrder: 100 },
      { id: "node-1", sortOrder: 200 },
      { id: "node-2", sortOrder: 300 },
    ]);
    expect(
      database.state.project?.nodes
        .sort((left, right) => left.sortOrder - right.sortOrder)
        .map((node) => [node.id, node.sortOrder]),
    ).toEqual([
      ["node-3", 100],
      ["node-1", 200],
      ["node-2", 300],
    ]);
  });

  it("rejects stale versions before writes", async () => {
    await expect(
      reorderProjectNodes(member, {
        projectId,
        expectedVersion: 2,
        orderedIds: ["node-2", "node-1"],
      }),
    ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(database.transaction.projectNode.update).not.toHaveBeenCalled();
  });

  it("rolls back node and version writes when audit creation fails", async () => {
    database.state.failAudit = true;

    await expect(
      deleteProjectNode(member, {
        projectId,
        nodeId: "node-2",
        expectedVersion: 1,
      }),
    ).rejects.toMatchObject({ code: "SAVE_FAILED" });
    expect(database.state.project?.version).toBe(1);
    expect(database.state.project?.nodes).toHaveLength(2);
    expect(database.state.auditEvents).toEqual([]);
  });
});
