import type { Actor } from "@/lib/authorization";
import { listVisibleCompletedProjects } from "./completed-project-queries";

const findMany = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ db: { project: { findMany } } }));

const member: Actor = { id: "member-1", role: "MEMBER", teamId: "team-1" };
const supervisor: Actor = {
  id: "supervisor-1",
  role: "SUPERVISOR",
  teamId: "team-1",
};

describe("listVisibleCompletedProjects", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findMany.mockResolvedValue([
      {
        id: "project-1",
        code: "SD-001",
        name: "抗体项目",
        customer: "启明生物",
        description: null,
        version: 6,
        updatedAt: new Date("2026-07-22T02:24:00.000Z"),
        completedAt: new Date("2026-07-22T06:30:00.000Z"),
        owner: { id: "member-1", name: "林悦" },
        nodes: [],
      },
    ]);
  });

  it("scopes a member archive to the actor's own completed projects and team", async () => {
    const projects = await listVisibleCompletedProjects(member);

    expect(findMany).toHaveBeenCalledWith({
      where: {
        teamId: "team-1",
        ownerId: "member-1",
        status: "COMPLETED",
      },
      orderBy: { completedAt: "desc" },
      select: {
        id: true,
        code: true,
        name: true,
        customer: true,
        description: true,
        version: true,
        updatedAt: true,
        completedAt: true,
        owner: { select: { id: true, name: true } },
        nodes: {
          orderBy: { sortOrder: "asc" },
          include: { responsibleUser: { select: { name: true } } },
        },
      },
    });
    expect(projects).toEqual([
      {
        id: "project-1",
        code: "SD-001",
        name: "抗体项目",
        customer: "启明生物",
        description: "",
        owner: { id: "member-1", name: "林悦" },
        version: 6,
        updatedAt: "2026-07-22T02:24:00.000Z",
        completedAt: "2026-07-22T06:30:00.000Z",
        nodes: [],
      },
    ]);
  });

  it("scopes a supervisor archive to all completed projects in the same team", async () => {
    await listVisibleCompletedProjects(supervisor);

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { teamId: "team-1", status: "COMPLETED" },
      }),
    );
  });

  it("does not grant an admin visibility into peer projects", async () => {
    await listVisibleCompletedProjects({ ...member, role: "ADMIN" });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          teamId: "team-1",
          ownerId: "member-1",
          status: "COMPLETED",
        },
      }),
    );
  });
});
