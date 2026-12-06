"use client";

import { Inbox } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { TeamMemberDialog, type ManagerOption } from "./team-member-dialog";
import {
  MemberRowActions,
  SupervisorDepartmentDialog,
  defaultActions,
  type DepartmentOption,
  type TeamUserActions,
} from "./member-row-actions";
import { ManagerAssignDialog } from "./manager-assign-dialog";
import { RoleBadge, MemberStatusBadge } from "./member-badges";
import type { TeamUser } from "@/features/team/server/user-service";

function departmentNameOf(
  departmentId: string | null,
  departments: DepartmentOption[],
): string | null {
  if (!departmentId) return null;
  return departments.find((department) => department.id === departmentId)?.name ?? null;
}

function MemberRow({
  user,
  actorId,
  managers,
  departments,
  actions,
}: {
  user: TeamUser;
  actorId: string;
  managers: ManagerOption[];
  departments: DepartmentOption[];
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
            departments={departments}
            managers={managers}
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
  departments,
  actions = defaultActions,
}: {
  actorId: string;
  users: TeamUser[];
  managers: ManagerOption[];
  departments: DepartmentOption[];
  actions?: TeamUserActions;
}) {
  const parents = users.filter(
    (user) => user.role === "SUPERVISOR" || user.role === "ADMIN",
  );
  const members = users.filter((user) => user.role === "MEMBER");
  const validManagerIds = new Set(managers.map((manager) => manager.id));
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
          departments={departments}
        />
      </div>

      <div className="grid gap-4">
        {parents.map((parent) => {
          const children = childrenOf(parent.id);
          const departmentName =
            parent.role === "SUPERVISOR"
              ? departmentNameOf(parent.departmentId, departments)
              : null;
          return (
            <article
              key={parent.id}
              className="overflow-hidden rounded-md border border-border bg-surface-2"
            >
              <header className="flex items-center gap-3 border-b border-border bg-muted/60 px-4 py-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-muted text-sm font-semibold text-brand">
                  {parent.name.slice(0, 1)}
                </span>
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {parent.name}
                    </p>
                    <p className="truncate font-mono text-xs text-muted-foreground">
                      {parent.login}
                    </p>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2">
                    <RoleBadge role={parent.role} />
                    {!parent.active ? <MemberStatusBadge active={parent.active} /> : null}
                    {departmentName ? (
                      <Badge variant="outline" className="text-muted-foreground">
                        {departmentName}
                      </Badge>
                    ) : null}
                  </div>
                </div>
                <div className="ml-auto flex shrink-0 items-center gap-2">
                  <Badge variant="outline">{children.length} 名成员</Badge>
                  {parent.role === "SUPERVISOR" && actions.assignDepartment ? (
                    <SupervisorDepartmentDialog
                      user={parent}
                      departments={departments}
                      action={actions.assignDepartment}
                    />
                  ) : null}
                  <MemberRowActions
                    user={parent}
                    actorId={actorId}
                    actorRole="ADMIN"
                    actions={actions}
                    departments={departments}
                    managers={managers.filter((manager) => manager.id !== parent.id)}
                  />
                </div>
              </header>
              {children.length > 0 ? (
                <ul className="divide-y divide-border">
                  {children.map((child) => (
                    <MemberRow
                      key={child.id}
                      user={child}
                      actorId={actorId}
                      managers={managers}
                      departments={departments}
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
                  departments={departments}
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
