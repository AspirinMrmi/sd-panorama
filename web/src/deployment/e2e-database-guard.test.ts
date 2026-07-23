import path from "node:path";
import { vi } from "vitest";
import { prepareE2eDatabase } from "../../e2e/prepare-database";

const safeEnvironment: NodeJS.ProcessEnv = {
  NODE_ENV: "test",
  E2E_ALLOW_DATABASE_RESET: "true",
  SEED_DEMO_DATA: "true",
  TEST_DATABASE_URL:
    "postgresql://e2e_user:test-password@db-e2e:5432/sd_projects_test",
  DATABASE_URL:
    "postgresql://app_user:app-password@db:5432/sd_projects",
};

describe("E2E database reset guard", () => {
  it("rejects any percent encoding in the raw test database hostname", () => {
    for (const hostname of [
      "%61pp.internal",
      "%41PP.INTERNAL",
      "%2561pp.internal",
      "%ZZapp.internal",
    ]) {
      const runCommand = vi.fn();
      expect(() =>
        prepareE2eDatabase(
          {
            ...safeEnvironment,
            TEST_DATABASE_URL: `postgresql://e2e:test@${hostname}:5432/sd_projects_test`,
            DATABASE_URL:
              "postgresql://app:app@app.internal:5432/sd_projects_test",
          },
          runCommand,
        ),
      ).toThrow("TEST_DATABASE_URL hostname must not contain percent-encoding");
      expect(runCommand).not.toHaveBeenCalled();
    }
  });

  it("allows only one lowercase public schema value", () => {
    for (const query of ["schema=e2e", "schema=PUBLIC"]) {
      const runCommand = vi.fn();
      expect(() =>
        prepareE2eDatabase(
          {
            ...safeEnvironment,
            TEST_DATABASE_URL: `${safeEnvironment.TEST_DATABASE_URL}?${query}`,
          },
          runCommand,
        ),
      ).toThrow('query parameter "schema" must equal "public"');
      expect(runCommand).not.toHaveBeenCalled();
    }

    const runCommand = vi.fn();
    expect(() =>
      prepareE2eDatabase(
        {
          ...safeEnvironment,
          TEST_DATABASE_URL: `${safeEnvironment.TEST_DATABASE_URL}?schema=public&schema=public`,
        },
        runCommand,
      ),
    ).toThrow('query parameter "schema" must appear only once');
    expect(runCommand).not.toHaveBeenCalled();
  });

  it("rejects routing query parameters before commands even when the authority looks isolated", () => {
    const runCommand = vi.fn();

    expect(() =>
      prepareE2eDatabase(
        {
          ...safeEnvironment,
          TEST_DATABASE_URL:
            "postgresql://e2e:test@safe.invalid:6543/sd_projects_test?host=app.internal&port=5432",
          DATABASE_URL:
            "postgresql://app:app@app.internal:5432/sd_projects_test",
        },
        runCommand,
      ),
    ).toThrow('query parameter "host" is not allowed');
    expect(runCommand).not.toHaveBeenCalled();
  });

  it("rejects every PostgreSQL routing or identity query key", () => {
    const values: Record<string, string> = {
      host: "app.internal",
      hostaddr: "10.0.0.8",
      port: "5432",
      db: "sd_projects_test",
      dbname: "sd_projects_test",
      database: "sd_projects_test",
      service: "production",
      user: "app",
      password: "secret",
    };

    for (const [key, value] of Object.entries(values)) {
      const runCommand = vi.fn();
      expect(() =>
        prepareE2eDatabase(
          {
            ...safeEnvironment,
            TEST_DATABASE_URL: `${safeEnvironment.TEST_DATABASE_URL}?${key}=${value}`,
          },
          runCommand,
        ),
      ).toThrow(`query parameter "${key}" is not allowed`);
      expect(runCommand).not.toHaveBeenCalled();
    }
  });

  it("normalizes query key case, percent encoding, and repeated parameters", () => {
    for (const query of [
      "HOST=app.internal",
      "%68%6f%73%74=app.internal",
      "schema=public&host=safe.invalid&host=app.internal",
    ]) {
      const runCommand = vi.fn();
      expect(() =>
        prepareE2eDatabase(
          {
            ...safeEnvironment,
            TEST_DATABASE_URL: `${safeEnvironment.TEST_DATABASE_URL}?${query}`,
          },
          runCommand,
        ),
      ).toThrow('query parameter "host" is not allowed');
      expect(runCommand).not.toHaveBeenCalled();
    }
  });

  it("normalizes DNS trailing dots, default ports, and encoded database paths", () => {
    const runCommand = vi.fn();

    expect(() =>
      prepareE2eDatabase(
        {
          ...safeEnvironment,
          TEST_DATABASE_URL:
            "postgresql://test:test@APP.INTERNAL.:5432/sd_projects%5Ftest?sslmode=require&schema=public",
          DATABASE_URL:
            "postgres://app:different@app.internal/sd_projects_test?application_name=app&connect_timeout=5",
        },
        runCommand,
      ),
    ).toThrow("must not target the application database");
    expect(runCommand).not.toHaveBeenCalled();
  });

  it("normalizes equivalent compressed and expanded IPv6 authorities", () => {
    const runCommand = vi.fn();

    expect(() =>
      prepareE2eDatabase(
        {
          ...safeEnvironment,
          TEST_DATABASE_URL:
            "postgresql://test:test@[2001:db8::1]:5432/sd_projects_test",
          DATABASE_URL:
            "postgres://app:different@[2001:0db8:0:0:0:0:0:1]/sd_projects_test",
        },
        runCommand,
      ),
    ).toThrow("must not target the application database");
    expect(runCommand).not.toHaveBeenCalled();
  });

  it("allows only the documented non-routing query parameters", () => {
    const runCommand = vi.fn();

    prepareE2eDatabase(
      {
        ...safeEnvironment,
        TEST_DATABASE_URL: `${safeEnvironment.TEST_DATABASE_URL}?sslmode=require&schema=public&application_name=e2e&connect_timeout=5`,
      },
      runCommand,
    );

    expect(runCommand).toHaveBeenCalledTimes(2);
  });

  it("rejects unknown query parameters by default", () => {
    const runCommand = vi.fn();

    expect(() =>
      prepareE2eDatabase(
        {
          ...safeEnvironment,
          TEST_DATABASE_URL: `${safeEnvironment.TEST_DATABASE_URL}?target_session_attrs=read-write`,
        },
        runCommand,
      ),
    ).toThrow('query parameter "target_session_attrs" is not allowed');
    expect(runCommand).not.toHaveBeenCalled();
  });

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

  it("rejects a missing demo seed permit before spawning database commands", () => {
    const runCommand = vi.fn();

    expect(() =>
      prepareE2eDatabase(
        { ...safeEnvironment, SEED_DEMO_DATA: undefined },
        runCommand,
      ),
    ).toThrow("SEED_DEMO_DATA=true is required");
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
          SEED_DEMO_DATA: "true",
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
