import type { NodeStatus } from "@/features/timeline/domain/types";
import type { Actor } from "@/lib/authorization";
import { updateNode } from "./update-node";

type StoredNode = {
  id: string;
  projectId: string;
  sortOrder: number;
  status: NodeStatus;
  plannedCompletedAt: Date | null;
  actualCompletedAt: Date | null;
};

type StoredProject = {
  id: string;
  ownerId: string;
  teamId: string;
  version: number;
  nodes: StoredNode[];
};

type StoredAuditEvent = {
  actorId: string;
  projectId: string;
  projectNodeId: string;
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
  };

  const transaction = {
    project: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        if (!state.project || state.project.id !== where.id) return null;

        return {
          ...structuredClone(state.project),
          nodes: structuredClone(state.project.nodes).sort(
            (left, right) => left.sortOrder - right.sortOrder,
          ),
        };
      }),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string; version: number };
          data: { version: { increment: number } };
        }) => {
          if (
            state.forceCasMiss ||
            !state.project ||
            state.project.id !== where.id ||
            state.project.version !== where.version
          ) {
            return { count: 0 };
          }

          state.project.version += data.version.increment;
          return { count: 1 };
        },
      ),
    },
    projectNode: {
      update: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string };
          data: Partial<
            Pick<
              StoredNode,
              "status" | "plannedCompletedAt" | "actualCompletedAt"
            >
          >;
        }) => {
          const node = state.project?.nodes.find((item) => item.id === where.id);
          if (!node) throw new Error("Node not found");
          Object.assign(node, data);
          return structuredClone(node);
        },
      ),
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
          state.project = snapshot.project;
          state.auditEvents = snapshot.auditEvents;
          state.failAudit = snapshot.failAudit;
          state.forceCasMiss = snapshot.forceCasMiss;
          throw error;
        }
      },
    ),
  };

  return { state, transaction, fakeDb };
});

vi.mock("@/lib/db", () => ({ db: database.fakeDb }));

const projectId = "project-1";
const firstNodeId = "node-1";
const secondNodeId = "node-2";
const thirdNodeId = "node-3";
const member: Actor = { id: "member-1", role: "MEMBER", teamId: "team-1" };
const supervisor: Actor = {
  id: "supervisor-1",
  role: "SUPERVISOR",
  teamId: "team-1",
};

function node(
  id: string,
  sortOrder: number,
  status: NodeStatus,
): StoredNode {
  return {
    id,
    projectId,
    sortOrder,
    status,
    plannedCompletedAt: null,
    actualCompletedAt: null,
  };
}

function seedProject() {
  return {
    id: projectId,
    ownerId: member.id,
    teamId: member.teamId,
    version: 1,
    nodes: [
      node(firstNodeId, 100, "IN_PROGRESS"),
      node(secondNodeId, 200, "NOT_STARTED"),
      node(thirdNodeId, 300, "NOT_STARTED"),
    ],
  } satisfies StoredProject;
}

function statusOf(nodeId: string) {
  return database.state.project?.nodes.find((item) => item.id === nodeId)?.status;
}

function auditActions() {
  return database.state.auditEvents.map((event) => event.action);
}

describe("updateNode", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-22T02:30:00.000Z"));
    database.state.project = seedProject();
    database.state.auditEvents = [];
    database.state.failAudit = false;
    database.state.forceCasMiss = false;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("completes a node, advances the next node, increments version, and audits atomically", async () => {
    const result = await updateNode(member, {
      projectId,
      nodeId: firstNodeId,
      expectedVersion: 1,
      status: "COMPLETED",
    });

    expect(result.projectVersion).toBe(2);
    expect(result.shouldPromptProjectCompletion).toBe(false);
    expect(result.changedNodes.map((item) => item.id)).toEqual([
      firstNodeId,
      secondNodeId,
    ]);
    expect(statusOf(firstNodeId)).toBe("COMPLETED");
    expect(statusOf(secondNodeId)).toBe("IN_PROGRESS");
    expect(auditActions()).toEqual(
      expect.arrayContaining(["NODE_STATUS_CHANGED", "NODE_AUTO_ADVANCED"]),
    );
    expect(database.state.auditEvents[0]).toMatchObject({
      beforeValue: { status: "IN_PROGRESS", actualCompletedAt: null },
      afterValue: {
        status: "COMPLETED",
        actualCompletedAt: "2026-07-22T02:30:00.000Z",
      },
    });
  });

  it("denies a member from updating a peer project", async () => {
    const peer: Actor = { ...member, id: "member-2" };

    await expect(
      updateNode(peer, {
        projectId,
        nodeId: firstNodeId,
        expectedVersion: 1,
        status: "BLOCKED",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(database.transaction.projectNode.update).not.toHaveBeenCalled();
  });

  it("denies a non-owner supervisor from updating a subordinate's project", async () => {
    await expect(
      updateNode(supervisor, {
        projectId,
        nodeId: firstNodeId,
        expectedVersion: 1,
        status: "BLOCKED",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(database.transaction.projectNode.update).not.toHaveBeenCalled();
    expect(statusOf(firstNodeId)).toBe("IN_PROGRESS");
  });

  it("allows a supervisor to update a project they own", async () => {
    database.state.project!.ownerId = supervisor.id;

    const result = await updateNode(supervisor, {
      projectId,
      nodeId: firstNodeId,
      expectedVersion: 1,
      status: "BLOCKED",
    });

    expect(result.projectVersion).toBe(2);
    expect(statusOf(firstNodeId)).toBe("BLOCKED");
  });

  it("rejects a stale project version before writing", async () => {
    await expect(
      updateNode(member, {
        projectId,
        nodeId: firstNodeId,
        expectedVersion: 2,
        status: "BLOCKED",
      }),
    ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(database.transaction.projectNode.update).not.toHaveBeenCalled();
    expect(database.state.project?.version).toBe(1);
  });

  it("updates a planned date without changing status or actual completion", async () => {
    const plannedCompletedAt = new Date("2026-08-10T15:59:59.999Z");

    const result = await updateNode(member, {
      projectId,
      nodeId: secondNodeId,
      expectedVersion: 1,
      plannedCompletedAt,
    });

    expect(result.changedNodes).toEqual([
      {
        id: secondNodeId,
        status: "NOT_STARTED",
        plannedCompletedAt,
        actualCompletedAt: null,
      },
    ]);
    expect(statusOf(secondNodeId)).toBe("NOT_STARTED");
    expect(auditActions()).toEqual(["NODE_PLANNED_DATE_CHANGED"]);
  });

  it("allows actual completion edits only while completed", async () => {
    await expect(
      updateNode(member, {
        projectId,
        nodeId: firstNodeId,
        expectedVersion: 1,
        actualCompletedAt: new Date("2026-07-21T16:00:00.000Z"),
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(database.state.project?.version).toBe(1);

    const completed = database.state.project?.nodes[0];
    if (!completed) throw new Error("Missing seeded node");
    completed.status = "COMPLETED";
    completed.actualCompletedAt = new Date("2026-07-20T16:00:00.000Z");
    const correctedAt = new Date("2026-07-21T16:00:00.000Z");

    const result = await updateNode(member, {
      projectId,
      nodeId: firstNodeId,
      expectedVersion: 1,
      actualCompletedAt: correctedAt,
    });

    expect(result.changedNodes[0].actualCompletedAt).toEqual(correctedAt);
    expect(auditActions()).toEqual(["NODE_ACTUAL_DATE_CHANGED"]);
  });

  it("clears actualCompletedAt when a completed node is reopened", async () => {
    const completed = database.state.project?.nodes[0];
    if (!completed) throw new Error("Missing seeded node");
    completed.status = "COMPLETED";
    completed.actualCompletedAt = new Date("2026-07-20T16:00:00.000Z");

    const result = await updateNode(member, {
      projectId,
      nodeId: firstNodeId,
      expectedVersion: 1,
      status: "IN_PROGRESS",
    });

    expect(result.changedNodes[0]).toMatchObject({
      status: "IN_PROGRESS",
      actualCompletedAt: null,
    });
    expect(database.state.project?.nodes[0].actualCompletedAt).toBeNull();
  });

  it("does not auto-advance when a later node is already in progress", async () => {
    const second = database.state.project?.nodes[1];
    if (!second) throw new Error("Missing seeded node");
    second.status = "IN_PROGRESS";

    const result = await updateNode(member, {
      projectId,
      nodeId: firstNodeId,
      expectedVersion: 1,
      status: "COMPLETED",
    });

    expect(result.changedNodes.map((item) => item.id)).toEqual([firstNodeId]);
    expect(statusOf(thirdNodeId)).toBe("NOT_STARTED");
    expect(auditActions()).not.toContain("NODE_AUTO_ADVANCED");
  });

  it("prompts for project completion when the final remaining node completes", async () => {
    const project = database.state.project;
    if (!project) throw new Error("Missing seeded project");
    project.nodes[0].status = "COMPLETED";
    project.nodes[0].actualCompletedAt = new Date("2026-07-20T02:30:00.000Z");
    project.nodes[1].status = "COMPLETED";
    project.nodes[1].actualCompletedAt = new Date("2026-07-21T02:30:00.000Z");
    project.nodes[2].status = "IN_PROGRESS";

    const result = await updateNode(member, {
      projectId,
      nodeId: thirdNodeId,
      expectedVersion: 1,
      status: "COMPLETED",
    });

    expect(result.shouldPromptProjectCompletion).toBe(true);
  });

  it("rolls back node, project version, and audit writes when the transaction fails", async () => {
    database.state.failAudit = true;

    await expect(
      updateNode(member, {
        projectId,
        nodeId: firstNodeId,
        expectedVersion: 1,
        status: "COMPLETED",
      }),
    ).rejects.toMatchObject({ code: "SAVE_FAILED" });
    expect(statusOf(firstNodeId)).toBe("IN_PROGRESS");
    expect(statusOf(secondNodeId)).toBe("NOT_STARTED");
    expect(database.state.project?.version).toBe(1);
    expect(database.state.auditEvents).toEqual([]);
  });

  it("rolls back node writes when the project version CAS loses a race", async () => {
    database.state.forceCasMiss = true;

    await expect(
      updateNode(member, {
        projectId,
        nodeId: firstNodeId,
        expectedVersion: 1,
        status: "BLOCKED",
      }),
    ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(statusOf(firstNodeId)).toBe("IN_PROGRESS");
    expect(database.state.project?.version).toBe(1);
    expect(database.state.auditEvents).toEqual([]);
  });
});
