const allowedPostgresQueryParameters = new Set([
  "application_name",
  "connect_timeout",
  "schema",
  "sslmode",
]);

function validatePostgresQuery(url: URL, variableName: string) {
  const seenKeys = new Set<string>();
  for (const [rawKey, value] of url.searchParams) {
    const key = rawKey.toLowerCase();
    if (!allowedPostgresQueryParameters.has(key)) {
      throw new Error(`${variableName} query parameter "${key}" is not allowed`);
    }
    if (seenKeys.has(key)) {
      throw new Error(
        `${variableName} query parameter "${key}" must appear only once`,
      );
    }
    seenKeys.add(key);
    if (key === "schema" && value !== "public") {
      throw new Error(
        `${variableName} query parameter "schema" must equal "public"`,
      );
    }
  }
}

function rejectEncodedHostname(value: string, variableName: string) {
  const authorityStart = value.indexOf("://");
  if (authorityStart < 0) return;

  const remainder = value.slice(authorityStart + 3);
  const authorityEnd = remainder.search(/[/?#]/);
  const authority =
    authorityEnd < 0 ? remainder : remainder.slice(0, authorityEnd);
  const hostAndPort = authority.slice(authority.lastIndexOf("@") + 1);
  let rawHostname = hostAndPort;

  if (hostAndPort.startsWith("[")) {
    const closingBracket = hostAndPort.indexOf("]");
    rawHostname =
      closingBracket < 0
        ? hostAndPort
        : hostAndPort.slice(1, closingBracket);
  } else {
    const portSeparator = hostAndPort.lastIndexOf(":");
    if (portSeparator >= 0) rawHostname = hostAndPort.slice(0, portSeparator);
  }

  if (rawHostname.includes("%")) {
    throw new Error(
      `${variableName} hostname must not contain percent-encoding`,
    );
  }
}

function parsePostgresUrl(value: string, variableName: string) {
  rejectEncodedHostname(value, variableName);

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
  return `${normalizeHostname(url.hostname)}:${url.port || "5432"}/${databaseName}`;
}

function assertDifferentApplicationDatabase(
  target: { url: URL; databaseName: string },
  applicationValue: string | undefined,
  message: string,
) {
  if (!applicationValue) return;
  const applicationDatabase = parsePostgresUrl(
    applicationValue,
    "APPLICATION_DATABASE_URL or DATABASE_URL",
  );
  if (
    databaseIdentity(target.url, target.databaseName) ===
    databaseIdentity(applicationDatabase.url, applicationDatabase.databaseName)
  ) {
    throw new Error(message);
  }
}

export function validateE2eDatabaseReset(
  env: NodeJS.ProcessEnv = process.env,
) {
  if (env.E2E_ALLOW_DATABASE_RESET !== "true") {
    throw new Error("E2E_ALLOW_DATABASE_RESET=true is required");
  }
  if (env.SEED_DEMO_DATA !== "true") {
    throw new Error("SEED_DEMO_DATA=true is required");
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

  assertDifferentApplicationDatabase(
    testDatabase,
    env.APPLICATION_DATABASE_URL?.trim() || env.DATABASE_URL?.trim(),
    "TEST_DATABASE_URL must not target the application database",
  );
  return value;
}

export function validateDemoSeedEnvironment(
  env: NodeJS.ProcessEnv = process.env,
) {
  if (env.SEED_DEMO_DATA !== "true") {
    throw new Error("SEED_DEMO_DATA=true is required");
  }

  const value = env.DATABASE_URL?.trim();
  if (!value) throw new Error("DATABASE_URL is required for demo seed");
  const seedDatabase = parsePostgresUrl(value, "DATABASE_URL");
  const isTest = seedDatabase.databaseName.endsWith("_test");
  const isDemo = seedDatabase.databaseName.endsWith("_demo");
  if (!isTest && !isDemo) {
    throw new Error("DATABASE_URL database name must end with _test or _demo");
  }
  if (isTest && env.E2E_ALLOW_DATABASE_RESET !== "true") {
    throw new Error("E2E_ALLOW_DATABASE_RESET=true is required for _test seed");
  }

  assertDifferentApplicationDatabase(
    seedDatabase,
    env.APPLICATION_DATABASE_URL?.trim(),
    "DATABASE_URL must not target APPLICATION_DATABASE_URL",
  );
  return value;
}
