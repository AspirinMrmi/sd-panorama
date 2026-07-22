import { db } from "@/lib/db";
import type { Actor } from "@/lib/authorization";
import { listOwnedActiveProjects } from "./project-queries";

const database = vi.hoisted(() => ({
  findMany: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  db: { project: { findMany: database.findMany } },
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
    database.findMany.mockResolvedValue([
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
});
