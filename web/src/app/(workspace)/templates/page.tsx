import { TemplateList } from "@/features/templates/components/template-list";
import { listTemplates } from "@/features/templates/server/template-queries";
import { requireUser } from "@/lib/authorization";

export default async function TemplatesPage() {
  const actor = await requireUser();
  const templates = await listTemplates(actor);

  return (
    <div className="flex min-h-full flex-col bg-surface-1">
      <div className="flex h-14 items-center border-b border-border bg-surface-2 px-5">
        <div>
          <h1 className="text-sm font-semibold text-foreground">节点模板</h1>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            创建并共享本部门原创模板，或 Fork 他人模板供自己使用
          </p>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        <TemplateList actorId={actor.id} role={actor.role} templates={templates} />
      </div>
    </div>
  );
}
