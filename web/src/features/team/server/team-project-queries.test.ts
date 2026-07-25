import { db } from "@/lib/db";
import { AuthorizationError, type Actor } from "@/lib/authorization";
import { listTeamActiveProjectGroups } from "./team-project-queries";

const database = vi.hoisted(() => ({
  findMany: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: { user: { findMany: database.findMany } },
}));

const supervisor: Actor = {
  id: "supervisor-1",
  role: "SUPERVISOR",
  teamId: "team-1",
};

const memberId = "clz0000000000000000000001";
const otherTeamMemberId = "clz0000000000000000000002";

function project(
  id: string,
  node: {
    status: "NOT_STARTED" | "IN_PROGRESS" | "BLOCKED" | "COMPLETED";
    plannedCompletedAt: Date | null;
    actualCompletedAt?: Date | null;
  },
) {
  return {
    id,
    code: id.toUpperCase(),
    name: `${id} 项目`,
    customer: "启明生物",
    description: null,
    version: 1,
    updatedAt: new Date("2026-07-22T02:24:00.000Z"),
    owner: { id: memberId, name: "林悦" },
    nodes: [
      {
        id: `${id}-node`,
        name: "方案确认",
        sortOrder: 100,
        status: node.status,
        responsibleUserId: memberId,
        responsibleUser: { id: memberId, name: "林悦" },
        responsibleParty: null,
        requiresSdFollowUp: false,
        contextOnly: false,
        plannedCompletedAt: node.plannedCompletedAt,
        actualCompletedAt: node.actualCompletedAt ?? null,
      },
    ],
  };
}

describe("listTeamActiveProjectGroups", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects members before touching the team query", async () => {
    await expect(
      listTeamActiveProjectGroups({ ...supervisor, role: "MEMBER" }),
    ).rejects.toBeInstanceOf(AuthorizationError);

    expect(db.user.findMany).not.toHaveBeenCalled();
  });

  it("scopes active members and active projects to the supervisor team", async () => {
    database.findMany.mockResolvedValue([]);

    await listTeamActiveProjectGroups(supervisor);

    expect(db.user.findMany).toHaveBeenCalledWith({
      where: { managerId: "supervisor-1", teamId: "team-1", active: true, deletedAt: null },
      orderBy: { name: "asc" },
      include: {
        ownedProjects: {
          where: { teamId: "team-1", status: "ACTIVE" },
          orderBy: { updatedAt: "desc" },
          include: {
            owner: true,
            nodes: {
              orderBy: { sortOrder: "asc" },
              include: { responsibleUser: true },
            },
          },
        },
      },
    });
  });

  it("excludes cross-team legacy projects attached to a current team member", async () => {
    const ownedProjects = [
      {
        ...project("local", {
          status: "IN_PROGRESS",
          plannedCompletedAt: null,
        }),
        teamId: "team-1",
        status: "ACTIVE",
      },
      {
        ...project("legacy", {
          status: "IN_PROGRESS",
          plannedCompletedAt: null,
        }),
        teamId: "team-2",
        status: "ACTIVE",
      },
    ];
    database.findMany.mockImplementation(
      async (query: {
        include: {
          ownedProjects: {
            where: { status: string; teamId?: string };
          };
        };
      }) => [
        {
          id: memberId,
          name: "林悦",
          ownedProjects: ownedProjects.filter((item) =>
            Object.entries(query.include.ownedProjects.where).every(
              ([key, value]) => item[key as "status" | "teamId"] === value,
            ),
          ),
        },
      ],
    );

    const groups = await listTeamActiveProjectGroups(supervisor);

    expect(groups[0].projects.map(({ id }) => id)).toEqual(["local"]);
  });

  it("keeps the actor team constraint when filtering by a member id", async () => {
    database.findMany.mockResolvedValue([]);

    await listTeamActiveProjectGroups(supervisor, {
      member: otherTeamMemberId,
    });

    expect(db.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: otherTeamMemberId,
          managerId: "supervisor-1",
          teamId: "team-1",
          active: true,
          deletedAt: null,
        },
      }),
    );
  });

  it("treats an empty member value from the GET form as no member filter", async () => {
    database.findMany.mockResolvedValue([]);

    await listTeamActiveProjectGroups(supervisor, { member: "", q: "" });

    expect(db.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { managerId: "supervisor-1", teamId: "team-1", active: true, deletedAt: null },
      }),
    );
  });

  it("excludes members whose filtered project list is empty", async () => {
    database.findMany.mockResolvedValue([
      {
        id: memberId,
        name: "林悦",
        ownedProjects: [
          project("blocked", {
            status: "BLOCKED",
            plannedCompletedAt: new Date("2026-07-23T16:00:00.000Z"),
          }),
          project("overdue", {
            status: "IN_PROGRESS",
            plannedCompletedAt: new Date("2026-07-20T15:59:59.999Z"),
          }),
          project("normal", {
            status: "IN_PROGRESS",
            plannedCompletedAt: new Date("2026-07-22T16:00:00.000Z"),
          }),
        ],
      },
      { id: "member-2", name: "陈序", ownedProjects: [] },
    ]);

    const groups = await listTeamActiveProjectGroups(
      supervisor,
      {},
      new Date("2026-07-21T16:00:00.000Z"),
    );

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({
      member: { id: memberId, name: "林悦" },
      projectCount: 3,
      blockedCount: 1,
      overdueCount: 1,
    });
    expect(groups[0].projects[0].nodes[0]).toMatchObject({
      id: "blocked-node",
      responsibleUserName: "林悦",
    });
  });

  it("counts a project that is both blocked and overdue as one exception project", async () => {
    database.findMany.mockResolvedValue([
      {
        id: memberId,
        name: "林悦",
        ownedProjects: [
          project("mixed", {
            status: "BLOCKED",
            plannedCompletedAt: new Date("2026-07-20T15:59:59.999Z"),
          }),
        ],
      },
    ]);

    const [group] = await listTeamActiveProjectGroups(
      supervisor,
      {},
      new Date("2026-07-21T16:00:00.000Z"),
    );

    expect(group).toMatchObject({
      projectCount: 1,
      blockedCount: 1,
      overdueCount: 1,
      exceptionProjectCount: 1,
    });
  });

  it("validates filters and returns only projects matching blocked, overdue, and q filters", async () => {
    database.findMany.mockResolvedValue([
      {
        id: memberId,
        name: "林悦",
        ownedProjects: [
          project("blocked", {
            status: "BLOCKED",
            plannedCompletedAt: new Date("2026-07-23T16:00:00.000Z"),
          }),
          project("overdue", {
            status: "IN_PROGRESS",
            plannedCompletedAt: new Date("2026-07-20T15:59:59.999Z"),
          }),
        ],
      },
    ]);

    const blocked = await listTeamActiveProjectGroups(
      supervisor,
      { exception: "blocked", q: "BLOCK" },
      new Date("2026-07-21T16:00:00.000Z"),
    );
    const overdue = await listTeamActiveProjectGroups(
      supervisor,
      { exception: "overdue" },
      new Date("2026-07-21T16:00:00.000Z"),
    );

    expect(blocked[0].projects.map(({ id }) => id)).toEqual(["blocked"]);
    expect(overdue[0].projects.map(({ id }) => id)).toEqual(["overdue"]);
    await expect(
      listTeamActiveProjectGroups(supervisor, { exception: "late" }),
    ).rejects.toMatchObject({ name: "ZodError" });
    // member 不再严格格式校验（兼容 seed 固定 id 如 e2e-member-user），
    // 非法 id 不崩溃，原样传入查询
    await listTeamActiveProjectGroups(supervisor, { member: "not-a-cuid" });
    expect(db.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: "not-a-cuid" }),
      }),
    );
  });

  it("treats the __all__ sentinel as 'no member filter'", async () => {
    database.findMany.mockResolvedValue([]);

    await expect(
      listTeamActiveProjectGroups(supervisor, { member: "__all__" }),
    ).resolves.toEqual([]);
  });
});
