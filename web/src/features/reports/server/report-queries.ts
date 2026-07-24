import {
  listTeamActiveProjectGroups,
  type TeamProjectGroup,
} from "@/features/team/server/team-project-queries";
import type { Actor } from "@/lib/authorization";
import { formatWeekLabel, getCurrentWeekRange, type WeekRange } from "./week-range";

export type WeeklyReportInput = {
  weekLabel: string;
  range: WeekRange;
  groups: TeamProjectGroup[];
  subordinateCount: number;
  totalProjectCount: number;
  totalBlockedCount: number;
  totalOverdueCount: number;
  hasSubordinates: boolean;
};

export async function buildWeeklyReportInput(
  actor: Actor,
  now: Date = new Date(),
): Promise<WeeklyReportInput> {
  const range = getCurrentWeekRange(now);
  const groups = await listTeamActiveProjectGroups(actor, {}, now);
  const totalProjectCount = groups.reduce((sum, g) => sum + g.projectCount, 0);
  const totalBlockedCount = groups.reduce((sum, g) => sum + g.blockedCount, 0);
  const totalOverdueCount = groups.reduce((sum, g) => sum + g.overdueCount, 0);

  return {
    weekLabel: formatWeekLabel(range),
    range,
    groups,
    subordinateCount: groups.length,
    totalProjectCount,
    totalBlockedCount,
    totalOverdueCount,
    hasSubordinates: groups.length > 0,
  };
}

export const SYSTEM_PROMPT = `你是一名医药行业 SD（药物安全 / 安全数据）团队主管的助理。
请基于提供的团队本周项目数据，撰写一份简明、专业的中文周报。要求：
1. 先写一段总体概述（在行项目数、阻塞 / 逾期情况、主要风险点）。
2. 按成员分组，列出每位成员负责的项目及关键状态。
3. 给出需要重点关注的风险与下一步建议。
4. 使用 Markdown 格式，条理清晰；只依据所给数据，不要编造数据中不存在的内容。
5. 严格使用输入中给出的"本周区间"，不要自行推算、顺延或修改任何日期（区间结束日就是该周日）。`;

export function buildWeeklyReportPrompt(input: WeeklyReportInput): string {
  if (!input.hasSubordinates) {
    return `本周（${input.weekLabel}）团队暂无在行项目，请生成一份简短的空周报说明即可。`;
  }

  const groupsText = input.groups
    .map((group) => {
      const projects = group.projects
        .map((p) => `- ${p.code} ${p.name}（客户：${p.customer}）`)
        .join("\n");
      return `成员 ${group.member.name}：在行项目 ${group.projectCount} 个，阻塞 ${group.blockedCount}，逾期 ${group.overdueCount}\n${projects}`;
    })
    .join("\n\n");

  return `本周区间：${input.weekLabel}
团队在行项目总数：${input.totalProjectCount}
阻塞项目总数：${input.totalBlockedCount}
逾期项目总数：${input.totalOverdueCount}

成员项目明细：
${groupsText}`;
}
