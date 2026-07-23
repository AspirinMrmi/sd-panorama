"use client";

import { useState } from "react";
import { FilePlus2, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  isUnauthenticatedActionResult,
  redirectToLogin,
} from "@/features/auth/client/redirect-to-login";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  createTemplateAction,
  deleteTemplateAction,
  updateTemplateAction,
  type TemplateActionResult,
} from "@/features/templates/actions";
import type { TemplateView } from "@/features/templates/server/template-queries";
import { TemplateEditor, type TemplateEditorInput } from "./template-editor";

type Props = {
  role: "MEMBER" | "SUPERVISOR" | "ADMIN";
  templates: TemplateView[];
  onCreate?: (input: Omit<TemplateEditorInput, "id">) => Promise<TemplateActionResult>;
  onUpdate?: (input: Required<TemplateEditorInput>) => Promise<TemplateActionResult>;
  onDelete?: (id: string) => Promise<TemplateActionResult>;
};

function toTemplateView(result: Extract<TemplateActionResult, { ok: true; template: unknown }>["template"]): TemplateView {
  return {
    id: result.id,
    name: result.name,
    nodes: result.nodes.map((node) => ({
      id: node.id,
      name: node.name,
      sortOrder: node.sortOrder,
    })),
  };
}

export function TemplateList({
  role,
  templates: initialTemplates,
  onCreate = createTemplateAction,
  onUpdate = updateTemplateAction,
  onDelete = deleteTemplateAction,
}: Props) {
  const [templates, setTemplates] = useState(initialTemplates);
  const [editorTemplate, setEditorTemplate] = useState<TemplateView | null | undefined>(
    undefined,
  );
  const [editorOpen, setEditorOpen] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const isSupervisor = role === "SUPERVISOR";

  async function save(input: TemplateEditorInput): Promise<TemplateActionResult> {
    const result = input.id
      ? await onUpdate({ id: input.id, name: input.name, nodes: input.nodes })
      : await onCreate({ name: input.name, nodes: input.nodes });
    if (!result.ok) return result;

    if ("template" in result) {
      const nextTemplate = toTemplateView(result.template);
      setTemplates((current) => {
        const exists = current.some((template) => template.id === nextTemplate.id);
        return exists
          ? current.map((template) =>
              template.id === nextTemplate.id ? nextTemplate : template,
            )
          : [...current, nextTemplate];
      });
    }
    setEditorOpen(false);
    return result;
  }

  async function confirmDelete(id: string) {
    setPendingDeleteId(id);
    try {
      const result = await onDelete(id);
      if (!result.ok) {
        if (isUnauthenticatedActionResult(result)) {
          redirectToLogin();
          return;
        }
        toast.error(result.message);
        return;
      }
      setTemplates((current) => current.filter((template) => template.id !== id));
      if (result.refreshFailed) toast.warning("模板已删除，列表刷新稍后完成");
    } catch {
      toast.error("操作失败，请重试");
    } finally {
      setPendingDeleteId(null);
    }
  }

  return (
    <TooltipProvider>
      <div className="space-y-4">
        {isSupervisor ? (
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              className="rounded-md"
              onClick={() => {
                setEditorTemplate(null);
                setEditorOpen(true);
              }}
            >
              <FilePlus2 aria-hidden="true" />
              新建模板
            </Button>
          </div>
        ) : null}

        <div className="divide-y divide-slate-200 border-y border-slate-200">
          {templates.map((template) => (
            <div key={template.id} className="px-4 py-3">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-slate-900">{template.name}</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    责任信息在项目中单独维护
                  </p>
                </div>
                {isSupervisor ? (
                  <div className="flex shrink-0 items-center gap-1">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="rounded-md"
                          aria-label={`编辑模板：${template.name}`}
                          onClick={() => {
                            setEditorTemplate(template);
                            setEditorOpen(true);
                          }}
                        >
                          <Pencil aria-hidden="true" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>编辑模板</TooltipContent>
                    </Tooltip>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="rounded-md text-red-600"
                          aria-label={`删除模板：${template.name}`}
                          disabled={pendingDeleteId !== null}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent className="rounded-lg">
                        <AlertDialogHeader>
                          <AlertDialogTitle>确认删除模板？</AlertDialogTitle>
                          <AlertDialogDescription>
                            删除“{template.name}”后不能恢复。<strong>已有项目不受影响</strong>，项目节点在创建时已独立复制。
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>取消</AlertDialogCancel>
                          <AlertDialogAction
                            variant="destructive"
                            disabled={pendingDeleteId === template.id}
                            onClick={() => void confirmDelete(template.id)}
                          >
                            确认删除
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                ) : null}
              </div>
              <ol className="mt-3 space-y-1.5 text-sm text-slate-700">
                {template.nodes.map((node, index) => (
                  <li
                    key={node.id}
                    data-testid={`template-node-preview-${node.id}`}
                    className="flex gap-2"
                  >
                    <span className="w-4 text-slate-400">{index + 1}</span>
                    <span>{node.name}</span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
          {!templates.length ? (
            <p className="px-4 py-8 text-center text-sm text-slate-500">暂无节点模板</p>
          ) : null}
        </div>
      </div>

      {isSupervisor ? (
        <Dialog open={editorOpen} onOpenChange={setEditorOpen}>
          <DialogContent className="max-w-xl rounded-lg">
            <DialogHeader>
              <DialogTitle>{editorTemplate ? "编辑模板" : "新建模板"}</DialogTitle>
            </DialogHeader>
            <TemplateEditor template={editorTemplate ?? undefined} onSave={save} />
          </DialogContent>
        </Dialog>
      ) : null}
    </TooltipProvider>
  );
}
