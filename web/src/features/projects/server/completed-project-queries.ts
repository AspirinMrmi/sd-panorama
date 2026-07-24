import {
  toProjectTimelineView,
  type ProjectTimelineView,
} from "@/features/projects/server/project-queries";
import type { Actor } from "@/lib/authorization";

export type CompletedProjectView = ProjectTimelineView & {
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
      code: true,
      name: true,
      customer: true,
      description: true,
      version: true,
      updatedAt: true,
      completedAt: true,
      owner: { select: { id: true, name: true } },
      nodes: {
        orderBy: { sortOrder: "asc" },
        include: { responsibleUser: { select: { name: true } } },
      },
    },
  });

  return projects.flatMap((project) =>
    project.completedAt
      ? [
          {
            ...toProjectTimelineView(project),
            completedAt: project.completedAt.toISOString(),
          },
        ]
      : [],
  );
}
