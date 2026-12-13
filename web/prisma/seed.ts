import path from "node:path";
import { pathToFileURL } from "node:url";
import { PrismaPg } from "@prisma/adapter-pg";
import { hash } from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";
import { validateDemoSeedEnvironment } from "./database-safety";

const seedUsers = [
  { id: "e2e-admin-user", name: "系统管理员", login: "admin", role: "ADMIN" },
  {
    id: "e2e-supervisor-user",
    name: "林悦",
    login: "supervisor",
    role: "SUPERVISOR",
  },
  { id: "e2e-member-user", name: "王明", login: "member", role: "MEMBER" },
] as const;

const teamName = "百奥赛图 SD 试用团队";
const developmentPassword = "ChangeMe123!";

const completionFixtures = {
  standard: {
    id: "e2e-member-completion",
    code: "E2E-MEMBER-COMPLETION",
    name: "成员完成确认项目",
    finalNodeId: "e2e-completion-final",
  },
  reducedMotion: {
    id: "e2e-member-completion-reduced",
    code: "E2E-MEMBER-REDUCED",
    name: "减少动态完成项目",
    finalNodeId: "e2e-completion-reduced-final",
  },
} as const;

export type CompletionFixtureName = keyof typeof completionFixtures;

export function createSeedClient(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error("DATABASE_URL is not set");
  const adapter = new PrismaPg({ connectionString });
  return new PrismaClient({ adapter });
}

type SeedNode = {
  id: string;
  name: string;
  sortOrder: number;
  status: "NOT_STARTED" | "IN_PROGRESS" | "BLOCKED" | "COMPLETED";
  plannedCompletedAt?: Date;
  actualCompletedAt?: Date;
  responsibleUserId?: string;
  responsibleParty?: string;
  requiresSdFollowUp?: boolean;
  contextOnly?: boolean;
};

async function resetE2eProject(db: PrismaClient, input: {
  id: string;
  code: string;
  name: string;
  customer: string;
  ownerId: string;
  teamId: string;
  sourceTemplateId: string;
  nodes: SeedNode[];
}) {
  await db.$transaction(async (transaction) => {
    await transaction.auditEvent.deleteMany({ where: { projectId: input.id } });
    await transaction.projectNode.deleteMany({ where: { projectId: input.id } });
    await transaction.project.upsert({
      where: { id: input.id },
      update: {
        code: input.code,
        name: input.name,
        customer: input.customer,
        description: "Playwright 可重复验收数据",
        status: "ACTIVE",
        version: 1,
        completedAt: null,
        ownerId: input.ownerId,
        teamId: input.teamId,
        sourceTemplateId: input.sourceTemplateId,
      },
      create: {
        id: input.id,
        code: input.code,
        name: input.name,
        customer: input.customer,
        description: "Playwright 可重复验收数据",
        ownerId: input.ownerId,
        teamId: input.teamId,
        sourceTemplateId: input.sourceTemplateId,
      },
    });
    await transaction.projectNode.createMany({
      data: input.nodes.map((node) => ({
        ...node,
        projectId: input.id,
        requiresSdFollowUp: node.requiresSdFollowUp ?? false,
        contextOnly: node.contextOnly ?? false,
      })),
    });
  });
}

export async function resetCompletionFixture(
  db: PrismaClient,
  fixtureName: CompletionFixtureName,
  env: NodeJS.ProcessEnv = process.env,
) {
  validateDemoSeedEnvironment(env);
  const fixture = completionFixtures[fixtureName];
  const [member, template] = await Promise.all([
    db.user.findUnique({ where: { login: "member" } }),
    db.nodeTemplate.findUnique({ where: { id: "e2e-standard-template" } }),
  ]);
  if (!member || !template || member.teamId !== template.teamId) {
    throw new Error("completion fixture prerequisites are not seeded");
  }

  await resetE2eProject(db, {
    id: fixture.id,
    code: fixture.code,
    name: fixture.name,
    customer: "远景医药",
    ownerId: member.id,
    teamId: member.teamId,
    sourceTemplateId: template.id,
    nodes: [
      {
        id: `${fixture.id}-completed`,
        name: "需求确认",
        sortOrder: 100,
        status: "COMPLETED",
        actualCompletedAt: new Date("2026-07-20T02:00:00.000Z"),
      },
      {
        id: fixture.finalNodeId,
        name: "SD 完成确认",
        sortOrder: 200,
        status: "IN_PROGRESS",
      },
    ],
  });
}

export async function seedDatabase(
  db: PrismaClient,
  env: NodeJS.ProcessEnv = process.env,
) {
  validateDemoSeedEnvironment(env);
  const existingSeedIdentities = await db.user.findMany({
    where: {
      OR: [
        { id: { in: seedUsers.map((user) => user.id) } },
        { login: { in: seedUsers.map((user) => user.login) } },
      ],
    },
    select: { id: true, login: true },
  });
  for (const existing of existingSeedIdentities) {
    const expectedByLogin = seedUsers.find(
      (fixture) => fixture.login === existing.login,
    );
    if (expectedByLogin && expectedByLogin.id !== existing.id) {
      throw new Error(
        `Refusing to overwrite non-fixture seed login: ${existing.login}`,
      );
    }
    const expectedById = seedUsers.find((fixture) => fixture.id === existing.id);
    if (expectedById && expectedById.login !== existing.login) {
      throw new Error(`Refusing to reuse seed fixture id: ${existing.id}`);
    }
  }

  const passwordHash = await hash(developmentPassword, 12);
  const team = await db.team.upsert({
    where: { id: "seed-team" },
    update: { name: teamName },
    create: { id: "seed-team", name: teamName },
  });

  // 默认部门：主管必须归属部门，成员的部门由其主管派生。
  const department = await db.department.upsert({
    where: { id: "seed-department-1" },
    update: { name: "SD 一部", teamId: team.id },
    create: { id: "seed-department-1", name: "SD 一部", teamId: team.id },
  });

  const users = await Promise.all(
    seedUsers.map((user) =>
      db.user.upsert({
        where: { id: user.id },
        update: {
          name: user.name,
          passwordHash,
          role: user.role,
          active: true,
          teamId: team.id,
          sessionVersion: { increment: 1 },
        },
        create: {
          ...user,
          passwordHash,
          teamId: team.id,
        },
      }),
    ),
  );
  const usersByLogin = Object.fromEntries(users.map((user) => [user.login, user]));
  const member = usersByLogin.member;
  if (!member) throw new Error("member seed user was not created");

  // 成员归属到主管，形成「主管 → 成员」的组织架构（供主管视图与团队树展示）。
  await db.user.update({
    where: { id: "e2e-member-user" },
    data: { managerId: "e2e-supervisor-user" },
  });

  // 成员归属到主管，形成组织架构（主管 → 成员），供主管视图与超管的团队树展示。
  await db.user.update({
    where: { id: "e2e-member-user" },
    data: { managerId: "e2e-supervisor-user" },
  });

  // 主管归属默认部门（成员的部门由其主管派生）。
  await db.user.update({
    where: { id: "e2e-supervisor-user" },
    data: { departmentId: department.id },
  });

  const template = await db.nodeTemplate.upsert({
    where: { id: "e2e-standard-template" },
    update: {
      name: "标准 SD 流程",
      teamId: team.id,
      ownerId: "e2e-supervisor-user",
      departmentId: null,
      visibility: "PRIVATE",
      forkedFromId: null,
    },
    create: {
      id: "e2e-standard-template",
      name: "标准 SD 流程",
      teamId: team.id,
      ownerId: "e2e-supervisor-user",
      departmentId: null,
      visibility: "PRIVATE",
      forkedFromId: null,
    },
  });
  await db.templateNode.deleteMany({ where: { templateId: template.id } });
  await db.templateNode.createMany({
    data: ["需求确认", "方案评审", "报价确认", "内部交接"].map(
      (name, index) => ({
        id: `e2e-template-node-${index + 1}`,
        templateId: template.id,
        name,
        sortOrder: (index + 1) * 100,
      }),
    ),
  });

  await resetE2eProject(db, {
    id: "e2e-member-timeline",
    code: "E2E-MEMBER-TIMELINE",
    name: "成员完整时间轴",
    customer: "启明生物",
    ownerId: member.id,
    teamId: team.id,
    sourceTemplateId: template.id,
    nodes: [
      {
        id: "e2e-member-node-1",
        name: "需求确认",
        sortOrder: 100,
        status: "COMPLETED",
        actualCompletedAt: new Date("2026-07-01T02:00:00.000Z"),
      },
      {
        id: "e2e-member-node-2",
        name: "方案评审",
        sortOrder: 200,
        status: "IN_PROGRESS",
        plannedCompletedAt: new Date("2020-01-01T00:00:00.000Z"),
      },
      {
        id: "e2e-member-node-3",
        name: "报价确认",
        sortOrder: 300,
        status: "NOT_STARTED",
        responsibleParty: "商务部",
        requiresSdFollowUp: true,
      },
      {
        id: "e2e-member-node-4",
        name: "内部交接",
        sortOrder: 400,
        status: "NOT_STARTED",
        contextOnly: true,
      },
      ...Array.from({ length: 8 }, (_, index) => ({
        id: `e2e-member-node-${index + 5}`,
        name: `后续跟进 ${index + 1}`,
        sortOrder: (index + 5) * 100,
        status: "NOT_STARTED" as const,
      })),
    ],
  });

  await resetE2eProject(db, {
    id: "e2e-member-blocked",
    code: "E2E-MEMBER-BLOCKED",
    name: "成员阻塞项目",
    customer: "华成制药",
    ownerId: member.id,
    teamId: team.id,
    sourceTemplateId: template.id,
    nodes: [
      {
        id: "e2e-blocked-node-1",
        name: "需求确认",
        sortOrder: 100,
        status: "BLOCKED",
      },
    ],
  });

  for (const fixtureName of Object.keys(
    completionFixtures,
  ) as CompletionFixtureName[]) {
    await resetCompletionFixture(db, fixtureName, env);
  }
}

async function runSeed() {
  const connectionString = validateDemoSeedEnvironment(process.env);
  const db = createSeedClient(connectionString);
  try {
    await seedDatabase(db);
  } finally {
    await db.$disconnect();
  }
}

const entryPath = process.argv[1] ? path.resolve(process.argv[1]) : null;
if (entryPath && import.meta.url === pathToFileURL(entryPath).href) {
  runSeed().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
