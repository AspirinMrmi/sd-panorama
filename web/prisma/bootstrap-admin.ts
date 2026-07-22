import path from "node:path";
import { pathToFileURL } from "node:url";
import { PrismaPg } from "@prisma/adapter-pg";
import { hash } from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";

type BootstrapEnvironment = NodeJS.ProcessEnv;

function requiredValue(env: BootstrapEnvironment, name: string) {
  const value = env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
}

function bootstrapInput(env: BootstrapEnvironment) {
  const login = requiredValue(env, "BOOTSTRAP_ADMIN_LOGIN");
  const name = requiredValue(env, "BOOTSTRAP_ADMIN_NAME");
  const password = requiredValue(env, "BOOTSTRAP_ADMIN_PASSWORD");

  if (!/^[A-Za-z0-9._-]{3,50}$/.test(login)) {
    throw new Error("BOOTSTRAP_ADMIN_LOGIN has an invalid format");
  }
  if (name.length > 100) {
    throw new Error("BOOTSTRAP_ADMIN_NAME must be at most 100 characters");
  }
  if (
    password.length < 14 ||
    password.length > 100 ||
    !/[a-z]/.test(password) ||
    !/[A-Z]/.test(password) ||
    !/[0-9]/.test(password) ||
    !/[^A-Za-z0-9\s]/.test(password) ||
    /\s/.test(password)
  ) {
    throw new Error("BOOTSTRAP_ADMIN_PASSWORD must be strong");
  }

  return { login, name, password };
}

export async function bootstrapAdmin(
  db: PrismaClient,
  env: BootstrapEnvironment = process.env,
) {
  const input = bootstrapInput(env);

  return db.$transaction(
    async (transaction) => {
      const existingLogin = await transaction.user.findUnique({
        where: { login: input.login },
        select: { id: true },
      });
      if (existingLogin) {
        return { status: "existing-login" as const, userId: existingLogin.id };
      }

      const activeAdmin = await transaction.user.findFirst({
        where: { role: "ADMIN", active: true },
        select: { id: true },
      });
      if (activeAdmin) {
        return {
          status: "active-admin-exists" as const,
          userId: activeAdmin.id,
        };
      }

      const team =
        (await transaction.team.findFirst({
          orderBy: { createdAt: "asc" },
          select: { id: true },
        })) ??
        (await transaction.team.create({
          data: {
            name: env.BOOTSTRAP_ADMIN_TEAM_NAME?.trim() || "默认团队",
          },
          select: { id: true },
        }));
      const user = await transaction.user.create({
        data: {
          login: input.login,
          name: input.name,
          passwordHash: await hash(input.password, 12),
          role: "ADMIN",
          active: true,
          teamId: team.id,
        },
        select: { id: true },
      });

      return { status: "created" as const, userId: user.id };
    },
    { isolationLevel: "Serializable" },
  );
}

async function runBootstrapAdmin() {
  const connectionString = requiredValue(process.env, "DATABASE_URL");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    const result = await bootstrapAdmin(db);
    console.log(`bootstrap-admin: ${result.status}`);
  } finally {
    await db.$disconnect();
  }
}

const entryPath = process.argv[1] ? path.resolve(process.argv[1]) : null;
if (entryPath && import.meta.url === pathToFileURL(entryPath).href) {
  runBootstrapAdmin().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
