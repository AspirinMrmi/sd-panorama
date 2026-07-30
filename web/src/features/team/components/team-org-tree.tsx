"use client";

import { Inbox } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { TeamMemberDialog, type ManagerOption } from "./team-member-dialog";
import {
  MemberRowActions,
  defaultActions,
  type TeamUserActions,
} from "./member-row-actions";
import { ManagerAssignDialog } from "./manager-assign-dialog";
import { RoleBadge, MemberStatusBadge } from "./member-badges";
import type { TeamUser } from "@/features/team/server/user-service";

function MemberRow({
  user,
  actorId,
  managers,
  actions,
}: {
  user: TeamUser;
  actorId: string;
  managers: ManagerOption[];
  actions: TeamUserActions;
}) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-md px-3 py-2 hover:bg-muted">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-foreground">{user.name}</p>
        <p className="truncate font-mono text-xs text-muted-foreground">{user.login}</p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <MemberStatusBadge active={user.active} />
        <div className="flex min-w-28 justify-end gap-1">
          <ManagerAssignDialog
            user={user}
            managers={managers}
            currentManagerId={user.managerId}
            action={actions.updateUserManager}
          />
          <MemberRowActions
            user={user}
            actorId={actorId}
            actorRole="ADMIN"
            actions={actions}
          />
        </div>
      </div>
    </li>
  );
}

export function TeamOrgTree({
  actorId,
  users,
  managers,
  actions = defaultActions,
}: {
  actorId: string;
  users: TeamUser[];
  managers: ManagerOption[];
  actions?: TeamUserActions;
}) {
  const parents = users.filter(
    (user) => user.role === "SUPERVISOR" || user.role === "ADMIN",
  );
  const members = users.filter((user) => user.role === "MEMBER");
  const validManagerIds = new Set(parents.map((parent) => parent.id));
  const unassigned = members.filter(
    (member) => !member.managerId || !validManagerIds.has(member.managerId),
  );
  const childrenOf = (managerId: string) =>
    members
      .filter((member) => member.managerId === managerId)
      .sort((a, b) => a.name.localeCompare(b.name, "zh-CN"));

  return (
    <section aria-labelledby="team-org-tree-title">
      <div className="mb-4 flex items-center justify-between gap-4">
        <div>
          <h2 id="team-org-tree-title" className="text-base font-semibold text-foreground">
            组织架构
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            父级为主管 / 管理员，子级为名下成员。共 {users.length} 个账号，其中 {members.length} 名成员。
          </p>
        </div>
        <TeamMemberDialog
          action={actions.createUser}
          canAssignAdmin
          actorRole="ADMIN"
          managers={managers}
        />
      </div>

      <div className="grid gap-4">
        {parents.map((parent) => {
          const children = childrenOf(parent.id);
          return (
            <article
              key={parent.id}
              className="overflow-hidden rounded-md border border-border bg-surface-2"
            >
              <header className="flex items-center gap-3 border-b border-border bg-muted/60 px-4 py-3">
                <span className="flex size-8 items-center justify-center rounded-full bg-brand-muted text-sm font-semibold text-brand">
                  {parent.name.slice(0, 1)}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">{parent.name}</p>
                  <div className="mt-0.5">
                    <RoleBadge role={parent.role} />
                  </div>
                </div>
                <Badge variant="outline" className="ml-auto">
                  {children.length} 名成员
                </Badge>
              </header>
              {children.length > 0 ? (
                <ul className="divide-y divide-slate-100">
                  {children.map((child) => (
                    <MemberRow
                      key={child.id}
                      user={child}
                      actorId={actorId}
                      managers={managers}
                      actions={actions}
                    />
                  ))}
                </ul>
              ) : (
                <p className="px-4 py-3 text-sm text-muted-foreground">暂无名下成员</p>
              )}
            </article>
          );
        })}

        {unassigned.length > 0 ? (
          <article className="overflow-hidden rounded-md border border-amber-200 bg-amber-50/40">
            <header className="flex items-center gap-2 border-b border-amber-100 px-4 py-3">
              <Inbox className="size-4 text-amber-500" />
              <p className="text-sm font-semibold text-amber-800">未指派成员</p>
              <Badge variant="outline" className="ml-auto border-amber-200 text-amber-700">
                {unassigned.length} 名
              </Badge>
            </header>
            <ul className="divide-y divide-amber-100">
              {unassigned.map((child) => (
                <MemberRow
                  key={child.id}
                  user={child}
                  actorId={actorId}
                  managers={managers}
                  actions={actions}
                />
              ))}
            </ul>
          </article>
        ) : null}
      </div>
    </section>
  );
}
