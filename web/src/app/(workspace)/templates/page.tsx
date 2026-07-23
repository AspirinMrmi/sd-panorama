import { TemplateList } from "@/features/templates/components/template-list";
import { listTemplates } from "@/features/templates/server/template-queries";
import { requireUser } from "@/lib/authorization";

export default async function TemplatesPage() {
  const actor = await requireUser();
  const templates = await listTemplates(actor);

  return (
    <main className="mx-auto w-full max-w-6xl px-8 py-8">
      <div className="mb-6 flex items-end justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">节点模板</h1>
          <p className="mt-1 text-sm text-slate-600">查看并维护团队公共节点顺序。</p>
        </div>
      </div>
      <TemplateList role={actor.role} templates={templates} />
    </main>
  );
}
