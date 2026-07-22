import { execFileSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;

loadEnvConfig(process.cwd());

export function requireTestDatabaseUrl(
  env: NodeJS.ProcessEnv = process.env,
) {
  const value = env.TEST_DATABASE_URL?.trim();
  if (!value) {
    throw new Error(
      "TEST_DATABASE_URL is required for E2E database preparation",
    );
  }

  const url = new URL(value);
  if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") {
    throw new Error("TEST_DATABASE_URL must be a PostgreSQL connection URL");
  }
  return value;
}

export function prepareE2eDatabase() {
  const databaseUrl = requireTestDatabaseUrl();
  const prismaCli = path.resolve("node_modules/prisma/build/index.js");
  const childEnv: NodeJS.ProcessEnv = {
    ...process.env,
    NODE_ENV: "test",
    DATABASE_URL: databaseUrl,
  };

  execFileSync(process.execPath, [prismaCli, "migrate", "deploy"], {
    cwd: process.cwd(),
    env: childEnv,
    stdio: "inherit",
  });
  execFileSync(process.execPath, [prismaCli, "db", "seed"], {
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
