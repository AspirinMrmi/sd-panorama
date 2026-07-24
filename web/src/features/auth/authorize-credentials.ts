import { compare } from "bcryptjs";
import { z } from "zod";
import {
  loginPasswordSchema,
  loginSchema,
} from "@/features/team/user-schemas";

const credentialsSchema = z.object({
  login: loginSchema,
  password: loginPasswordSchema,
});

export async function authorizeCredentials(credentials: unknown) {
  const parsed = credentialsSchema.safeParse(credentials);
  if (!parsed.success) return null;

  const { db } = await import("@/lib/db");
  const user = await db.user.findUnique({
    where: { login: parsed.data.login },
    select: {
      id: true,
      name: true,
      passwordHash: true,
      active: true,
      sessionVersion: true,
      deletedAt: true,
    },
  });

  if (!user?.active || user.deletedAt) return null;
  if (!(await compare(parsed.data.password, user.passwordHash))) return null;

  return {
    id: user.id,
    name: user.name,
    sessionVersion: user.sessionVersion,
  };
}
