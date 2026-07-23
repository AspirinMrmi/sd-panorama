import type { Actor } from "@/lib/authorization";

export type CompletedProjectView = {
  id: string;
  name: string;
  customer: string;
  owner: { id: string; name: string };
  version: number;
  completedAt: string;
};

export async function listVisibleCompletedProjects(
  actor: Actor,
): Promise<CompletedProjectView[]> {
  const { db } = await import("@/lib/db");
  const projects = await db.project.findMany({
    where: {
      teamId: actor.teamId,
      ...(actor.role === "SUPERVISOR" ? {} : { ownerId: actor.id }),
      status: "COMPLETED",
    },
    orderBy: { completedAt: "desc" },
    select: {
      id: true,
      name: true,
      customer: true,
      version: true,
      completedAt: true,
      owner: { select: { id: true, name: true } },
    },
  });

  return projects.flatMap((project) =>
    project.completedAt
      ? [
          {
            id: project.id,
            name: project.name,
            customer: project.customer,
            owner: project.owner,
            version: project.version,
            completedAt: project.completedAt.toISOString(),
          },
        ]
      : [],
  );
}
