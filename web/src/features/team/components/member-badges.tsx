import { Badge } from "@/components/ui/badge";
import type { Role } from "@/generated/prisma/enums";

/**
 * 角色彩色标签：管理员=品牌绿、主管=状态蓝、成员=中性灰。
 * 身份层级用颜色区分，柔和背景 + 深色文字。
 */
const roleConfig: Record<Role, { label: string; className: string }> = {
  ADMIN: { label: "管理员", className: "bg-brand-muted text-brand" },
  SUPERVISOR: {
    label: "主管",
    className: "bg-status-active-bg text-status-active",
  },
  MEMBER: { label: "成员", className: "bg-status-idle-bg text-status-idle" },
};

export function RoleBadge({ role }: { role: Role }) {
  const { label, className } = roleConfig[role];
  return (
    <Badge variant="secondary" className={className}>
      {label}
    </Badge>
  );
}

/**
 * 启用状态标签：已启用=状态绿、已停用=状态红。
 * 业务状态用状态色，符合"状态色仅用于业务状态"的设计规范。
 */
export function MemberStatusBadge({ active }: { active: boolean }) {
  return (
    <Badge
      variant="secondary"
      className={
        active
          ? "bg-status-done-bg text-status-done"
          : "bg-status-blocked-bg text-status-blocked"
      }
    >
      {active ? "已启用" : "已停用"}
    </Badge>
  );
}
