"use client";

import { Fragment, useState } from "react";
import {
  ChevronRight,
  FilePlus2,
  Layers,
  Pencil,
  Trash2,
} from "lucide-react";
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
import { EmptyState } from "@/components/empty-state";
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
  templates: TemplateView[];
  onCreate?: (input: Omit<TemplateEditorInput, "id">) => Promise<TemplateActionResult>;
  onUpdate?: (input: TemplateEditorInput & { id: string }) => Promise<TemplateActionResult>;
  onDelete?: (id: string) => Promise<TemplateActionResult>;
};

type EditorState = {
  open: boolean;
  key: number;
  template?: TemplateView;
};

function toTemplateView(
  result: Extract<TemplateActionResult, { ok: true; template: unknown }>["template"],
): TemplateView {
  return {
    id: result.id,
    name: result.name,
    description: result.description ?? null,
    nodes: result.nodes.map((node) => ({
      id: node.id,
      name: node.name,
      sortOrder: node.sortOrder,
    })),
  };
}

export function TemplateList({
  templates: initialTemplates,
  onCreate = createTemplateAction,
  onUpdate = updateTemplateAction,
  onDelete = deleteTemplateAction,
}: Props) {
  const [templates, setTemplates] = useState(initialTemplates);
  const [editorState, setEditorState] = useState<EditorState>({
    open: false,
    key: 0,
  });
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  function openCreateDialog() {
    setEditorState((current) => ({
      open: true,
      key: current.key + 1,
    }));
  }

  function openEditDialog(template: TemplateView) {
    setEditorState((current) => ({
      open: true,
      key: current.key + 1,
      template,
    }));
  }

  async function save(input: TemplateEditorInput): Promise<TemplateActionResult> {
    const result = input.id
      ? await onUpdate({
          id: input.id,
          name: input.name,
          description: input.description,
          nodes: input.nodes,
        })
      : await onCreate({
          name: input.name,
          description: input.description,
          nodes: input.nodes,
        });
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
    setEditorState((current) => ({ ...current, open: false }));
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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            个人节点模板仅自己可见和维护，新建项目时可直接选用。
          </p>
          <Button
            type="button"
            size="sm"
            className="rounded-md"
            onClick={openCreateDialog}
          >
            <FilePlus2 aria-hidden="true" />
            新建模板
          </Button>
        </div>

        <div className="divide-y divide-border border-y border-border">
          {templates.map((template) => (
            <div
              key={template.id}
              className="px-4 py-3 transition-colors hover:bg-brand-muted/50"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 items-start gap-3">
                  <div
                    className="flex size-8 shrink-0 items-center justify-center rounded-md bg-brand-muted text-brand"
                    aria-hidden="true"
                  >
                    <Layers className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-sm font-semibold text-foreground">
                        {template.name}
                      </h2>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                        {template.nodes.length} 节点
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                      {template.description || "个人节点模板 · 新建项目时选用"}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        className="rounded-md"
                        aria-label={`编辑模板：${template.name}`}
                        onClick={() => openEditDialog(template)}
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
                          删除“{template.name}”后不能恢复。
                          <strong>已有项目不受影响</strong>
                          ，项目节点在创建时已独立复制。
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
              </div>
              <ol className="mt-3 flex flex-wrap items-center gap-x-1 gap-y-2 text-sm">
                {template.nodes.map((node, index) => (
                  <Fragment key={node.id}>
                    <li
                      data-testid={`template-node-preview-${node.id}`}
                      className="flex items-center gap-1.5 rounded-full bg-brand-muted py-1 pl-1 pr-2.5 text-brand"
                    >
                      <span className="flex size-5 items-center justify-center rounded-full bg-brand text-brand-fg text-xs font-semibold">
                        {index + 1}
                      </span>
                      <span>{node.name}</span>
                    </li>
                    {index < template.nodes.length - 1 ? (
                      <ChevronRight aria-hidden="true" className="size-4 text-brand/50" />
                    ) : null}
                  </Fragment>
                ))}
              </ol>
            </div>
          ))}

          {!templates.length ? (
            <EmptyState
              className="m-4 rounded-lg border border-dashed border-border"
              title="暂无节点模板"
            >
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3 rounded-md"
                onClick={openCreateDialog}
              >
                <FilePlus2 aria-hidden="true" />
                新建模板
              </Button>
            </EmptyState>
          ) : null}
        </div>
      </div>

      <Dialog
        open={editorState.open}
        onOpenChange={(open) =>
          setEditorState((current) => ({ ...current, open }))
        }
      >
        <DialogContent className="max-w-xl rounded-lg">
          <DialogHeader>
            <DialogTitle>
              {editorState.template ? "编辑模板" : "新建模板"}
            </DialogTitle>
          </DialogHeader>
          <TemplateEditor
            key={editorState.key}
            template={editorState.template}
            onSave={save}
          />
        </DialogContent>
      </Dialog>
    </TooltipProvider>
  );
}
