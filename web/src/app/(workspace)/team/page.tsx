import { redirect } from "next/navigation";
import { TeamMemberTable } from "@/features/team/components/team-member-table";
import { TeamOrgTree } from "@/features/team/components/team-org-tree";
import type { ManagerOption } from "@/features/team/components/team-member-dialog";
import { listTeamUsers } from "@/features/team/server/user-service";
import { assertTeamManager, requireUser } from "@/lib/authorization";

export default async function TeamPage() {
  const actor = await requireUser();
  try {
    assertTeamManager(actor);
  } catch {
    redirect("/projects");
  }

  const users = await listTeamUsers(actor);

  // 可指派为「直属主管」的人选：启用中的主管或管理员。
  const managers: ManagerOption[] = users
    .filter((user) => user.active && (user.role === "SUPERVISOR" || user.role === "ADMIN"))
    .map((user) => ({ id: user.id, name: user.name }));

  return (
    <main className="mx-auto w-full max-w-6xl px-8 py-8">
      <header className="mb-6 border-b border-slate-200 pb-4">
        <h1 className="text-xl font-semibold text-slate-900">
          {actor.role === "ADMIN" ? "团队管理 · 组织架构" : "团队管理"}
        </h1>
        <p className="mt-1 text-sm text-slate-600">维护当前团队的账号、角色与启停状态。</p>
      </header>
      {actor.role === "ADMIN" ? (
        <TeamOrgTree actorId={actor.id} users={users} managers={managers} />
      ) : (
        <TeamMemberTable actorId={actor.id} actorRole={actor.role} users={users} />
      )}
    </main>
  );
}
