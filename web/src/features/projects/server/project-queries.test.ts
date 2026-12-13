import { db } from "@/lib/db";
import type { Actor } from "@/lib/authorization";
import {
  listOwnedActiveProjectOverview,
  listOwnedActiveProjects,
  listTeamMemberOptions,
  listTeamTemplateOptions,
} from "./project-queries";

const database = vi.hoisted(() => ({
  projectFindMany: vi.fn(),
  userFindMany: vi.fn(),
  userFindUnique: vi.fn(),
  nodeTemplateFindMany: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    project: { findMany: database.projectFindMany },
    user: {
      findMany: database.userFindMany,
      findUnique: database.userFindUnique,
    },
    nodeTemplate: { findMany: database.nodeTemplateFindMany },
  },
}));

const actor: Actor = {
  id: "member-1",
  role: "MEMBER",
  teamId: "team-1",
};

describe("listOwnedActiveProjects", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("scopes the personal query to the authenticated actor and returns an ordered DTO", async () => {
    database.projectFindMany.mockResolvedValue([
      {
        id: "project-1",
        code: "BCT-26071",
        name: "抗体项目",
        customer: "启明生物",
        description: "抗体药物开发支持",
        version: 2,
        updatedAt: new Date("2026-07-22T02:24:00.000Z"),
        owner: { id: "member-1", name: "林悦" },
        nodes: [
          {
            id: "node-1",
            name: "需求确认",
            sortOrder: 100,
            status: "COMPLETED",
            responsibleUserId: "member-1",
            responsibleUser: { id: "member-1", name: "林悦" },
            responsibleParty: null,
            requiresSdFollowUp: false,
            contextOnly: false,
            plannedCompletedAt: new Date("2026-07-07T16:00:00.000Z"),
            actualCompletedAt: new Date("2026-07-08T01:30:00.000Z"),
          },
        ],
      },
    ]);

    const projects = await listOwnedActiveProjects(actor);

    expect(db.project.findMany).toHaveBeenCalledWith({
      where: { teamId: "team-1", ownerId: "member-1", status: "ACTIVE" },
      orderBy: { updatedAt: "desc" },
      include: {
        owner: true,
        nodes: {
          orderBy: { sortOrder: "asc" },
          include: { responsibleUser: true },
        },
      },
    });
    expect(projects).toEqual([
      {
        id: "project-1",
        code: "BCT-26071",
        name: "抗体项目",
        customer: "启明生物",
        description: "抗体药物开发支持",
        version: 2,
        updatedAt: "2026-07-22T02:24:00.000Z",
        owner: { id: "member-1", name: "林悦" },
        nodes: [
          {
            id: "node-1",
            name: "需求确认",
            sortOrder: 100,
            status: "COMPLETED",
            responsibleUserId: "member-1",
            responsibleUserName: "林悦",
            responsibleParty: null,
            requiresSdFollowUp: false,
            contextOnly: false,
            plannedCompletedAt: "2026-07-07T16:00:00.000Z",
            actualCompletedAt: "2026-07-08T01:30:00.000Z",
          },
        ],
      },
    ]);
  });

  it("forces the personal overview to the actor owner and calculates total counts before filtering", async () => {
    database.projectFindMany.mockResolvedValue([
      {
        id: "project-blocked",
        code: "SD-001",
        name: "阻塞项目",
        customer: "启明生物",
        description: null,
        version: 1,
        updatedAt: new Date("2026-07-22T02:24:00.000Z"),
        owner: { id: "member-1", name: "林悦" },
        nodes: [
          {
            id: "node-blocked",
            name: "方案确认",
            sortOrder: 100,
            status: "BLOCKED",
            responsibleUserId: "member-1",
            responsibleUser: { id: "member-1", name: "林悦" },
            responsibleParty: null,
            requiresSdFollowUp: false,
            contextOnly: false,
            plannedCompletedAt: new Date("2026-07-23T16:00:00.000Z"),
            actualCompletedAt: null,
          },
        ],
      },
      {
        id: "project-overdue",
        code: "SD-002",
        name: "逾期项目",
        customer: "华成制药",
        description: null,
        version: 1,
        updatedAt: new Date("2026-07-21T02:24:00.000Z"),
        owner: { id: "member-1", name: "林悦" },
        nodes: [
          {
            id: "node-overdue",
            name: "报价确认",
            sortOrder: 100,
            status: "IN_PROGRESS",
            responsibleUserId: "member-1",
            responsibleUser: { id: "member-1", name: "林悦" },
            responsibleParty: null,
            requiresSdFollowUp: false,
            contextOnly: false,
            plannedCompletedAt: new Date("2026-07-20T15:59:59.999Z"),
            actualCompletedAt: null,
          },
        ],
      },
    ]);

    const result = await listOwnedActiveProjectOverview(
      actor,
      { exception: "blocked", ownerId: "member-2" },
      new Date("2026-07-21T16:00:00.000Z"),
    );

    expect(db.project.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { teamId: "team-1", ownerId: "member-1", status: "ACTIVE" },
      }),
    );
    expect(result).toMatchObject({
      projectCount: 2,
      blockedCount: 1,
      overdueCount: 1,
    });
    expect(result.projects.map(({ id }) => id)).toEqual(["project-blocked"]);
  });

  it("rejects unsupported personal exception filters", async () => {
    await expect(
      listOwnedActiveProjectOverview(actor, { exception: "completed" }),
    ).rejects.toMatchObject({ name: "ZodError" });
  });
});

describe("listTeamMemberOptions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("excludes soft-deleted users via deletedAt: null", async () => {
    database.userFindMany.mockResolvedValue([
      { id: "member-1", name: "林悦" },
      { id: "member-2", name: "王明" },
    ]);

    const options = await listTeamMemberOptions(actor);

    expect(database.userFindMany).toHaveBeenCalledWith({
      where: { teamId: "team-1", active: true, deletedAt: null },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    });
    expect(options).toEqual([
      { id: "member-1", name: "林悦" },
      { id: "member-2", name: "王明" },
    ]);
  });

  it("never surfaces a soft-deleted member in the dropdown options", async () => {
    // 软删除只置 deletedAt，不改 active；过滤器必须在 DB 层排除，
    // 否则被删成员仍会出现在「团队成员」与「负责人」下拉中。
    await listTeamMemberOptions(actor);

    const call = database.userFindMany.mock.calls[0][0];
    expect(call.where).toMatchObject({ deletedAt: null });
  });

  it("scopes the options to a supervisor's own subordinates only", async () => {
    const supervisor: Actor = {
      id: "sup-1",
      role: "SUPERVISOR",
      teamId: "team-1",
    };
    database.userFindMany.mockResolvedValue([{ id: "member-1", name: "林悦" }]);

    await listTeamMemberOptions(supervisor);

    expect(database.userFindMany).toHaveBeenCalledWith({
      where: {
        teamId: "team-1",
        active: true,
        deletedAt: null,
        managerId: "sup-1",
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    });
  });
});

describe("listTeamTemplateOptions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lists only templates owned by the current actor", async () => {
    database.nodeTemplateFindMany.mockResolvedValue([
      { id: "tpl-own-1", name: "我的模板 A" },
      { id: "tpl-own-2", name: "我的模板 B" },
    ]);

    const options = await listTeamTemplateOptions(actor);

    expect(database.userFindUnique).not.toHaveBeenCalled();
    expect(database.nodeTemplateFindMany).toHaveBeenCalledWith({
      where: {
        teamId: "team-1",
        ownerId: "member-1",
      },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    });
    expect(options).toEqual([
      { id: "tpl-own-1", name: "我的模板 A" },
      { id: "tpl-own-2", name: "我的模板 B" },
    ]);
  });
});
