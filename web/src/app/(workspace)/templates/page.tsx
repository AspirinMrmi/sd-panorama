import { TemplateList } from "@/features/templates/components/template-list";
import { listTemplates } from "@/features/templates/server/template-queries";
import { requireUser } from "@/lib/authorization";

export default async function TemplatesPage() {
  const actor = await requireUser();
  const templates = await listTemplates(actor);

  return (
    <div className="flex min-h-full flex-col bg-slate-100">
      <div className="flex h-14 items-center border-b border-slate-200 bg-white px-5">
        <div>
          <h1 className="text-sm font-semibold text-slate-800">节点模板</h1>
          <p className="mt-0.5 text-[11px] text-slate-500">
            查看并维护团队公共节点顺序
          </p>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-5">
        <TemplateList role={actor.role} templates={templates} />
      </div>
    </div>
  );
}
