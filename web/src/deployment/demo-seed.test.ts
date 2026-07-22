import { seedDatabase } from "../../prisma/seed";

function seedClient() {
  return {
    team: { upsert: vi.fn().mockResolvedValue({ id: "seed-team" }) },
    user: { findMany: vi.fn(), upsert: vi.fn() },
  };
}

const permittedTestSeed: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  DATABASE_URL: "postgresql://seed:secret@localhost/sd_projects_test",
  E2E_ALLOW_DATABASE_RESET: "true",
  SEED_DEMO_DATA: "true",
};

describe("demo seed safety", () => {
  it("rejects a direct seed without the explicit demo permit before mutation", async () => {
    const db = seedClient();

    await expect(
      seedDatabase(db as never, {
        NODE_ENV: "test",
        DATABASE_URL: "postgresql://seed:secret@localhost/sd_projects_test",
        E2E_ALLOW_DATABASE_RESET: "true",
      }),
    ).rejects.toThrow("SEED_DEMO_DATA=true is required");
    expect(db.team.upsert).not.toHaveBeenCalled();
    expect(db.user.upsert).not.toHaveBeenCalled();
  });

  it.each(["production", "staging", "sd_projects"])(
    "rejects ordinary database %s before mutation",
    async (databaseName) => {
      const db = seedClient();

      await expect(
        seedDatabase(db as never, {
          NODE_ENV: "test",
          DATABASE_URL: `postgresql://seed:secret@localhost/${databaseName}`,
          E2E_ALLOW_DATABASE_RESET: "true",
          SEED_DEMO_DATA: "true",
        }),
      ).rejects.toThrow("database name must end with _test or _demo");
      expect(db.team.upsert).not.toHaveBeenCalled();
      expect(db.user.upsert).not.toHaveBeenCalled();
    },
  );

  it("refuses an existing non-fixture login before changing any seed data", async () => {
    const db = seedClient();
    db.user.findMany.mockResolvedValue([
      { id: "real-production-admin", login: "admin" },
    ]);

    await expect(seedDatabase(db as never, permittedTestSeed)).rejects.toThrow(
      "Refusing to overwrite non-fixture seed login: admin",
    );
    expect(db.team.upsert).not.toHaveBeenCalled();
    expect(db.user.upsert).not.toHaveBeenCalled();
  });
});
