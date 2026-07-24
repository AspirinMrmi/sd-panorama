import { redirect } from "next/navigation";
import {
  assertSupervisor,
  isAuthenticationError,
  requireUser,
} from "@/lib/authorization";
import { listTeamActiveProjectGroups } from "@/features/team/server/team-project-queries";
import { WeeklyReport } from "@/features/reports/components/weekly-report";

export const metadata = { title: "团队周报" };

export default async function ReportsPage() {
  let actor;
  try {
    actor = await requireUser();
  } catch (error) {
    if (isAuthenticationError(error)) redirect("/projects");
    throw error;
  }

  try {
    assertSupervisor(actor);
  } catch {
    redirect("/projects");
  }

  const groups = await listTeamActiveProjectGroups(actor, {}, new Date());
  const hasSubordinates = groups.length > 0;

  return (
    <div className="mx-auto max-w-4xl px-6 py-6">
      <WeeklyReport hasSubordinates={hasSubordinates} />
    </div>
  );
}
