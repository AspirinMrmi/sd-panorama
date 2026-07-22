import { execFileSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;

loadEnvConfig(process.cwd());

type CommandOptions = {
  cwd: string;
  env: NodeJS.ProcessEnv;
  stdio: "inherit";
};

export type CommandRunner = (
  executable: string,
  args: string[],
  options: CommandOptions,
) => unknown;

const runCommand: CommandRunner = (executable, args, options) =>
  execFileSync(executable, args, options);

const allowedPostgresQueryParameters = new Set([
  "application_name",
  "connect_timeout",
  "schema",
  "sslmode",
]);

function validatePostgresQuery(url: URL, variableName: string) {
  for (const [rawKey] of url.searchParams) {
    const key = rawKey.toLowerCase();
    if (!allowedPostgresQueryParameters.has(key)) {
      throw new Error(
        `${variableName} query parameter "${key}" is not allowed`,
      );
    }
  }
}

function parsePostgresUrl(value: string, variableName: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${variableName} must be a valid PostgreSQL URL`);
  }
  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") {
    throw new Error(`${variableName} must be a PostgreSQL connection URL`);
  }

  validatePostgresQuery(url, variableName);

  let databaseName: string;
  try {
    databaseName = decodeURIComponent(url.pathname.slice(1));
  } catch {
    throw new Error(`${variableName} has an invalid encoded database name`);
  }
  if (!url.hostname || !databaseName || databaseName.includes("/")) {
    throw new Error(`${variableName} must include one database name`);
  }
  return { url, databaseName };
}

function normalizeHostname(hostname: string) {
  const lower = hostname.toLowerCase();
  if (lower.startsWith("[") && lower.endsWith("]")) {
    return lower.slice(1, -1);
  }
  return lower.replace(/\.+$/, "");
}

function databaseIdentity(url: URL, databaseName: string) {
  const port = url.port || "5432";
  return `${normalizeHostname(url.hostname)}:${port}/${databaseName}`;
}

export function validateE2eDatabaseReset(
  env: NodeJS.ProcessEnv = process.env,
) {
  if (env.E2E_ALLOW_DATABASE_RESET !== "true") {
    throw new Error("E2E_ALLOW_DATABASE_RESET=true is required");
  }

  const value = env.TEST_DATABASE_URL?.trim();
  if (!value) {
    throw new Error(
      "TEST_DATABASE_URL is required for E2E database preparation",
    );
  }

  const testDatabase = parsePostgresUrl(value, "TEST_DATABASE_URL");
  if (!testDatabase.databaseName.endsWith("_test")) {
    throw new Error("TEST_DATABASE_URL database name must end with _test");
  }

  const applicationValue =
    env.APPLICATION_DATABASE_URL?.trim() || env.DATABASE_URL?.trim();
  if (applicationValue) {
    const applicationDatabase = parsePostgresUrl(
      applicationValue,
      "APPLICATION_DATABASE_URL or DATABASE_URL",
    );
    if (
      databaseIdentity(testDatabase.url, testDatabase.databaseName) ===
      databaseIdentity(applicationDatabase.url, applicationDatabase.databaseName)
    ) {
      throw new Error("TEST_DATABASE_URL must not target the application database");
    }
  }

  return value;
}

export function prepareE2eDatabase(
  env: NodeJS.ProcessEnv = process.env,
  commandRunner: CommandRunner = runCommand,
) {
  const databaseUrl = validateE2eDatabaseReset(env);
  const prismaCli = path.resolve("node_modules/prisma/build/index.js");
  const childEnv: NodeJS.ProcessEnv = {
    ...env,
    NODE_ENV: "test",
    DATABASE_URL: databaseUrl,
  };

  commandRunner(process.execPath, [prismaCli, "migrate", "deploy"], {
    cwd: process.cwd(),
    env: childEnv,
    stdio: "inherit",
  });
  commandRunner(process.execPath, [prismaCli, "db", "seed"], {
    cwd: process.cwd(),
    env: childEnv,
    stdio: "inherit",
  });
}

const entryPath = process.argv[1] ? path.resolve(process.argv[1]) : null;
if (entryPath && import.meta.url === pathToFileURL(entryPath).href) {
  try {
    prepareE2eDatabase();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
