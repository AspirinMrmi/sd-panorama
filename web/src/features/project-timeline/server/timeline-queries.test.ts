import type { Actor } from "@/lib/authorization";
import {
  getProjectTimelinePageData,
  listOwnedProjectOptions,
  TimelineQueryError,
  upsertProjectTimeline,
} from "./timeline-queries";

type StoredTimeline = {
  projectId: string;
  anchorWeekIdx: number;
  anchorDayIdx: number;
  anchorDate: string;
  fillMode: string;
  weeksCount: number;
  rowsPerWeek: number;
  day0Date: string | null;
  minNegativeDay: number | null;
  dateFormat: string;
  rowMeta: unknown;
  customHolidays: unknown;
};

type StoredProject = {
  id: string;
  code: string;
  name: string;
  customer: string;
  status: "ACTIVE" | "COMPLETED";
  ownerId: string;
  ownerName: string;
  teamId: string;
  updatedAt: Date;
};

const database = vi.hoisted(() => {
  const state = {
    projects: [] as StoredProject[],
    timelines: new Map<string, StoredTimeline>(),
    todos: [] as Array<{
      id: string;
      teamId: string;
      ownerId: string;
      projectId: string | null;
      timelineRow: number | null;
      title: string;
      titleRuns: unknown;
      notes: string | null;
      status: "IN_PROGRESS" | "COMPLETED";
      priority: "HIGH" | "MEDIUM" | "LOW" | null;
      dueDate: string | null;
      rolledFrom: string | null;
      completedAt: Date | null;
      sortOrder: number | null;
      createdAt: Date;
    }>,
  };

  function normalizeJson(value: unknown): unknown {
    if (value === null || value === undefined) return null;
    // Prisma.DbNull is a non-plain marker object
    if (
      typeof value === "object" &&
      !Array.isArray(value) &&
      Object.getPrototypeOf(value) !== Object.prototype
    ) {
      return null;
    }
    return structuredClone(value);
  }

  const fakeDb = {
    team: {
      findUnique: vi.fn(async () => ({ timezone: "Asia/Shanghai" })),
    },
    project: {
      findMany: vi.fn(
        async ({
          where,
        }: {
          where: { ownerId: string; teamId: string; status: "ACTIVE" };
        }) => {
          return state.projects
            .filter(
              (p) =>
                p.ownerId === where.ownerId &&
                p.teamId === where.teamId &&
                p.status === where.status,
            )
            .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
            .map((p) => ({
              id: p.id,
              code: p.code,
              name: p.name,
              timeline: state.timelines.has(p.id)
                ? { day0Date: state.timelines.get(p.id)!.day0Date }
                : null,
            }));
        },
      ),
      findFirst: vi.fn(
        async ({ where }: { where: { id: string; teamId: string } }) => {
          const found = state.projects.find(
            (p) => p.id === where.id && p.teamId === where.teamId,
          );
          if (!found) return null;
          return {
            id: found.id,
            code: found.code,
            name: found.name,
            customer: found.customer,
            ownerId: found.ownerId,
            owner: { name: found.ownerName },
            timeline: state.timelines.get(found.id) ?? null,
          };
        },
      ),
    },
    projectTimeline: {
      upsert: vi.fn(
        async ({
          where,
          create,
          update,
        }: {
          where: { projectId: string };
          create: StoredTimeline;
          update: Partial<StoredTimeline>;
        }) => {
          const existing = state.timelines.get(where.projectId);
          const saved: StoredTimeline = existing
            ? {
                ...existing,
                ...update,
                rowMeta:
                  "rowMeta" in update
                    ? normalizeJson(update.rowMeta)
                    : existing.rowMeta,
                customHolidays:
                  "customHolidays" in update
                    ? normalizeJson(update.customHolidays)
                    : existing.customHolidays,
              }
            : {
                ...create,
                rowMeta: normalizeJson(create.rowMeta),
                customHolidays: normalizeJson(create.customHolidays),
              };
          state.timelines.set(where.projectId, saved);
          return structuredClone(saved);
        },
      ),
    },
    todoItem: {
      findMany: vi.fn(
        async ({
          where,
        }: {
          where: { projectId: string; ownerId: string; teamId: string };
        }) => {
          return state.todos
            .filter(
              (t) =>
                t.projectId === where.projectId &&
                t.ownerId === where.ownerId &&
                t.teamId === where.teamId,
            )
            .map((t) => {
              const proj = state.projects.find((p) => p.id === t.projectId);
              const tl = proj ? state.timelines.get(proj.id) : undefined;
              return {
                ...t,
                project: proj
                  ? {
                      code: proj.code,
                      name: proj.name,
                      timeline: tl ? { day0Date: tl.day0Date } : null,
                    }
                  : null,
              };
            });
        },
      ),
      updateMany: vi.fn(),
      update: vi.fn(),
    },
  };

  return { state, fakeDb };
});

vi.mock("@/lib/db", () => ({ db: database.fakeDb }));

const owner: Actor = { id: "u-owner", role: "MEMBER", teamId: "team-1" };
const peer: Actor = { id: "u-peer", role: "MEMBER", teamId: "team-1" };
const supervisor: Actor = { id: "u-sup", role: "SUPERVISOR", teamId: "team-1" };
const admin: Actor = { id: "u-adm", role: "ADMIN", teamId: "team-1" };
const otherTeam: Actor = { id: "u-owner", role: "ADMIN", teamId: "team-2" };

describe("timeline-queries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    database.state.projects = [
      {
        id: "p-1",
        code: "SD-2027-018",
        name: "双抗研究",
        customer: "华创生物",
        status: "ACTIVE",
        ownerId: "u-owner",
        ownerName: "王明",
        teamId: "team-1",
        updatedAt: new Date("2026-12-08T01:00:00.000Z"),
      },
      {
        id: "p-done",
        code: "SD-2026-001",
        name: "已结题项目",
        customer: "恒远医药",
        status: "COMPLETED",
        ownerId: "u-owner",
        ownerName: "王明",
        teamId: "team-1",
        updatedAt: new Date("2026-12-08T02:00:00.000Z"),
      },
    ];
    database.state.timelines = new Map();
    database.state.todos = [
      {
        id: "t-1",
        teamId: "team-1",
        ownerId: "u-owner",
        projectId: "p-1",
        timelineRow: 0,
        title: "Day 0 首次给药",
        titleRuns: null,
        notes: null,
        status: "IN_PROGRESS",
        priority: "HIGH",
        dueDate: "2026-12-14",
        rolledFrom: null,
        completedAt: null,
        sortOrder: null,
        createdAt: new Date("2026-12-07T01:00:00.000Z"),
      },
    ];
  });

  it("lists only ACTIVE projects owned by actor in same team", async () => {
    database.state.timelines.set("p-1", {
      projectId: "p-1",
      anchorWeekIdx: 0,
      anchorDayIdx: 0,
      anchorDate: "2026-11-30",
      fillMode: "forward",
      weeksCount: 6,
      rowsPerWeek: 2,
      day0Date: "2026-12-14",
      minNegativeDay: null,
      dateFormat: "dash",
      rowMeta: null,
      customHolidays: null,
    });

    await expect(listOwnedProjectOptions(owner)).resolves.toEqual([
      {
        id: "p-1",
        code: "SD-2027-018",
        name: "双抗研究",
        day0Date: "2026-12-14",
      },
    ]);
    await expect(listOwnedProjectOptions(peer)).resolves.toEqual([]);
  });

  it("enforces read access and returns lazy default timeline when none exists", async () => {
    const now = new Date("2026-12-08T02:00:00.000Z");

    const ownerPage = await getProjectTimelinePageData(owner, "p-1", now);
    expect(ownerPage.canEdit).toBe(true);
    expect(ownerPage.todayYmd).toBe("2026-12-08");
    expect(ownerPage.timeline).toMatchObject({
      projectId: "p-1",
      anchorDate: "2026-11-30",
      weeksCount: 6,
      rowsPerWeek: 2,
      fillMode: "forward",
      dateFormat: "dash",
      day0Date: null,
    });
    expect(ownerPage.todos).toHaveLength(1);
    expect(database.state.timelines.size).toBe(0);

    expect((await getProjectTimelinePageData(supervisor, "p-1", now)).canEdit).toBe(
      false,
    );
    expect((await getProjectTimelinePageData(admin, "p-1", now)).canEdit).toBe(
      false,
    );

    await expect(
      getProjectTimelinePageData(peer, "p-1", now),
    ).rejects.toMatchObject({ name: "TimelineQueryError", code: "FORBIDDEN" });
    await expect(
      getProjectTimelinePageData(otherTeam, "p-1", now),
    ).rejects.toBeInstanceOf(TimelineQueryError);
    await expect(
      getProjectTimelinePageData(otherTeam, "p-1", now),
    ).rejects.toMatchObject({ code: "PROJECT_NOT_FOUND" });
  });

  it("allows only project owner to upsert, handles DbNull resets, and never shifts existing TodoItem.dueDate", async () => {
    const now = new Date("2026-12-08T02:00:00.000Z");

    await expect(
      upsertProjectTimeline(supervisor, { projectId: "p-1", day0Date: "2026-12-20" }, now),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      upsertProjectTimeline(admin, { projectId: "p-1", day0Date: "2026-12-20" }, now),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      upsertProjectTimeline(otherTeam, { projectId: "p-1", day0Date: "2026-12-20" }, now),
    ).rejects.toMatchObject({ code: "PROJECT_NOT_FOUND" });

    const created = await upsertProjectTimeline(
      owner,
      {
        projectId: "p-1",
        anchorDate: "2026-12-28",
        day0Date: "2027-01-11",
        weeksCount: 14,
        rowsPerWeek: 3,
        rowMeta: { "0-0": { group: "G1", note: "适应期" } },
        customHolidays: [{ date: "2027-03-10", cn: "年会假", en: "Company Holiday" }],
      },
      now,
    );
    expect(created).toMatchObject({
      anchorDate: "2026-12-28",
      day0Date: "2027-01-11",
      weeksCount: 14,
      rowsPerWeek: 3,
      rowMeta: { "0-0": { group: "G1", note: "适应期" } },
      customHolidays: [{ date: "2027-03-10", cn: "年会假", en: "Company Holiday" }],
    });

    // Clearing rowMeta and customHolidays resets JSON columns to null via Prisma.DbNull
    const updated = await upsertProjectTimeline(
      owner,
      {
        projectId: "p-1",
        day0Date: "2027-01-15",
        rowMeta: {},
        customHolidays: [],
      },
      now,
    );
    expect(updated.weeksCount).toBe(14);
    expect(updated.day0Date).toBe("2027-01-15");
    expect(updated.rowMeta).toEqual({});
    expect(updated.customHolidays).toEqual([]);
    expect(database.state.timelines.get("p-1")?.rowMeta).toBeNull();
    expect(database.state.timelines.get("p-1")?.customHolidays).toBeNull();

    // Existing todo keeps its absolute dueDate (2026-12-14)
    expect(database.state.todos[0].dueDate).toBe("2026-12-14");
    expect(database.fakeDb.todoItem.update).not.toHaveBeenCalled();
    expect(database.fakeDb.todoItem.updateMany).not.toHaveBeenCalled();

    // Non-Monday anchorDate always normalizes anchorDayIdx on upsert even if caller passed 0
    const tuesdayUpdated = await upsertProjectTimeline(
      owner,
      {
        projectId: "p-1",
        anchorWeekIdx: 0,
        anchorDayIdx: 0,
        anchorDate: "2027-01-05",
        fillMode: "forward",
      },
      now,
    );
    expect(tuesdayUpdated.anchorDate).toBe("2027-01-05");
    expect(tuesdayUpdated.anchorDayIdx).toBe(1);
    expect(database.state.timelines.get("p-1")?.anchorDayIdx).toBe(1);
  });
});
