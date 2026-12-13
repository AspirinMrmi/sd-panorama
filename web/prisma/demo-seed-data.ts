import { hash } from "bcryptjs";
import type { Prisma, PrismaClient } from "../src/generated/prisma/client";
import { validateDemoSeedEnvironment } from "./database-safety";

export const DEMO_TEAM_ID = "demo-team";
export const DEMO_SEED_PASSWORD = "DemoUser123!";

const MS_PER_DAY = 86_400_000;

function formatShanghaiYmd(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function addDaysYmd(ymd: string, delta: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  const year = String(dt.getUTCFullYear()).padStart(4, "0");
  const month = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const day = String(dt.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getMondayOfWeekYmd(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const offset = (dt.getUTCDay() + 6) % 7;
  return addDaysYmd(ymd, -offset);
}

function ymdToUtcMidday(ymd: string): Date {
  return new Date(`${ymd}T12:00:00.000Z`);
}

function buildNodes(
  specs: Array<{
    id: string;
    name: string;
    status: "NOT_STARTED" | "IN_PROGRESS" | "BLOCKED" | "COMPLETED";
    responsibleUserId?: string | null;
    responsibleParty?: string | null;
    requiresSdFollowUp?: boolean;
    contextOnly?: boolean;
    plannedYmd?: string | null;
    actualYmd?: string | null;
  }>,
) {
  return specs.map((spec, index) => ({
    id: spec.id,
    name: spec.name,
    sortOrder: (index + 1) * 100,
    status: spec.status,
    responsibleUserId: spec.responsibleUserId ?? null,
    responsibleParty: spec.responsibleParty ?? null,
    requiresSdFollowUp: spec.requiresSdFollowUp ?? false,
    contextOnly: spec.contextOnly ?? false,
    plannedCompletedAt: spec.plannedYmd ? ymdToUtcMidday(spec.plannedYmd) : null,
    actualCompletedAt: spec.actualYmd ? ymdToUtcMidday(spec.actualYmd) : null,
  }));
}

/**
 * Reset or initialize the dedicated demo database (`*_demo` or `*_test` only).
 * Always validates `SEED_DEMO_DATA=true` and safe database naming before deleting rows.
 */
export async function resetDemoDatabase(
  db: PrismaClient,
  options: { ifEmpty?: boolean; now?: Date } = {},
): Promise<{ seeded: boolean }> {
  validateDemoSeedEnvironment();

  if (options.ifEmpty) {
    const existing = await db.team.findUnique({
      where: { id: DEMO_TEAM_ID },
      select: { id: true },
    });
    if (existing) return { seeded: false };
  }

  const now = options.now ?? new Date();
  const todayYmd = formatShanghaiYmd(now);
  const anchorMonday = getMondayOfWeekYmd(`${todayYmd.slice(0, 7)}-01`);
  const passwordHash = await hash(DEMO_SEED_PASSWORD, 10);

  await db.$transaction(
    async (tx) => {
      await tx.auditEvent.deleteMany();
      await tx.todoItem.deleteMany();
      await tx.projectTimeline.deleteMany();
      await tx.projectNode.deleteMany();
      await tx.project.deleteMany();
      await tx.templateNode.deleteMany();
      await tx.nodeTemplate.updateMany({ data: { forkedFromId: null } });
      await tx.nodeTemplate.deleteMany();
      await tx.bookmark.deleteMany();
      await tx.bookmarkCategory.deleteMany();
      await tx.user.updateMany({
        data: { managerId: null, departmentId: null },
      });
      await tx.user.deleteMany();
      await tx.department.deleteMany();
      await tx.team.deleteMany();

      await tx.team.create({
        data: {
          id: DEMO_TEAM_ID,
          name: "百奥赛图 SD 体验工作台",
          timezone: "Asia/Shanghai",
        },
      });

      await tx.department.createMany({
        data: [
          { id: "demo-dept-1", name: "药理药效一部", teamId: DEMO_TEAM_ID },
          { id: "demo-dept-2", name: "安评毒理二部", teamId: DEMO_TEAM_ID },
        ],
      });

      await tx.user.createMany({
        data: [
          {
            id: "demo-admin-1",
            name: "周明",
            login: "demo-admin",
            passwordHash,
            avatar: "male-07",
            role: "ADMIN",
            active: true,
            sortOrder: 0,
            teamId: DEMO_TEAM_ID,
          },
          {
            id: "demo-supervisor-1",
            name: "林悦",
            login: "demo-supervisor",
            passwordHash,
            avatar: "female-01",
            role: "SUPERVISOR",
            active: true,
            sortOrder: 1,
            teamId: DEMO_TEAM_ID,
            departmentId: "demo-dept-1",
          },
          {
            id: "demo-supervisor-2",
            name: "陆航",
            login: "demo-supervisor-2",
            passwordHash,
            avatar: "male-03",
            role: "SUPERVISOR",
            active: true,
            sortOrder: 2,
            teamId: DEMO_TEAM_ID,
            departmentId: "demo-dept-2",
          },
          {
            id: "demo-member-1",
            name: "陈序",
            login: "demo-member",
            passwordHash,
            avatar: "male-01",
            role: "MEMBER",
            active: true,
            sortOrder: 3,
            teamId: DEMO_TEAM_ID,
            managerId: "demo-supervisor-1",
          },
          {
            id: "demo-member-2",
            name: "苏晴",
            login: "demo-member-2",
            passwordHash,
            avatar: "female-02",
            role: "MEMBER",
            active: true,
            sortOrder: 4,
            teamId: DEMO_TEAM_ID,
            managerId: "demo-supervisor-1",
          },
          {
            id: "demo-member-3",
            name: "沈澈",
            login: "demo-member-3",
            passwordHash,
            avatar: "male-06",
            role: "MEMBER",
            active: true,
            sortOrder: 5,
            teamId: DEMO_TEAM_ID,
            managerId: "demo-supervisor-2",
          },
        ],
      });

      await tx.nodeTemplate.create({
        data: {
          id: "demo-tpl-team",
          name: "标准 SD 全流程",
          description: "管理员个人维护的标准立项与交付节点模板",
          teamId: DEMO_TEAM_ID,
          ownerId: "demo-admin-1",
          departmentId: null,
          visibility: "PRIVATE",
          forkedFromId: null,
          nodes: {
            create: [
              "需求确认",
              "方案评审",
              "报价确认",
              "动物准备",
              "实验执行",
              "报告交付",
            ].map((name, index) => ({
              id: `demo-tpl-team-node-${index + 1}`,
              name,
              sortOrder: (index + 1) * 100,
            })),
          },
        },
      });

      await tx.nodeTemplate.create({
        data: {
          id: "demo-tpl-dept1",
          name: "肿瘤药效 CDX 标准流程",
          description: "常用瘤体接种与分组给药个人节点模板",
          teamId: DEMO_TEAM_ID,
          ownerId: "demo-supervisor-1",
          departmentId: null,
          visibility: "PRIVATE",
          forkedFromId: null,
          nodes: {
            create: [
              "细胞扩增",
              "皮下接种",
              "随机分组",
              "给药与测瘤",
              "终点取材报告",
            ].map((name, index) => ({
              id: `demo-tpl-dept1-node-${index + 1}`,
              name,
              sortOrder: (index + 1) * 100,
            })),
          },
        },
      });

      await tx.nodeTemplate.create({
        data: {
          id: "demo-tpl-dept2",
          name: "毒理预实验快速流程",
          description: "MTD 单次/多次耐受试验个人节点模板",
          teamId: DEMO_TEAM_ID,
          ownerId: "demo-supervisor-2",
          departmentId: null,
          visibility: "PRIVATE",
          forkedFromId: null,
          nodes: {
            create: ["制剂配制", "耐受给药", "临床观察", "数据总结"].map(
              (name, index) => ({
                id: `demo-tpl-dept2-node-${index + 1}`,
                name,
                sortOrder: (index + 1) * 100,
              }),
            ),
          },
        },
      });

      await tx.nodeTemplate.create({
        data: {
          id: "demo-tpl-fork-member",
          name: "肿瘤药效（陈序精简版）",
          description: "个人节点模板：仅保留核心节点，新建项目时直接选用",
          teamId: DEMO_TEAM_ID,
          ownerId: "demo-member-1",
          departmentId: null,
          visibility: "PRIVATE",
          forkedFromId: null,
          nodes: {
            create: [
              "细胞接种",
              "随机分组",
              "周期测瘤",
              "终末取材",
            ].map((name, index) => ({
              id: `demo-tpl-fork-node-${index + 1}`,
              name,
              sortOrder: (index + 1) * 100,
            })),
          },
        },
      });

      const day0Supervisor = addDaysYmd(todayYmd, 2);
      const day0Member = todayYmd;

      await tx.project.create({
        data: {
          id: "demo-proj-1",
          code: "BCT-26108",
          name: "双抗肿瘤药效研究",
          customer: "启明生物",
          description: "MC38 结直肠癌人源化小鼠药效评价（含 PD-1 对照组）",
          status: "ACTIVE",
          ownerId: "demo-supervisor-1",
          teamId: DEMO_TEAM_ID,
          sourceTemplateId: "demo-tpl-team",
          nodes: {
            create: buildNodes([
              {
                id: "demo-proj-1-n1",
                name: "需求确认",
                status: "COMPLETED",
                responsibleUserId: "demo-supervisor-1",
                plannedYmd: addDaysYmd(todayYmd, -8),
                actualYmd: addDaysYmd(todayYmd, -8),
              },
              {
                id: "demo-proj-1-n2",
                name: "方案评审",
                status: "COMPLETED",
                responsibleUserId: "demo-member-1",
                plannedYmd: addDaysYmd(todayYmd, -4),
                actualYmd: addDaysYmd(todayYmd, -3),
              },
              {
                id: "demo-proj-1-n3",
                name: "报价确认",
                status: "IN_PROGRESS",
                responsibleUserId: "demo-supervisor-1",
                requiresSdFollowUp: true,
                plannedYmd: addDaysYmd(todayYmd, 3),
              },
              {
                id: "demo-proj-1-n4",
                name: "动物准备",
                status: "NOT_STARTED",
                responsibleParty: "实验动物中心",
                plannedYmd: addDaysYmd(todayYmd, 7),
              },
              {
                id: "demo-proj-1-n5",
                name: "实验执行",
                status: "NOT_STARTED",
                responsibleUserId: "demo-member-1",
                plannedYmd: addDaysYmd(todayYmd, 14),
              },
              {
                id: "demo-proj-1-n6",
                name: "报告交付",
                status: "NOT_STARTED",
                contextOnly: true,
                plannedYmd: addDaysYmd(todayYmd, 24),
              },
            ]),
          },
          timeline: {
            create: {
              id: "demo-tl-1",
              anchorWeekIdx: 0,
              anchorDayIdx: 0,
              anchorDate: anchorMonday,
              fillMode: "forward",
              weeksCount: 6,
              rowsPerWeek: 2,
              day0Date: day0Supervisor,
              dateFormat: "dash",
              rowMeta: {
                "0-0": { group: "准备阶段", note: "完成细胞扩增与检疫" },
                "0-1": { group: "给药准备", note: "核对分组称重方案" },
                "1-0": { group: "给药期", note: "BIW 尾静脉给药 + 测瘤" },
              } as Prisma.InputJsonValue,
            },
          },
        },
      });

      await tx.project.create({
        data: {
          id: "demo-proj-2",
          code: "BCT-26115",
          name: "PD-1/VEGF 联用评价",
          customer: "华创医药",
          description: "联合给药协同药效与免疫浸润分析，关注阻塞与逾期预警演示",
          status: "ACTIVE",
          ownerId: "demo-supervisor-1",
          teamId: DEMO_TEAM_ID,
          sourceTemplateId: "demo-tpl-dept1",
          nodes: {
            create: buildNodes([
              {
                id: "demo-proj-2-n1",
                name: "细胞扩增",
                status: "COMPLETED",
                responsibleUserId: "demo-supervisor-1",
                plannedYmd: addDaysYmd(todayYmd, -6),
                actualYmd: addDaysYmd(todayYmd, -6),
              },
              {
                id: "demo-proj-2-n2",
                name: "皮下接种",
                status: "IN_PROGRESS",
                responsibleUserId: "demo-member-2",
                plannedYmd: addDaysYmd(todayYmd, -2),
              },
              {
                id: "demo-proj-2-n3",
                name: "随机分组",
                status: "BLOCKED",
                responsibleParty: "制剂供给方",
                requiresSdFollowUp: true,
                plannedYmd: addDaysYmd(todayYmd, 2),
              },
              {
                id: "demo-proj-2-n4",
                name: "给药与测瘤",
                status: "NOT_STARTED",
                plannedYmd: addDaysYmd(todayYmd, 10),
              },
              {
                id: "demo-proj-2-n5",
                name: "终点取材报告",
                status: "NOT_STARTED",
                plannedYmd: addDaysYmd(todayYmd, 18),
              },
            ]),
          },
          timeline: {
            create: {
              id: "demo-tl-2",
              anchorWeekIdx: 0,
              anchorDayIdx: 0,
              anchorDate: anchorMonday,
              fillMode: "forward",
              weeksCount: 6,
              rowsPerWeek: 2,
              day0Date: addDaysYmd(todayYmd, 4),
              dateFormat: "dash",
              rowMeta: {
                "0-0": { group: "肿瘤接种", note: "等待供试品 CoA" },
              } as Prisma.InputJsonValue,
            },
          },
        },
      });

      await tx.project.create({
        data: {
          id: "demo-proj-3",
          code: "SD-26092",
          name: "ADC 体内药代筛选",
          customer: "星辰生命",
          description: "荷瘤鼠单次给药 PK 采样，临近收官交付",
          status: "ACTIVE",
          ownerId: "demo-supervisor-1",
          teamId: DEMO_TEAM_ID,
          sourceTemplateId: "demo-tpl-dept1",
          nodes: {
            create: buildNodes([
              {
                id: "demo-proj-3-n1",
                name: "细胞扩增",
                status: "COMPLETED",
                actualYmd: addDaysYmd(todayYmd, -12),
              },
              {
                id: "demo-proj-3-n2",
                name: "皮下接种",
                status: "COMPLETED",
                actualYmd: addDaysYmd(todayYmd, -9),
              },
              {
                id: "demo-proj-3-n3",
                name: "随机分组",
                status: "COMPLETED",
                actualYmd: addDaysYmd(todayYmd, -5),
              },
              {
                id: "demo-proj-3-n4",
                name: "给药与测瘤",
                status: "COMPLETED",
                actualYmd: addDaysYmd(todayYmd, -2),
              },
              {
                id: "demo-proj-3-n5",
                name: "终点取材报告",
                status: "IN_PROGRESS",
                responsibleUserId: "demo-supervisor-1",
                plannedYmd: addDaysYmd(todayYmd, 1),
              },
            ]),
          },
        },
      });

      await tx.project.create({
        data: {
          id: "demo-proj-4",
          code: "BCT-26120",
          name: "CAR-T 体内药效验证",
          customer: "诺诚健华",
          description: "Nalm-6 血液瘤生物发光活体成像追踪",
          status: "ACTIVE",
          ownerId: "demo-member-1",
          teamId: DEMO_TEAM_ID,
          sourceTemplateId: "demo-tpl-fork-member",
          nodes: {
            create: buildNodes([
              {
                id: "demo-proj-4-n1",
                name: "细胞接种",
                status: "COMPLETED",
                responsibleUserId: "demo-member-1",
                plannedYmd: addDaysYmd(todayYmd, -5),
                actualYmd: addDaysYmd(todayYmd, -5),
              },
              {
                id: "demo-proj-4-n2",
                name: "随机分组",
                status: "IN_PROGRESS",
                responsibleUserId: "demo-member-1",
                plannedYmd: addDaysYmd(todayYmd, 1),
              },
              {
                id: "demo-proj-4-n3",
                name: "周期测瘤",
                status: "BLOCKED",
                responsibleUserId: "demo-member-1",
                requiresSdFollowUp: true,
                plannedYmd: addDaysYmd(todayYmd, 5),
              },
              {
                id: "demo-proj-4-n4",
                name: "终末取材",
                status: "NOT_STARTED",
                plannedYmd: addDaysYmd(todayYmd, 14),
              },
            ]),
          },
          timeline: {
            create: {
              id: "demo-tl-4",
              anchorWeekIdx: 0,
              anchorDayIdx: 0,
              anchorDate: anchorMonday,
              fillMode: "forward",
              weeksCount: 6,
              rowsPerWeek: 2,
              day0Date: day0Member,
              dateFormat: "dash",
              rowMeta: {
                "0-0": { group: "成像分组", note: "荧光素酶底物提前解冻" },
                "0-1": { group: "血样复核", note: "外周血 FACS 监测" },
              } as Prisma.InputJsonValue,
            },
          },
        },
      });

      await tx.project.create({
        data: {
          id: "demo-proj-5",
          code: "SD-26133",
          name: "自免关节炎模型评价",
          customer: "恒瑞探索",
          description: "CIA 诱导模型足爪厚度评分与病理切片送检",
          status: "ACTIVE",
          ownerId: "demo-member-1",
          teamId: DEMO_TEAM_ID,
          sourceTemplateId: "demo-tpl-team",
          nodes: {
            create: buildNodes([
              {
                id: "demo-proj-5-n1",
                name: "需求确认",
                status: "COMPLETED",
                responsibleUserId: "demo-member-1",
                actualYmd: addDaysYmd(todayYmd, -4),
              },
              {
                id: "demo-proj-5-n2",
                name: "方案评审",
                status: "IN_PROGRESS",
                responsibleUserId: "demo-member-1",
                plannedYmd: addDaysYmd(todayYmd, 4),
              },
              {
                id: "demo-proj-5-n3",
                name: "动物准备",
                status: "NOT_STARTED",
                plannedYmd: addDaysYmd(todayYmd, 9),
              },
              {
                id: "demo-proj-5-n4",
                name: "实验执行",
                status: "NOT_STARTED",
                plannedYmd: addDaysYmd(todayYmd, 16),
              },
            ]),
          },
        },
      });

      await tx.project.create({
        data: {
          id: "demo-proj-6",
          code: "BCT-26127",
          name: "小分子激酶抑制剂药效",
          customer: "百济探索",
          description: "口服灌胃剂量梯度耐受与抑瘤曲线",
          status: "ACTIVE",
          ownerId: "demo-member-2",
          teamId: DEMO_TEAM_ID,
          sourceTemplateId: "demo-tpl-dept1",
          nodes: {
            create: buildNodes([
              {
                id: "demo-proj-6-n1",
                name: "细胞扩增",
                status: "COMPLETED",
                responsibleUserId: "demo-member-2",
                actualYmd: addDaysYmd(todayYmd, -7),
              },
              {
                id: "demo-proj-6-n2",
                name: "皮下接种",
                status: "IN_PROGRESS",
                responsibleUserId: "demo-member-2",
                plannedYmd: addDaysYmd(todayYmd, -3),
              },
              {
                id: "demo-proj-6-n3",
                name: "随机分组",
                status: "NOT_STARTED",
                plannedYmd: addDaysYmd(todayYmd, 5),
              },
            ]),
          },
        },
      });

      await tx.project.create({
        data: {
          id: "demo-proj-done-1",
          code: "BCT-26041",
          name: "人源化小鼠预实验",
          customer: "睿智生物",
          description: "靶点人源化品系免疫重建比例预实验验证",
          status: "COMPLETED",
          ownerId: "demo-supervisor-1",
          teamId: DEMO_TEAM_ID,
          sourceTemplateId: "demo-tpl-team",
          completedAt: new Date(now.getTime() - 5 * MS_PER_DAY),
          nodes: {
            create: buildNodes([
              {
                id: "demo-proj-done-1-n1",
                name: "需求确认",
                status: "COMPLETED",
                actualYmd: addDaysYmd(todayYmd, -20),
              },
              {
                id: "demo-proj-done-1-n2",
                name: "实验执行",
                status: "COMPLETED",
                actualYmd: addDaysYmd(todayYmd, -10),
              },
              {
                id: "demo-proj-done-1-n3",
                name: "报告交付",
                status: "COMPLETED",
                actualYmd: addDaysYmd(todayYmd, -5),
              },
            ]),
          },
        },
      });

      await tx.project.create({
        data: {
          id: "demo-proj-done-2",
          code: "SD-26058",
          name: "抗体亲和力体内验证",
          customer: "先声药业",
          description: "候选分子高/低剂量组对比验证结题归档",
          status: "COMPLETED",
          ownerId: "demo-member-1",
          teamId: DEMO_TEAM_ID,
          sourceTemplateId: "demo-tpl-dept1",
          completedAt: new Date(now.getTime() - 9 * MS_PER_DAY),
          nodes: {
            create: buildNodes([
              {
                id: "demo-proj-done-2-n1",
                name: "方案评审",
                status: "COMPLETED",
                actualYmd: addDaysYmd(todayYmd, -18),
              },
              {
                id: "demo-proj-done-2-n2",
                name: "终点取材报告",
                status: "COMPLETED",
                actualYmd: addDaysYmd(todayYmd, -9),
              },
            ]),
          },
        },
      });

      await tx.todoItem.createMany({
        data: [
          {
            id: "demo-todo-sup-1",
            teamId: DEMO_TEAM_ID,
            ownerId: "demo-supervisor-1",
            title: "加急 确认双抗研究首次尾静脉给药剂量",
            titleRuns: [
              { text: "加急 ", bold: true, color: "red" },
              { text: "确认双抗研究首次尾静脉给药剂量" },
            ] as Prisma.InputJsonValue,
            notes: "需同步 SD 成员陈序确认对照药批号",
            status: "IN_PROGRESS",
            priority: "HIGH",
            dueDate: day0Supervisor,
            projectId: "demo-proj-1",
            timelineRow: 0,
            sortOrder: 100,
          },
          {
            id: "demo-todo-sup-2",
            teamId: DEMO_TEAM_ID,
            ownerId: "demo-supervisor-1",
            title: "同步启明生物报价补充说明",
            titleRuns: [
              { text: "同步启明生物报价补充说明", bg: "yellow" },
            ] as Prisma.InputJsonValue,
            status: "IN_PROGRESS",
            priority: "MEDIUM",
            dueDate: day0Supervisor,
            projectId: "demo-proj-1",
            timelineRow: 0,
            sortOrder: 200,
          },
          {
            id: "demo-todo-sup-3",
            teamId: DEMO_TEAM_ID,
            ownerId: "demo-supervisor-1",
            title: "复核称重与随机分组 Excel 表",
            status: "IN_PROGRESS",
            priority: "MEDIUM",
            dueDate: addDaysYmd(todayYmd, 3),
            projectId: "demo-proj-1",
            timelineRow: 1,
            sortOrder: 300,
          },
          {
            id: "demo-todo-sup-4",
            teamId: DEMO_TEAM_ID,
            ownerId: "demo-supervisor-1",
            title: "催办华创医药供试品 CoA 与冻干说明",
            status: "IN_PROGRESS",
            priority: "HIGH",
            dueDate: todayYmd,
            projectId: "demo-proj-2",
            timelineRow: 0,
            sortOrder: 400,
          },
          {
            id: "demo-todo-sup-5",
            teamId: DEMO_TEAM_ID,
            ownerId: "demo-supervisor-1",
            title: "审阅本周部门项目风险周报",
            status: "COMPLETED",
            priority: "LOW",
            dueDate: todayYmd,
            completedAt: now,
            sortOrder: 500,
          },
          {
            id: "demo-todo-mem-1",
            teamId: DEMO_TEAM_ID,
            ownerId: "demo-member-1",
            title: "重点 首次活体成像采集与分组登记",
            titleRuns: [
              { text: "重点 ", bold: true, color: "blue" },
              { text: "首次活体成像采集与分组登记" },
            ] as Prisma.InputJsonValue,
            status: "IN_PROGRESS",
            priority: "HIGH",
            dueDate: day0Member,
            projectId: "demo-proj-4",
            timelineRow: 0,
            sortOrder: 100,
          },
          {
            id: "demo-todo-mem-2",
            teamId: DEMO_TEAM_ID,
            ownerId: "demo-member-1",
            title: "检查小鼠外周血 FACS 抗体库存",
            status: "IN_PROGRESS",
            priority: "MEDIUM",
            dueDate: day0Member,
            projectId: "demo-proj-4",
            timelineRow: 0,
            sortOrder: 200,
          },
          {
            id: "demo-todo-mem-3",
            teamId: DEMO_TEAM_ID,
            ownerId: "demo-member-1",
            title: "核对荧光素酶底物配制浓度",
            status: "IN_PROGRESS",
            priority: "MEDIUM",
            dueDate: addDaysYmd(todayYmd, 1),
            projectId: "demo-proj-4",
            timelineRow: 1,
            sortOrder: 300,
          },
          {
            id: "demo-todo-mem-4",
            teamId: DEMO_TEAM_ID,
            ownerId: "demo-member-1",
            title: "提交自免关节炎模型动物订购申请",
            status: "IN_PROGRESS",
            priority: "LOW",
            dueDate: addDaysYmd(todayYmd, 2),
            sortOrder: 400,
          },
          {
            id: "demo-todo-mem-5",
            teamId: DEMO_TEAM_ID,
            ownerId: "demo-member-1",
            title: "归档抗体亲和力项目原始数据",
            status: "COMPLETED",
            priority: "LOW",
            dueDate: todayYmd,
            completedAt: now,
            sortOrder: 500,
          },
        ],
      });

      await tx.auditEvent.createMany({
        data: [
          {
            id: "demo-audit-1",
            actorId: "demo-supervisor-1",
            projectId: "demo-proj-1",
            projectNodeId: "demo-proj-1-n1",
            action: "NODE_COMPLETED",
            beforeValue: { status: "IN_PROGRESS" } as Prisma.InputJsonValue,
            afterValue: { status: "COMPLETED" } as Prisma.InputJsonValue,
          },
          {
            id: "demo-audit-2",
            actorId: "demo-member-1",
            projectId: "demo-proj-1",
            projectNodeId: "demo-proj-1-n2",
            action: "NODE_COMPLETED",
            beforeValue: { status: "IN_PROGRESS" } as Prisma.InputJsonValue,
            afterValue: { status: "COMPLETED" } as Prisma.InputJsonValue,
          },
          {
            id: "demo-audit-3",
            actorId: "demo-supervisor-1",
            projectId: "demo-proj-2",
            projectNodeId: "demo-proj-2-n3",
            action: "NODE_BLOCKED",
            beforeValue: { status: "IN_PROGRESS" } as Prisma.InputJsonValue,
            afterValue: { status: "BLOCKED" } as Prisma.InputJsonValue,
          },
          {
            id: "demo-audit-4",
            actorId: "demo-member-1",
            projectId: "demo-proj-4",
            projectNodeId: "demo-proj-4-n3",
            action: "NODE_BLOCKED",
            beforeValue: { status: "IN_PROGRESS" } as Prisma.InputJsonValue,
            afterValue: { status: "BLOCKED" } as Prisma.InputJsonValue,
          },
        ],
      });

      await tx.bookmarkCategory.createMany({
        data: [
          {
            id: "demo-bm-cat-1",
            teamId: DEMO_TEAM_ID,
            name: "常用科研与文献工具",
            sortOrder: 0,
          },
          {
            id: "demo-bm-cat-2",
            teamId: DEMO_TEAM_ID,
            name: "临床前参考资料",
            sortOrder: 1,
          },
        ],
      });

      await tx.bookmark.createMany({
        data: [
          {
            id: "demo-bm-1",
            teamId: DEMO_TEAM_ID,
            categoryId: "demo-bm-cat-1",
            name: "PubMed 文献检索",
            url: "https://pubmed.ncbi.nlm.nih.gov/",
            description: "生物医学期刊文献与摘要检索平台",
            sortOrder: 0,
          },
          {
            id: "demo-bm-2",
            teamId: DEMO_TEAM_ID,
            categoryId: "demo-bm-cat-1",
            name: "ClinicalTrials.gov",
            url: "https://clinicaltrials.gov/",
            description: "全球临床试验注册信息与入组进展查询",
            sortOrder: 1,
          },
          {
            id: "demo-bm-3",
            teamId: DEMO_TEAM_ID,
            categoryId: "demo-bm-cat-1",
            name: "UniProt 蛋白数据库",
            url: "https://www.uniprot.org/",
            description: "靶点蛋白序列、同源性与功能注释查询",
            sortOrder: 2,
          },
          {
            id: "demo-bm-4",
            teamId: DEMO_TEAM_ID,
            categoryId: "demo-bm-cat-2",
            name: "NCBI Gene",
            url: "https://www.ncbi.nlm.nih.gov/gene/",
            description: "人源/鼠源基因序列与表达谱对照",
            sortOrder: 0,
          },
          {
            id: "demo-bm-5",
            teamId: DEMO_TEAM_ID,
            categoryId: "demo-bm-cat-2",
            name: "FDA Guidance",
            url: "https://www.fda.gov/regulatory-information/search-fda-guidance-documents",
            description: "IND 申报与非临床安评药效指南",
            sortOrder: 1,
          },
        ],
      });
    },
    { timeout: 30_000 },
  );

  return { seeded: true };
}
