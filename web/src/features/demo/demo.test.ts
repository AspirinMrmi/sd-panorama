// @vitest-environment node

import type { PrismaClient } from "@/generated/prisma/client";
import { resetDemoDatabase } from "../../../prisma/demo-seed-data";
import { resetDemoDataAction, switchDemoRoleAction } from "./actions";
import {
  DEMO_ROLE_COOKIE,
  isDemoMode,
  parseDemoRole,
  safeDemoLandingPath,
} from "./demo-config";

const { cookieSetMock, revalidatePathMock, mockDb, mockTx } = vi.hoisted(() => {
  const mkTable = () => ({
    deleteMany: vi.fn(async () => ({ count: 0 })),
    updateMany: vi.fn(async () => ({ count: 0 })),
    create: vi.fn(async () => ({})),
    createMany: vi.fn(async () => ({ count: 0 })),
  });
  const mockTx = {
    auditEvent: mkTable(),
    todoItem: mkTable(),
    projectTimeline: mkTable(),
    projectNode: mkTable(),
    project: mkTable(),
    templateNode: mkTable(),
    nodeTemplate: mkTable(),
    bookmark: mkTable(),
    bookmarkCategory: mkTable(),
    user: mkTable(),
    department: mkTable(),
    team: mkTable(),
  };
  const mockDb = {
    team: {
      findUnique: vi.fn(async () => null as { id: string } | null),
    },
    $transaction: vi.fn(async (cb: (tx: typeof mockTx) => Promise<void>) =>
      cb(mockTx),
    ),
  };
  return {
    cookieSetMock: vi.fn(),
    revalidatePathMock: vi.fn(),
    mockDb,
    mockTx,
  };
});

vi.mock("next/headers", () => ({
  cookies: async () => ({ set: cookieSetMock }),
}));
vi.mock("next/cache", () => ({ revalidatePath: revalidatePathMock }));
vi.mock("@/lib/db", () => ({ db: mockDb }));

describe("demo-config", () => {
  const originalDemoMode = process.env.DEMO_MODE;

  afterEach(() => {
    if (originalDemoMode === undefined) delete process.env.DEMO_MODE;
    else process.env.DEMO_MODE = originalDemoMode;
  });

  it("checks strict DEMO_MODE flag and parses role cookies safely", () => {
    delete process.env.DEMO_MODE;
    expect(isDemoMode()).toBe(false);

    process.env.DEMO_MODE = "true";
    expect(isDemoMode()).toBe(true);

    expect(parseDemoRole("member")).toBe("member");
    expect(parseDemoRole("admin")).toBe("admin");
    expect(parseDemoRole("unknown")).toBe("supervisor");
    expect(parseDemoRole(null)).toBe("supervisor");
  });

  it("computes safe landing redirects when switching roles", () => {
    expect(safeDemoLandingPath("member", "/projects")).toBeNull();
    expect(safeDemoLandingPath("member", "/todos")).toBeNull();
    expect(safeDemoLandingPath("member", "/team-projects")).toBe("/projects");
    expect(safeDemoLandingPath("member", "/reports")).toBe("/projects");
    expect(safeDemoLandingPath("member", "/team")).toBe("/projects");
    expect(safeDemoLandingPath("member", "/projects/demo-proj-1/timeline")).toBe(
      "/projects",
    );

    expect(safeDemoLandingPath("admin", "/team")).toBeNull();
    expect(safeDemoLandingPath("admin", "/reports")).toBe("/team");
    expect(safeDemoLandingPath("admin", "/team-projects")).toBe("/team");

    expect(safeDemoLandingPath("supervisor", "/reports")).toBeNull();
    expect(
      safeDemoLandingPath("supervisor", "/projects/demo-proj-4/timeline"),
    ).toBe("/projects");
  });
});

describe("demo actions and seeder", () => {
  const originalDemoMode = process.env.DEMO_MODE;
  const originalSeedDemoData = process.env.SEED_DEMO_DATA;
  const originalDbUrl = process.env.DATABASE_URL;

  beforeEach(() => {
    vi.clearAllMocks();
    mockDb.team.findUnique.mockResolvedValue(null);
  });

  afterEach(() => {
    if (originalDemoMode === undefined) delete process.env.DEMO_MODE;
    else process.env.DEMO_MODE = originalDemoMode;

    if (originalSeedDemoData === undefined) delete process.env.SEED_DEMO_DATA;
    else process.env.SEED_DEMO_DATA = originalSeedDemoData;

    if (originalDbUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalDbUrl;
  });

  it("rejects demo role switch and reset when DEMO_MODE is not enabled", async () => {
    delete process.env.DEMO_MODE;

    await expect(switchDemoRoleAction("member", "/projects")).resolves.toEqual({
      ok: false,
      message: "当前未开启演示模式",
    });
    await expect(resetDemoDataAction()).resolves.toEqual({
      ok: false,
      message: "当前未开启演示模式",
    });
    expect(cookieSetMock).not.toHaveBeenCalled();
  });

  it("sets cookie and returns safe redirect when switching role in demo mode", async () => {
    process.env.DEMO_MODE = "true";

    const result = await switchDemoRoleAction("member", "/reports");

    expect(result).toEqual({
      ok: true,
      role: "member",
      label: "SD 成员",
      userName: "陈序",
      redirectTo: "/projects",
    });
    expect(cookieSetMock).toHaveBeenCalledWith(DEMO_ROLE_COOKIE, "member", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
  });

  it("refuses resetDemoDatabase against a non-demo database URL", async () => {
    process.env.SEED_DEMO_DATA = "true";
    process.env.DATABASE_URL = "postgresql://user:pass@localhost:5432/sd_projects";

    await expect(
      resetDemoDatabase(mockDb as unknown as PrismaClient),
    ).rejects.toThrow("DATABASE_URL database name must end with _test or _demo");
    expect(mockDb.$transaction).not.toHaveBeenCalled();
  });

  it("skips seeding with ifEmpty when demo team already exists, and seeds when empty", async () => {
    process.env.SEED_DEMO_DATA = "true";
    process.env.DATABASE_URL =
      "postgresql://user:pass@localhost:5432/sd_projects_demo";

    mockDb.team.findUnique.mockResolvedValueOnce({ id: "demo-team" });
    await expect(
      resetDemoDatabase(mockDb as unknown as PrismaClient, { ifEmpty: true }),
    ).resolves.toEqual({ seeded: false });
    expect(mockDb.$transaction).not.toHaveBeenCalled();

    const seeded = await resetDemoDatabase(mockDb as unknown as PrismaClient);
    expect(seeded).toEqual({ seeded: true });
    expect(mockTx.team.create).toHaveBeenCalledOnce();
    expect(mockTx.user.createMany).toHaveBeenCalledOnce();
    expect(mockTx.nodeTemplate.create).toHaveBeenCalledTimes(4);
    expect(mockTx.project.create).toHaveBeenCalledTimes(8);
    expect(mockTx.todoItem.createMany).toHaveBeenCalledOnce();
  });

  it("resets demo database via action, revalidates routes, and enforces cooldown", async () => {
    process.env.DEMO_MODE = "true";
    process.env.SEED_DEMO_DATA = "true";
    process.env.DATABASE_URL =
      "postgresql://user:pass@localhost:5432/sd_projects_demo";

    await expect(resetDemoDataAction()).resolves.toEqual({ ok: true });
    expect(revalidatePathMock).toHaveBeenCalledWith("/projects");
    expect(revalidatePathMock).toHaveBeenCalledWith("/templates");

    await expect(resetDemoDataAction()).resolves.toEqual({
      ok: false,
      message: "操作过于频繁，请 10 秒后再试",
    });
  });
});
