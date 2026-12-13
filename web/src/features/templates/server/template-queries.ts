import type { Actor } from "@/lib/authorization";
import { usableTemplateWhere } from "./template-scope";

export type TemplateNodeView = {
  id: string;
  name: string;
  sortOrder: number;
};

export type TemplateView = {
  id: string;
  name: string;
  description: string | null;
  nodes: TemplateNodeView[];
};

export async function listTemplates(actor: Actor): Promise<TemplateView[]> {
  const { db } = await import("@/lib/db");

  return db.nodeTemplate.findMany({
    where: usableTemplateWhere(actor),
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      description: true,
      nodes: {
        orderBy: { sortOrder: "asc" },
        select: { id: true, name: true, sortOrder: true },
      },
    },
  });
}
