import path from "node:path";
import { vi } from "vitest";
import { prepareE2eDatabase } from "../../e2e/prepare-database";

const safeEnvironment: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  E2E_ALLOW_DATABASE_RESET: "true",
  TEST_DATABASE_URL:
    "postgresql://e2e_user:test-password@db-e2e:5432/sd_projects_test",
  DATABASE_URL:
    "postgresql://app_user:app-password@db:5432/sd_projects",
};

describe("E2E database reset guard", () => {
  it("rejects an exact application database URL before running commands", () => {
    const runCommand = vi.fn();
    const sharedUrl =
      "postgresql://e2e_user:test-password@db-e2e:5432/sd_projects_test";

    expect(() =>
      prepareE2eDatabase(
        {
          ...safeEnvironment,
          TEST_DATABASE_URL: sharedUrl,
          DATABASE_URL: sharedUrl,
        },
        runCommand,
      ),
    ).toThrow("must not target the application database");
    expect(runCommand).not.toHaveBeenCalled();
  });

  it("rejects the same host, port, and database despite credentials or query differences", () => {
    const runCommand = vi.fn();

    expect(() =>
      prepareE2eDatabase(
        {
          ...safeEnvironment,
          TEST_DATABASE_URL:
            "postgresql://test_user:test@DB.EXAMPLE:5432/sd_projects_test?schema=public",
          DATABASE_URL:
            "postgres://app_user:different@db.example/sd_projects_test?sslmode=require",
        },
        runCommand,
      ),
    ).toThrow("must not target the application database");
    expect(runCommand).not.toHaveBeenCalled();
  });

  it("rejects production, staging, and ordinary database names", () => {
    for (const databaseName of ["production", "staging", "sd_projects"]) {
      const runCommand = vi.fn();

      expect(() =>
        prepareE2eDatabase(
          {
            ...safeEnvironment,
            TEST_DATABASE_URL: `postgresql://e2e:test@db-e2e:5432/${databaseName}`,
          },
          runCommand,
        ),
      ).toThrow("database name must end with _test");
      expect(runCommand).not.toHaveBeenCalled();
    }
  });

  it("rejects a missing reset permit before running commands", () => {
    const runCommand = vi.fn();

    expect(() =>
      prepareE2eDatabase(
        { ...safeEnvironment, E2E_ALLOW_DATABASE_RESET: undefined },
        runCommand,
      ),
    ).toThrow("E2E_ALLOW_DATABASE_RESET=true is required");
    expect(runCommand).not.toHaveBeenCalled();
  });

  it("runs migrate and seed only for a permitted isolated test database", () => {
    const runCommand = vi.fn();

    prepareE2eDatabase(safeEnvironment, runCommand);

    const prismaCli = path.resolve("node_modules/prisma/build/index.js");
    expect(runCommand).toHaveBeenNthCalledWith(
      1,
      process.execPath,
      [prismaCli, "migrate", "deploy"],
      expect.objectContaining({
        env: expect.objectContaining({
          NODE_ENV: "test",
          DATABASE_URL: safeEnvironment.TEST_DATABASE_URL,
        }),
      }),
    );
    expect(runCommand).toHaveBeenNthCalledWith(
      2,
      process.execPath,
      [prismaCli, "db", "seed"],
      expect.any(Object),
    );
  });

  it("allows local preparation without an application URL only with both safety markers", () => {
    const runCommand = vi.fn();
    const environment = { ...safeEnvironment, DATABASE_URL: undefined };

    prepareE2eDatabase(environment, runCommand);

    expect(runCommand).toHaveBeenCalledTimes(2);
  });
});
