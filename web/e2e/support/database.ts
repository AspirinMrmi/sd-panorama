import {
  createSeedClient,
  resetCompletionFixture,
  type CompletionFixtureName,
} from "../../prisma/seed";
import { validateE2eDatabaseReset } from "../prepare-database";

export async function resetCompletionFixtureForAttempt(
  fixtureName: CompletionFixtureName,
) {
  const connectionString = validateE2eDatabaseReset(process.env);

  const db = createSeedClient(connectionString);
  try {
    await resetCompletionFixture(db, fixtureName, {
      ...process.env,
      DATABASE_URL: connectionString,
    });
  } finally {
    await db.$disconnect();
  }
}
