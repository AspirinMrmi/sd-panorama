"use client";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TeamMemberDialog } from "./team-member-dialog";
import {
  MemberRowActions,
  defaultActions,
  type TeamUserActions,
} from "./member-row-actions";
import { RoleBadge, MemberStatusBadge } from "./member-badges";
import type { TeamUser } from "@/features/team/server/user-service";
import type { Actor } from "@/lib/authorization";

export function TeamMemberTable({
  actorId,
  actorRole,
  users,
  actions = defaultActions,
}: {
  actorId: string;
  actorRole: Actor["role"];
  users: TeamUser[];
  actions?: TeamUserActions;
}) {
  const canAssignAdmin = actorRole === "ADMIN";
  return (
    <section aria-labelledby="team-member-list-title">
      <div className="mb-4 flex items-center justify-between gap-4">
        <div>
          <h2 id="team-member-list-title" className="text-base font-semibold text-foreground">
            团队成员
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">共 {users.length} 个账号</p>
        </div>
        <TeamMemberDialog
          action={actions.createUser}
          canAssignAdmin={canAssignAdmin}
          actorRole={actorRole}
        />
      </div>
      <div className="overflow-hidden rounded-md border border-border bg-surface-2">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>姓名</TableHead>
              <TableHead>登录账号</TableHead>
              <TableHead>角色</TableHead>
              <TableHead>状态</TableHead>
              <TableHead className="text-right">动作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((user) => {
              return (
                <TableRow key={user.id}>
                  <TableCell className="font-medium">{user.name}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">{user.login}</TableCell>
                  <TableCell>
                    <RoleBadge role={user.role} />
                  </TableCell>
                  <TableCell>
                    <MemberStatusBadge active={user.active} />
                  </TableCell>
                  <TableCell>
                    <MemberRowActions
                      user={user}
                      actorId={actorId}
                      actorRole={actorRole}
                      actions={actions}
                    />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
