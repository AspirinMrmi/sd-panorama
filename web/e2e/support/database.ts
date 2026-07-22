import {
  createSeedClient,
  resetCompletionFixture,
  type CompletionFixtureName,
} from "../../prisma/seed";

export async function resetCompletionFixtureForAttempt(
  fixtureName: CompletionFixtureName,
) {
  const connectionString = process.env.TEST_DATABASE_URL;
  if (!connectionString) {
    throw new Error("TEST_DATABASE_URL is required for completion E2E reset");
  }

  const db = createSeedClient(connectionString);
  try {
    await resetCompletionFixture(db, fixtureName);
  } finally {
    await db.$disconnect();
  }
}
