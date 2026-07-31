import { redirect } from "next/navigation";
import { TeamMemberTable } from "@/features/team/components/team-member-table";
import { TeamOrgTree } from "@/features/team/components/team-org-tree";
import { DepartmentManager } from "@/features/team/components/department-manager";
import type { ManagerOption } from "@/features/team/components/team-member-dialog";
import type { DepartmentOption } from "@/features/team/server/department-service";
import { listTeamUsers } from "@/features/team/server/user-service";
import { listDepartments } from "@/features/team/server/department-service";
import { assertTeamManager, requireUser } from "@/lib/authorization";

export default async function TeamPage() {
  const actor = await requireUser();
  try {
    assertTeamManager(actor);
  } catch {
    redirect("/projects");
  }

  const [users, departments] = await Promise.all([
    listTeamUsers(actor),
    listDepartments(actor),
  ]);

  const departmentOptions: DepartmentOption[] = departments.map((department) => ({
    id: department.id,
    name: department.name,
  }));

  // 可指派为「直属主管」的人选：启用中、已设部门的主管（成员的部门由其主管派生）。
  const managers: ManagerOption[] = users
    .filter(
      (user) =>
        user.active &&
        user.role === "SUPERVISOR" &&
        user.departmentId !== null,
    )
    .map((user) => ({ id: user.id, name: user.name }));

  return (
    <div className="flex min-h-full flex-col bg-surface-1">
      <div className="flex h-14 items-center border-b border-border bg-surface-2 px-5">
        <div>
          <h1 className="text-sm font-semibold text-foreground">
            {actor.role === "ADMIN" ? "团队管理 · 组织架构" : "团队管理"}
          </h1>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            维护当前团队的账号、角色、部门与启停状态
          </p>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        {actor.role === "ADMIN" ? (
          <div className="mx-auto max-w-3xl">
            <DepartmentManager departments={departmentOptions} />
            <TeamOrgTree
              actorId={actor.id}
              users={users}
              managers={managers}
              departments={departmentOptions}
            />
          </div>
        ) : (
          <TeamMemberTable
            actorId={actor.id}
            actorRole={actor.role}
            users={users}
            departments={departmentOptions}
            managers={managers}
          />
        )}
      </div>
    </div>
  );
}
