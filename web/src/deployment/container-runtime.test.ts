import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";

const webRoot = path.resolve(__dirname, "../..");
const repositoryRoot = path.resolve(webRoot, "..");

function readWebFile(file: string) {
  return readFileSync(path.join(webRoot, file), "utf8");
}

describe("container runtime contract", () => {
  it("installs Prisma system libraries once and inherits the common base", () => {
    const dockerfile = readWebFile("Dockerfile");

    expect(dockerfile).toContain("FROM node:24-bookworm-slim AS base");
    expect(dockerfile).toMatch(
      /apt-get install[^\n]*--no-install-recommends[^\n]*openssl[^\n]*ca-certificates/,
    );
    expect(dockerfile).toContain("rm -rf /var/lib/apt/lists/*");
    expect(dockerfile.match(/FROM base AS/g)).toHaveLength(2);
    expect(dockerfile.match(/FROM deps AS/g)).toHaveLength(2);
  });

  it("ships only declared production tools and every file needed by seed", () => {
    const dockerfile = readWebFile("Dockerfile");
    const entrypoint = readWebFile("docker-entrypoint.sh");
    const packageJson = JSON.parse(readWebFile("package.json")) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
      scripts: Record<string, string>;
    };

    expect(packageJson.dependencies).toHaveProperty("prisma");
    expect(packageJson.dependencies).toHaveProperty("tsx");
    expect(packageJson.devDependencies).not.toHaveProperty("prisma");
    expect(packageJson.devDependencies).not.toHaveProperty("tsx");
    expect(packageJson.scripts["bootstrap:admin"]).toBe(
      "tsx prisma/bootstrap-admin.ts",
    );
    expect(dockerfile).toContain("FROM deps AS prod-deps");
    expect(dockerfile).toContain("npm prune --omit=dev");
    expect(dockerfile).toContain("/app/src/generated/prisma ./src/generated/prisma");
    expect(dockerfile).toContain("/app/tsconfig.json ./");
    expect(dockerfile).toContain("--chown=nextjs:nodejs");
    expect(dockerfile).toContain("USER nextjs");
    expect(entrypoint).toContain('exec "$@"');
  });

  it("imports the seed module without app aliases or a database connection", () => {
    const seedSource = readWebFile("prisma/seed.ts");
    expect(seedSource).toContain("@prisma/adapter-pg");
    expect(seedSource).toContain("../src/generated/prisma/client");
    expect(seedSource).not.toContain("../src/lib/db");

    const tsxCli = path.join(webRoot, "node_modules/tsx/dist/cli.mjs");
    const result = spawnSync(
      process.execPath,
      [tsxCli, "-e", "import('./prisma/seed.ts')"],
      {
        cwd: webRoot,
        env: { ...process.env, DATABASE_URL: "" },
        encoding: "utf8",
      },
    );

    expect(result.status, result.stderr || result.stdout).toBe(0);
  });
});

describe("portable deployment configuration", () => {
  it("prepares E2E through an explicit test database and documents external mode", () => {
    const packageJson = JSON.parse(readWebFile("package.json")) as {
      scripts: Record<string, string>;
    };
    const config = readWebFile("playwright.config.ts");

    expect(packageJson.scripts["pretest:e2e"]).toBe(
      "npm run test:e2e:prepare",
    );
    expect(config).toContain("loadEnvConfig(process.cwd())");
    expect(config).toContain("TEST_DATABASE_URL");
    expect(config).toContain("PLAYWRIGHT_EXTERNAL_SERVER");
    expect(config).toContain("reuseExistingServer: false");

    const completionSpec = readWebFile("e2e/completion.spec.ts");
    expect(completionSpec).toContain(
      'resetCompletionFixtureForAttempt("standard")',
    );
    expect(completionSpec).toContain(
      'resetCompletionFixtureForAttempt("reducedMotion")',
    );
  });

  it("refuses database preparation without TEST_DATABASE_URL", () => {
    const tsxCli = path.join(webRoot, "node_modules/tsx/dist/cli.mjs");
    const env = { ...process.env };
    delete env.TEST_DATABASE_URL;
    env.E2E_ALLOW_DATABASE_RESET = "true";
    env.SEED_DEMO_DATA = "true";
    const result = spawnSync(
      process.execPath,
      [tsxCli, "e2e/prepare-database.ts"],
      { cwd: webRoot, env, encoding: "utf8" },
    );

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "TEST_DATABASE_URL is required for E2E database preparation",
    );
  });

  it("keeps PostgreSQL private and requires deployment secrets", () => {
    const compose = readFileSync(
      path.join(repositoryRoot, "docker-compose.yml"),
      "utf8",
    );

    const dbService = compose.slice(
      compose.indexOf("  db:"),
      compose.indexOf("  web:"),
    );
    expect(dbService).not.toMatch(/^\s+ports:/m);
    expect(compose).toContain("POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?");
    expect(compose).toContain("AUTH_SECRET: ${AUTH_SECRET:?");
    expect(compose).toContain('DATABASE_URL: "${DATABASE_URL:-');
  });

  it("provides an isolated Compose E2E profile with a matching browser image", () => {
    const compose = readFileSync(
      path.join(repositoryRoot, "docker-compose.yml"),
      "utf8",
    );
    const lockfile = JSON.parse(readWebFile("package-lock.json")) as {
      packages: Record<string, { version?: string }>;
    };
    const playwrightVersion =
      lockfile.packages["node_modules/@playwright/test"].version;
    const e2eDatabase = compose.slice(
      compose.indexOf("  db-e2e:"),
      compose.indexOf("  e2e:"),
    );
    const e2eRunner = compose.slice(
      compose.indexOf("  e2e:"),
      compose.indexOf("\nvolumes:"),
    );

    expect(compose).toContain("  db-e2e:");
    expect(compose).toContain("  e2e:");
    expect(e2eDatabase).toContain('profiles: ["e2e"]');
    expect(e2eDatabase).toContain("POSTGRES_DB: sd_projects_test");
    expect(e2eDatabase).toContain("E2E_DB_PASSWORD:?");
    expect(e2eDatabase).not.toMatch(/^\s+ports:/m);
    expect(e2eRunner).toContain('profiles: ["e2e"]');
    expect(e2eRunner).toContain("Dockerfile.e2e");
    expect(e2eRunner).toContain("TEST_DATABASE_URL:");
    expect(e2eRunner).toContain('E2E_ALLOW_DATABASE_RESET: "true"');
    expect(e2eRunner).toContain('SEED_DEMO_DATA: "true"');
    expect(e2eRunner).toContain("db-e2e:");
    expect(e2eRunner).not.toMatch(/^\s+ports:/m);

    const e2eDockerfile = readWebFile("Dockerfile.e2e");
    expect(e2eDockerfile).toContain(
      `FROM mcr.microsoft.com/playwright:v${playwrightVersion}-noble`,
    );
    expect(e2eDockerfile).toContain("RUN npm ci");
    expect(e2eDockerfile).toContain('CMD ["npm", "run", "test:e2e"]');
  });

  it("keeps local database credentials consistent within one cluster", () => {
    const environment = Object.fromEntries(
      readWebFile(".env.example")
        .split("\n")
        .filter((line) => line && !line.startsWith("#"))
        .map((line) => line.split("=", 2)),
    );
    const application = new URL(environment.DATABASE_URL);
    const test = new URL(environment.TEST_DATABASE_URL);

    expect(test.hostname).toBe(application.hostname);
    expect(test.username).toBe(application.username);
    expect(test.password).toBe(application.password);
    expect(test.pathname).toMatch(/_test$/);
  });

  it("documents empty-database initialization and non-empty baselining", () => {
    const readme = readFileSync(path.join(repositoryRoot, "README.md"), "utf8");
    const emptyDatabaseSection = readme.slice(
      readme.indexOf("### 空数据库初始化"),
      readme.indexOf("### 已有 db push 或非空数据库"),
    );

    expect(readme).toContain("仅适用于空数据库");
    expect(emptyDatabaseSection).toContain("npm run bootstrap:admin");
    expect(emptyDatabaseSection).not.toContain("npm run db:seed");
    expect(readme).toContain("SEED_DEMO_DATA=true");
    expect(readme).not.toContain("初始密码均为 `ChangeMe123!`");
    expect(readme).toContain(
      "prisma migrate resolve --applied 20260722000000_init",
    );
    expect(readme).toContain("--from-config-datasource");
    expect(readme).toContain("--to-schema prisma/schema.prisma");
  });
});
