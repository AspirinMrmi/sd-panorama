import type { Actor } from "@/lib/authorization";
import {
  canManageTemplate,
  resolveActorDepartmentId,
  usableTemplateWhere,
  type TemplateVisibility,
} from "./template-scope";

export type { TemplateVisibility };

export type TemplateNodeView = {
  id: string;
  name: string;
  sortOrder: number;
};

export type TemplateView = {
  id: string;
  name: string;
  description: string | null;
  visibility: TemplateVisibility;
  ownerId: string | null;
  ownerName: string | null;
  departmentId: string | null;
  departmentName: string | null;
  forkedFromId: string | null;
  forkedFromName: string | null;
  canManage: boolean;
  nodes: TemplateNodeView[];
};

export async function listTemplates(actor: Actor): Promise<TemplateView[]> {
  const { db } = await import("@/lib/db");
  const departmentId = await resolveActorDepartmentId(db, actor);

  const rows = await db.nodeTemplate.findMany({
    where: usableTemplateWhere(actor, departmentId),
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      description: true,
      teamId: true,
      visibility: true,
      ownerId: true,
      owner: { select: { name: true } },
      departmentId: true,
      department: { select: { name: true } },
      forkedFromId: true,
      forkedFrom: { select: { name: true } },
      nodes: {
        orderBy: { sortOrder: "asc" },
        select: { id: true, name: true, sortOrder: true },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    visibility: row.visibility,
    ownerId: row.ownerId,
    ownerName: row.owner?.name ?? null,
    departmentId: row.departmentId,
    departmentName: row.department?.name ?? null,
    forkedFromId: row.forkedFromId,
    forkedFromName: row.forkedFrom?.name ?? null,
    canManage: canManageTemplate(actor, row),
    nodes: row.nodes,
  }));
}
