"use client";

import { Fragment, useState } from "react";
import {
  ChevronRight,
  FilePlus2,
  GitFork,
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
  actorId?: string;
  role: "MEMBER" | "SUPERVISOR" | "ADMIN";
  templates: TemplateView[];
  onCreate?: (input: Omit<TemplateEditorInput, "id">) => Promise<TemplateActionResult>;
  onUpdate?: (input: TemplateEditorInput & { id: string }) => Promise<TemplateActionResult>;
  onDelete?: (id: string) => Promise<TemplateActionResult>;
};

type EditorState = {
  open: boolean;
  key: number;
  template?: TemplateView;
  initialForkSource?: TemplateView;
  isForkDraft: boolean;
};

function toTemplateView(
  result: Extract<TemplateActionResult, { ok: true; template: unknown }>["template"],
): TemplateView {
  return {
    id: result.id,
    name: result.name,
    description: result.description ?? null,
    visibility: result.visibility,
    ownerId: result.ownerId ?? null,
    ownerName: result.owner?.name ?? null,
    departmentId: result.departmentId ?? null,
    departmentName: result.department?.name ?? null,
    forkedFromId: result.forkedFromId ?? null,
    forkedFromName: result.forkedFrom?.name ?? null,
    canManage: true,
    nodes: result.nodes.map((node) => ({
      id: node.id,
      name: node.name,
      sortOrder: node.sortOrder,
    })),
  };
}

function visibilityBadgeLabel(template: TemplateView) {
  if (template.visibility === "TEAM") return "团队公共";
  if (template.visibility === "DEPARTMENT") {
    return template.departmentName || "部门共享";
  }
  return "仅自己可见";
}

function fallbackDescription(template: TemplateView) {
  if (template.visibility === "TEAM") return "团队公共模板 · 新建项目时选用";
  if (template.visibility === "DEPARTMENT") return "部门共享模板 · 新建项目时选用";
  return "个人 Fork 模板 · 仅自己新建项目时选用";
}

export function TemplateList({
  actorId,
  role,
  templates: initialTemplates,
  onCreate = createTemplateAction,
  onUpdate = updateTemplateAction,
  onDelete = deleteTemplateAction,
}: Props) {
  const [templates, setTemplates] = useState(initialTemplates);
  const [activeTab, setActiveTab] = useState<"library" | "forks">("library");
  const [editorState, setEditorState] = useState<EditorState>({
    open: false,
    key: 0,
    isForkDraft: false,
  });
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const libraryTemplates = templates.filter(
    (template) => template.visibility !== "PRIVATE",
  );
  const forkedTemplates = templates.filter(
    (template) => template.visibility === "PRIVATE",
  );
  const visibleTemplates =
    activeTab === "library" ? libraryTemplates : forkedTemplates;

  function openCreateDialog() {
    setEditorState((current) => ({
      open: true,
      key: current.key + 1,
      isForkDraft: false,
    }));
  }

  function openForkDialog(source: TemplateView) {
    setEditorState((current) => ({
      open: true,
      key: current.key + 1,
      initialForkSource: source,
      isForkDraft: true,
    }));
  }

  function openEditDialog(template: TemplateView) {
    setEditorState((current) => ({
      open: true,
      key: current.key + 1,
      template,
      isForkDraft: false,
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
          ...(input.forkedFromId ? { forkedFromId: input.forkedFromId } : {}),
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
      if (!input.id) {
        setActiveTab(nextTemplate.visibility === "PRIVATE" ? "forks" : "library");
      }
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
          <div
            role="tablist"
            aria-label="模板分类"
            className="inline-flex rounded border border-border bg-muted p-0.5"
          >
            {(
              [
                { value: "library", label: "模板库" },
                { value: "forks", label: "我的 Fork" },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.value)}
                  className={
                    active
                      ? "rounded bg-surface-2 px-3 py-1 text-xs font-medium text-foreground shadow-sm"
                      : "rounded px-3 py-1 text-xs text-muted-foreground hover:text-foreground"
                  }
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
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

        <p className="text-xs text-muted-foreground">
          {activeTab === "library"
            ? "原创模板将在所属部门（或全团队公共）模板库中共享复用，也可基于他人模板 Fork 个人副本。"
            : "个人 Fork 模板仅自己可见，不会进入公共模板库，可在新建项目时选用。"}
        </p>

        <div className="divide-y divide-border border-y border-border">
          {visibleTemplates.map((template) => {
            const creatorLabel = template.ownerName
              ? actorId && template.ownerId === actorId
                ? "我创建"
                : `${template.ownerName} 创建`
              : null;

            return (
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
                        <span className="rounded-full bg-brand-muted px-2 py-0.5 text-xs font-medium text-brand">
                          {visibilityBadgeLabel(template)}
                        </span>
                        {creatorLabel ? (
                          <span className="text-xs text-muted-foreground">
                            {creatorLabel}
                          </span>
                        ) : null}
                        {template.visibility === "PRIVATE" ? (
                          <span className="text-xs text-muted-foreground">
                            {template.forkedFromName
                              ? `基于「${template.forkedFromName}」Fork`
                              : "Fork 副本（原模板已删除）"}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                        {template.description || fallbackDescription(template)}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {template.visibility !== "PRIVATE" ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="rounded-md"
                            aria-label={`Fork 模板：${template.name}`}
                            onClick={() => openForkDialog(template)}
                          >
                            <GitFork aria-hidden="true" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Fork 为个人模板</TooltipContent>
                      </Tooltip>
                    ) : null}

                    {template.canManage ? (
                      <>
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
                                {template.visibility === "PRIVATE" ? (
                                  <>
                                    删除“{template.name}”后不能恢复。
                                    <strong>已有项目不受影响</strong>
                                    ，项目节点在创建时已独立复制。
                                  </>
                                ) : (
                                  <>
                                    删除“{template.name}”后不能恢复。
                                    <strong>已有项目不受影响</strong>
                                    ，他人的 Fork 副本也会保留（节点在创建时已独立复制）。
                                  </>
                                )}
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
                      </>
                    ) : null}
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
            );
          })}

          {!visibleTemplates.length ? (
            activeTab === "library" ? (
              <EmptyState
                className="m-4 rounded-lg border border-dashed border-border"
                title="暂无原创模板"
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
            ) : (
              <EmptyState
                className="m-4 rounded-lg border border-dashed border-border"
                title="还没有 Fork 的个人模板"
                description="可在模板库中点击 Fork，或在新建模板时选择已有原创模板"
              >
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3 rounded-md"
                  onClick={() => setActiveTab("library")}
                >
                  查看模板库
                </Button>
              </EmptyState>
            )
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
              {editorState.template
                ? "编辑模板"
                : editorState.isForkDraft
                  ? "Fork 模板"
                  : "新建模板"}
            </DialogTitle>
          </DialogHeader>
          <TemplateEditor
            key={editorState.key}
            template={editorState.template}
            actorId={actorId}
            role={role}
            forkSources={!editorState.template ? libraryTemplates : undefined}
            initialForkSource={editorState.initialForkSource}
            onForkSourceChange={(isFork) =>
              setEditorState((current) => ({ ...current, isForkDraft: isFork }))
            }
            onSave={save}
          />
        </DialogContent>
      </Dialog>
    </TooltipProvider>
  );
}
