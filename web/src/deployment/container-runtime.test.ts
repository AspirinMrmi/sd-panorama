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
    expect(dockerfile.match(/FROM base AS/g)).toHaveLength(4);
  });

  it("ships only declared production tools and every file needed by seed", () => {
    const dockerfile = readWebFile("Dockerfile");
    const entrypoint = readWebFile("docker-entrypoint.sh");
    const packageJson = JSON.parse(readWebFile("package.json")) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };

    expect(packageJson.dependencies).toHaveProperty("prisma");
    expect(packageJson.dependencies).toHaveProperty("tsx");
    expect(packageJson.devDependencies).not.toHaveProperty("prisma");
    expect(packageJson.devDependencies).not.toHaveProperty("tsx");
    expect(dockerfile).toContain("FROM base AS prod-deps");
    expect(dockerfile).toContain("npm ci --omit=dev");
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

  it("documents empty-database initialization and non-empty baselining", () => {
    const readme = readFileSync(path.join(repositoryRoot, "README.md"), "utf8");

    expect(readme).toContain("仅适用于空数据库");
    expect(readme).toContain(
      "prisma migrate resolve --applied 20260722000000_init",
    );
    expect(readme).toContain("--from-config-datasource");
    expect(readme).toContain("--to-schema prisma/schema.prisma");
  });
});
