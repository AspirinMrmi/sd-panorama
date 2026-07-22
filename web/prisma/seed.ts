import { hash } from "bcryptjs";
import { db } from "../src/lib/db";

const seedUsers = [
  { name: "系统管理员", login: "admin", role: "ADMIN" },
  { name: "林悦", login: "supervisor", role: "SUPERVISOR" },
  { name: "王明", login: "member", role: "MEMBER" },
] as const;

const teamName = "百奥赛图 SD 试用团队";
const developmentPassword = "ChangeMe123!";

async function main() {
  const passwordHash = await hash(developmentPassword, 12);
  const team = await db.team.upsert({
    where: { id: "seed-team" },
    update: { name: teamName },
    create: { id: "seed-team", name: teamName },
  });

  await Promise.all(
    seedUsers.map((user) =>
      db.user.upsert({
        where: { login: user.login },
        update: {
          name: user.name,
          passwordHash,
          role: user.role,
          active: true,
          teamId: team.id,
        },
        create: {
          ...user,
          passwordHash,
          teamId: team.id,
        },
      }),
    ),
  );
}

main()
  .then(() => db.$disconnect())
  .catch(async (error: unknown) => {
    console.error(error);
    await db.$disconnect();
    process.exit(1);
  });
