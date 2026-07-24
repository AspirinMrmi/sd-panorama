import type { NodeStatus } from "@/features/timeline/domain/types";
import type { Actor } from "@/lib/authorization";
import { completeProject, restoreProject } from "./complete-project";

type StoredProject = {
  id: string;
  ownerId: string;
  teamId: string;
  status: "ACTIVE" | "COMPLETED";
  version: number;
  completedAt: Date | null;
  nodes: Array<{ id: string; status: NodeStatus }>;
};

type StoredAuditEvent = {
  actorId: string;
  projectId: string;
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
        return structuredClone(state.project);
      }),
      updateMany: vi.fn(
        async ({
          where,
          data,
        }: {
          where: { id: string; version: number; status: StoredProject["status"] };
          data: {
            status: StoredProject["status"];
            completedAt: Date | null;
            version: { increment: number };
          };
        }) => {
          if (
            state.forceCasMiss ||
            !state.project ||
            state.project.id !== where.id ||
            state.project.version !== where.version ||
            state.project.status !== where.status
          ) {
            return { count: 0 };
          }

          state.project.status = data.status;
          state.project.completedAt = data.completedAt;
          state.project.version += data.version.increment;
          return { count: 1 };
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
const member: Actor = { id: "member-1", role: "MEMBER", teamId: "team-1" };
const supervisor: Actor = {
  id: "supervisor-1",
  role: "SUPERVISOR",
  teamId: "team-1",
};

function seedProject(): StoredProject {
  return {
    id: projectId,
    ownerId: member.id,
    teamId: member.teamId,
    status: "ACTIVE",
    version: 4,
    completedAt: null,
    nodes: [
      { id: "node-1", status: "COMPLETED" },
      { id: "node-2", status: "IN_PROGRESS" },
    ],
  };
}

describe("project completion transactions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-22T06:30:00.000Z"));
    database.state.project = seedProject();
    database.state.auditEvents = [];
    database.state.failAudit = false;
    database.state.forceCasMiss = false;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("refuses to complete a project with unfinished nodes", async () => {
    await expect(
      completeProject(member, { projectId, expectedVersion: 4 }),
    ).rejects.toMatchObject({ code: "PROJECT_HAS_OPEN_NODES" });

    expect(database.transaction.project.updateMany).not.toHaveBeenCalled();
    expect(database.state.project).toMatchObject({
      status: "ACTIVE",
      version: 4,
      completedAt: null,
    });
  });

  it("archives a fully completed owned project and audits it atomically", async () => {
    database.state.project!.nodes[1].status = "COMPLETED";

    const result = await completeProject(member, {
      projectId,
      expectedVersion: 4,
    });

    expect(result).toEqual({
      projectId,
      projectVersion: 5,
      status: "COMPLETED",
      completedAt: new Date("2026-07-22T06:30:00.000Z"),
    });
    expect(database.state.project).toMatchObject({
      status: "COMPLETED",
      version: 5,
      completedAt: new Date("2026-07-22T06:30:00.000Z"),
    });
    expect(database.state.auditEvents).toEqual([
      expect.objectContaining({
        actorId: member.id,
        projectId,
        action: "PROJECT_COMPLETED",
        beforeValue: { status: "ACTIVE", completedAt: null, version: 4 },
        afterValue: {
          status: "COMPLETED",
          completedAt: "2026-07-22T06:30:00.000Z",
          version: 5,
        },
      }),
    ]);
  });

  it("denies a non-owner supervisor from completing a subordinate's project", async () => {
    database.state.project!.nodes[1].status = "COMPLETED";

    await expect(
      completeProject(supervisor, { projectId, expectedVersion: 4 }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(database.transaction.project.updateMany).not.toHaveBeenCalled();
    expect(database.state.project).toMatchObject({
      status: "ACTIVE",
      version: 4,
    });
  });

  it("allows a supervisor to complete a project they own", async () => {
    database.state.project!.nodes[1].status = "COMPLETED";
    database.state.project!.ownerId = supervisor.id;

    await expect(
      completeProject(supervisor, { projectId, expectedVersion: 4 }),
    ).resolves.toMatchObject({ status: "COMPLETED", projectVersion: 5 });
  });

  it("denies a member from completing a peer project", async () => {
    database.state.project!.nodes[1].status = "COMPLETED";
    const peer = { ...member, id: "member-2" };

    await expect(
      completeProject(peer, { projectId, expectedVersion: 4 }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(database.transaction.project.updateMany).not.toHaveBeenCalled();
  });

  it("rejects a stale completion version before writing", async () => {
    database.state.project!.nodes[1].status = "COMPLETED";

    await expect(
      completeProject(member, { projectId, expectedVersion: 3 }),
    ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(database.transaction.project.updateMany).not.toHaveBeenCalled();
  });

  it("allows only a same-team supervisor to restore a completed project", async () => {
    Object.assign(database.state.project!, {
      status: "COMPLETED",
      version: 6,
      completedAt: new Date("2026-07-22T06:30:00.000Z"),
    });

    await expect(
      restoreProject(member, { projectId, expectedVersion: 6 }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      restoreProject({ ...supervisor, teamId: "team-2" }, {
        projectId,
        expectedVersion: 6,
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const result = await restoreProject(supervisor, {
      projectId,
      expectedVersion: 6,
    });

    expect(result).toEqual({
      projectId,
      projectVersion: 7,
      status: "ACTIVE",
      completedAt: null,
    });
    expect(database.state.auditEvents).toEqual([
      expect.objectContaining({ action: "PROJECT_RESTORED" }),
    ]);
  });

  it("rolls back completion when audit creation fails", async () => {
    database.state.project!.nodes[1].status = "COMPLETED";
    database.state.failAudit = true;

    await expect(
      completeProject(member, { projectId, expectedVersion: 4 }),
    ).rejects.toMatchObject({ code: "SAVE_FAILED" });
    expect(database.state.project).toMatchObject({
      status: "ACTIVE",
      version: 4,
      completedAt: null,
    });
    expect(database.state.auditEvents).toEqual([]);
  });

  it("rolls back a lost completion CAS race as a version conflict", async () => {
    database.state.project!.nodes[1].status = "COMPLETED";
    database.state.forceCasMiss = true;

    await expect(
      completeProject(member, { projectId, expectedVersion: 4 }),
    ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(database.state.project).toMatchObject({
      status: "ACTIVE",
      version: 4,
      completedAt: null,
    });
    expect(database.state.auditEvents).toEqual([]);
  });
});
