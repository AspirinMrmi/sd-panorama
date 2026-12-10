import nextEnv from "@next/env";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { resetDemoDatabase } from "./demo-seed-data";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required");
  }

  const ifEmpty = process.argv.includes("--if-empty");
  const adapter = new PrismaPg({ connectionString });
  const db = new PrismaClient({ adapter });

  try {
    const result = await resetDemoDatabase(db, { ifEmpty });
    console.log(
      result.seeded
        ? "[demo-seed] Demo data initialized."
        : "[demo-seed] Demo database already populated; skipped.",
    );
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error("[demo-seed] Failed:", error);
  process.exit(1);
});
