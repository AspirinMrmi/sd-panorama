import { redirect } from "next/navigation";
import { TeamMemberTable } from "@/features/team/components/team-member-table";
import { listTeamUsers } from "@/features/team/server/user-service";
import { assertAdmin, requireUser } from "@/lib/authorization";

export default async function TeamPage() {
  const actor = await requireUser();
  try {
    assertAdmin(actor);
  } catch {
    redirect("/projects");
  }

  const users = await listTeamUsers(actor);
  return (
    <main className="mx-auto w-full max-w-6xl px-8 py-8">
      <header className="mb-6 border-b border-slate-200 pb-4">
        <h1 className="text-xl font-semibold text-slate-900">团队管理</h1>
        <p className="mt-1 text-sm text-slate-600">维护当前团队的账号、角色与启停状态。</p>
      </header>
      <TeamMemberTable actorId={actor.id} users={users} />
    </main>
  );
}
