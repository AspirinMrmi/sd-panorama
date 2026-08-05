import type { NodeStatus } from "@/features/timeline/domain/types";
import type { Actor } from "@/lib/authorization";
import { deleteProject } from "./delete-project";

type StoredNode = { id: string; status: NodeStatus };

type StoredProject = {
  id: string;
  ownerId: string;
  teamId: string;
  status: "ACTIVE" | "COMPLETED";
  version: number;
  nodes: StoredNode[];
};

const database = vi.hoisted(() => {
  const state = {
    project: null as StoredProject | null,
    forceCasMiss: false,
  };

  const transaction = {
    project: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        if (!state.project || state.project.id !== where.id) return null;
        return structuredClone(state.project);
      }),
      deleteMany: vi.fn(
        async ({
          where,
        }: {
          where: { id: string; teamId: string; version: number };
        }) => {
          if (
            state.forceCasMiss ||
            !state.project ||
            state.project.id !== where.id ||
            state.project.teamId !== where.teamId ||
            state.project.version !== where.version
          ) {
            return { count: 0 };
          }
          const removed = state.project;
          state.project = null;
          return { count: 1, removed };
        },
      ),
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
const otherTeamId = "team-other";

const member: Actor = { id: "member-1", role: "MEMBER", teamId: "team-1" };
const memberOwner: Actor = { id: "owner-1", role: "MEMBER", teamId: "team-1" };
const supervisor: Actor = {
  id: "supervisor-1",
  role: "SUPERVISOR",
  teamId: "team-1",
};

function seedProject(overrides: Partial<StoredProject> = {}): StoredProject {
  return {
    id: projectId,
    ownerId: memberOwner.id,
    teamId: member.teamId,
    status: "ACTIVE",
    version: 4,
    nodes: [{ id: "node-1", status: "NOT_STARTED" }],
    ...overrides,
  };
}

describe("deleteProject", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    database.state.project = seedProject();
    database.state.forceCasMiss = false;
  });

  it("supervisor can delete an ACTIVE project", async () => {
    const result = await deleteProject(supervisor, {
      projectId,
      expectedVersion: 4,
    });
    expect(result).toEqual({ projectId });
    expect(database.transaction.project.deleteMany).toHaveBeenCalledTimes(1);
  });

  it("supervisor can delete an ACTIVE project even with progressed nodes", async () => {
    database.state.project = seedProject({
      nodes: [{ id: "n1", status: "IN_PROGRESS" }],
    });
    const result = await deleteProject(supervisor, {
      projectId,
      expectedVersion: 4,
    });
    expect(result).toEqual({ projectId });
  });

  it("supervisor can delete a COMPLETED project (regression)", async () => {
    database.state.project = seedProject({ status: "COMPLETED" });
    const result = await deleteProject(supervisor, {
      projectId,
      expectedVersion: 4,
    });
    expect(result).toEqual({ projectId });
  });

  it("member owner can delete own ACTIVE project when all nodes NOT_STARTED", async () => {
    database.state.project = seedProject({
      ownerId: memberOwner.id,
      nodes: [{ id: "n1", status: "NOT_STARTED" }],
    });
    const result = await deleteProject(memberOwner, {
      projectId,
      expectedVersion: 4,
    });
    expect(result).toEqual({ projectId });
  });

  it("member owner can delete own ACTIVE project with zero nodes (created by mistake)", async () => {
    database.state.project = seedProject({ ownerId: memberOwner.id, nodes: [] });
    const result = await deleteProject(memberOwner, {
      projectId,
      expectedVersion: 4,
    });
    expect(result).toEqual({ projectId });
  });

  it("member owner cannot delete own ACTIVE project with progressed nodes (PROJECT_HAS_PROGRESS)", async () => {
    database.state.project = seedProject({
      ownerId: memberOwner.id,
      nodes: [{ id: "n1", status: "IN_PROGRESS" }],
    });
    await expect(
      deleteProject(memberOwner, { projectId, expectedVersion: 4 }),
    ).rejects.toMatchObject({ code: "PROJECT_HAS_PROGRESS" });
    expect(database.transaction.project.deleteMany).not.toHaveBeenCalled();
  });

  it("member owner cannot delete own COMPLETED project (supervisor-only)", async () => {
    database.state.project = seedProject({
      ownerId: memberOwner.id,
      status: "COMPLETED",
    });
    await expect(
      deleteProject(memberOwner, { projectId, expectedVersion: 4 }),
    ).rejects.toMatchObject({ name: "AuthorizationError" });
    expect(database.transaction.project.deleteMany).not.toHaveBeenCalled();
  });

  it("member cannot delete another member's project (FORBIDDEN)", async () => {
    database.state.project = seedProject({ ownerId: "someone-else" });
    await expect(
      deleteProject(member, { projectId, expectedVersion: 4 }),
    ).rejects.toMatchObject({ name: "AuthorizationError" });
    expect(database.transaction.project.deleteMany).not.toHaveBeenCalled();
  });

  it("rejects cross-team access (FORBIDDEN)", async () => {
    database.state.project = seedProject({ teamId: otherTeamId });
    await expect(
      deleteProject(supervisor, { projectId, expectedVersion: 4 }),
    ).rejects.toMatchObject({ name: "AuthorizationError" });
  });

  it("rejects version conflict", async () => {
    await expect(
      deleteProject(supervisor, { projectId, expectedVersion: 99 }),
    ).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
  });

  it("returns NOT_FOUND when project does not exist", async () => {
    database.state.project = null;
    await expect(
      deleteProject(supervisor, { projectId: "missing", expectedVersion: 1 }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("rejects invalid input", async () => {
    await expect(
      deleteProject(supervisor, { projectId: "", expectedVersion: 1 }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(
      deleteProject(supervisor, { projectId, expectedVersion: 0 }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});
