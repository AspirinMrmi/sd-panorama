import { execFileSync } from "node:child_process";
import path from "node:path";
import { pathToFileURL } from "node:url";
import nextEnv from "@next/env";
import { validateE2eDatabaseReset } from "../prisma/database-safety";

export { validateE2eDatabaseReset } from "../prisma/database-safety";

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
