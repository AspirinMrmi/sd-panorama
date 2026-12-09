"use client";

import { useMemo, useState } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  type DragEndEvent,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  isUnauthenticatedActionResult,
  redirectToLogin,
} from "@/features/auth/client/redirect-to-login";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { TemplateActionResult } from "@/features/templates/actions";
import type { TemplateView } from "@/features/templates/server/template-queries";

export type TemplateEditorInput = {
  id?: string;
  forkedFromId?: string;
  name: string;
  description?: string;
  nodes: string[];
};

type EditableNode = { id: string; name: string };

type Props = {
  template?: TemplateView;
  actorId?: string;
  role?: "MEMBER" | "SUPERVISOR" | "ADMIN";
  forkSources?: TemplateView[];
  initialForkSource?: TemplateView;
  onForkSourceChange?: (isFork: boolean) => void;
  onSave: (input: TemplateEditorInput) => Promise<TemplateActionResult>;
};

const BLANK_FORK_SOURCE = "__blank__";

function buildForkName(sourceName: string) {
  const suffix = "（副本）";
  const maxBaseLength = 120 - suffix.length;
  return `${sourceName.slice(0, maxBaseLength)}${suffix}`;
}

function SortableNode({
  node,
  onChange,
  onDelete,
  disabled,
}: {
  node: EditableNode;
  onChange: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  disabled: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: node.id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-testid={`template-editor-row-${node.id}`}
      data-node-id={node.id}
      className={`flex items-center gap-2 border-b border-border bg-surface-2 px-2 py-2 ${
        isDragging ? "z-10 shadow-sm" : ""
      }`}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="shrink-0 rounded-md text-muted-foreground"
            aria-label={`拖动排序：${node.name || "未命名节点"}`}
            disabled={disabled}
            {...attributes}
            {...listeners}
          >
            <GripVertical aria-hidden="true" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>拖动排序</TooltipContent>
      </Tooltip>
      <Input
        aria-label="节点名称"
        className="h-8 rounded-md"
        value={node.name}
        maxLength={80}
        disabled={disabled}
        onChange={(event) => onChange(node.id, event.target.value)}
      />
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="shrink-0 rounded-md text-red-600"
            aria-label={`移除节点：${node.name || "未命名节点"}`}
            disabled={disabled}
            onClick={() => onDelete(node.id)}
          >
            <Trash2 aria-hidden="true" />
          </Button>
        </TooltipTrigger>
        <TooltipContent>移除节点</TooltipContent>
      </Tooltip>
    </div>
  );
}

export function TemplateEditor({
  template,
  actorId,
  role,
  forkSources,
  initialForkSource,
  onForkSourceChange,
  onSave,
}: Props) {
  const isCreateMode = !template;
  const [forkedFromId, setForkedFromId] = useState<string | undefined>(
    isCreateMode ? initialForkSource?.id : undefined,
  );
  const [name, setName] = useState(
    template?.name ??
      (initialForkSource ? buildForkName(initialForkSource.name) : ""),
  );
  const [description, setDescription] = useState(
    template?.description ?? initialForkSource?.description ?? "",
  );
  const [nodes, setNodes] = useState<EditableNode[]>(
    template?.nodes.map((node) => ({ id: node.id, name: node.name })) ??
      initialForkSource?.nodes.map((node, index) => ({
        id: `fork-${initialForkSource.id}-${index}`,
        name: node.name,
      })) ??
      [],
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // Present colleagues' shared templates before the user's own originals.
  const sortedForkSources = useMemo(() => {
    if (!forkSources?.length) return [];
    const others: TemplateView[] = [];
    const own: TemplateView[] = [];
    for (const source of forkSources) {
      if (actorId && source.ownerId === actorId) {
        own.push(source);
      } else {
        others.push(source);
      }
    }
    return [...others, ...own];
  }, [forkSources, actorId]);

  function handleForkSourceSelect(value: string) {
    if (value === BLANK_FORK_SOURCE) {
      setForkedFromId(undefined);
      setName("");
      setDescription("");
      setNodes([]);
      setError(null);
      onForkSourceChange?.(false);
      return;
    }

    const source = sortedForkSources.find((item) => item.id === value);
    if (!source) return;

    const stamp = Date.now();
    setForkedFromId(source.id);
    setName(buildForkName(source.name));
    setDescription(source.description ?? "");
    setNodes(
      source.nodes.map((node, index) => ({
        id: `fork-${source.id}-${index}-${stamp}`,
        name: node.name,
      })),
    );
    setError(null);
    onForkSourceChange?.(true);
  }

  function nodeName(id: string | number) {
    return nodes.find((node) => node.id === String(id))?.name || "未命名节点";
  }

  function nodePosition(id: string | number) {
    const position = nodes.findIndex((node) => node.id === String(id));
    return position < 0 ? null : position + 1;
  }

  function addNode() {
    setNodes((current) => [
      ...current,
      { id: `new-node-${Date.now()}-${current.length}`, name: "" },
    ]);
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = nodes.findIndex((node) => node.id === active.id);
    const newIndex = nodes.findIndex((node) => node.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    setNodes((current) => arrayMove(current, oldIndex, newIndex));
  }

  async function save() {
    const trimmedName = name.trim();
    const trimmedDescription = description.trim();
    const trimmedNodes = nodes.map((node) => node.name.trim());
    if (!trimmedName || !trimmedNodes.length || trimmedNodes.some((node) => !node)) {
      setError("请填写模板名称并至少保留一个节点");
      return;
    }

    setPending(true);
    setError(null);
    try {
      const result = await onSave({
        ...(template ? { id: template.id } : {}),
        ...(forkedFromId && isCreateMode ? { forkedFromId } : {}),
        name: trimmedName,
        description: trimmedDescription || undefined,
        nodes: trimmedNodes,
      });
      if (!result.ok) {
        if (isUnauthenticatedActionResult(result)) {
          redirectToLogin();
          return;
        }
        setError(result.message);
        toast.error(result.message);
        return;
      }
      if (result.refreshFailed) {
        toast.warning("模板已保存，列表刷新稍后完成");
      } else {
        toast.success("模板已保存");
      }
    } catch {
      toast.error("操作失败，请重试");
    } finally {
      setPending(false);
    }
  }

  const accessibility = {
    screenReaderInstructions: {
      draggable:
        "按空格键选中节点，使用方向键调整位置，再按空格键放置，按 Escape 键取消。",
    },
    announcements: {
      onDragStart: ({ active }: { active: { id: string | number } }) =>
        `已选中“${nodeName(active.id)}”。使用方向键调整位置。`,
      onDragOver: ({
        active,
        over,
      }: {
        active: { id: string | number };
        over: { id: string | number } | null;
      }) => {
        const position = over ? nodePosition(over.id) : null;
        return position
          ? `正在移动“${nodeName(active.id)}”，当前位置第 ${position} 位。`
          : `“${nodeName(active.id)}”已移出可排序区域。`;
      },
      onDragEnd: ({
        active,
        over,
      }: {
        active: { id: string | number };
        over: { id: string | number } | null;
      }) => {
        const position = over ? nodePosition(over.id) : null;
        return position
          ? `已将“${nodeName(active.id)}”放到第 ${position} 位。`
          : `已放下“${nodeName(active.id)}”。`;
      },
      onDragCancel: ({ active }: { active: { id: string | number } }) =>
        `已取消移动“${nodeName(active.id)}”。`,
    },
  };

  return (
    <TooltipProvider>
      <div className="space-y-3">
        {isCreateMode && sortedForkSources.length > 0 ? (
          <div className="space-y-1">
            <label
              htmlFor="template-fork-source"
              className="text-xs font-medium text-foreground"
            >
              基于已有模板 Fork（可选）
            </label>
            <Select
              value={forkedFromId ?? BLANK_FORK_SOURCE}
              disabled={pending}
              onValueChange={handleForkSourceSelect}
            >
              <SelectTrigger
                type="button"
                id="template-fork-source"
                aria-label="基于已有模板 Fork"
                className="h-9 w-full rounded-md bg-surface-2 text-sm"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={BLANK_FORK_SOURCE}>
                  从空白新建（原创模板）
                </SelectItem>
                {sortedForkSources.map((src) => (
                  <SelectItem key={src.id} value={src.id}>
                    {src.name}（
                    {actorId && src.ownerId === actorId
                      ? "我"
                      : src.ownerName || "团队公共"}{" "}
                    · {src.nodes.length} 节点）
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}

        {isCreateMode ? (
          <p className="rounded-md bg-muted/60 px-2.5 py-1.5 text-xs text-muted-foreground">
            {forkedFromId
              ? "Fork 模板 · 仅自己可见，新建项目时可选用，不进入模板库"
              : role === "ADMIN"
                ? "原创模板 · 保存后将在全团队模板库共享复用"
                : "原创模板 · 保存后将在本部门模板库共享复用"}
          </p>
        ) : null}

        <Input
          aria-label="模板名称"
          className="h-9 rounded-md"
          value={name}
          maxLength={120}
          disabled={pending}
          placeholder="输入模板名称"
          onChange={(event) => setName(event.target.value)}
        />
        <div className="space-y-1">
          <label htmlFor="template-description" className="text-xs font-medium text-foreground">
            模板描述
          </label>
          <Textarea
            id="template-description"
            aria-label="模板描述"
            className="min-h-16 resize-y rounded-md"
            value={description}
            maxLength={500}
            disabled={pending}
            placeholder="补充说明该模板的适用场景或节点顺序含义（可选）"
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          责任信息在项目中单独维护，可设置责任类型、需 SD 跟进和仅作为上下文。
        </p>
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
          accessibility={accessibility}
        >
          <SortableContext
            items={nodes.map((node) => node.id)}
            strategy={verticalListSortingStrategy}
          >
            <div className="max-h-72 overflow-y-auto border border-border">
              {nodes.map((node) => (
                <SortableNode
                  key={node.id}
                  node={node}
                  disabled={pending}
                  onChange={(id, nextName) =>
                    setNodes((current) =>
                      current.map((item) =>
                        item.id === id ? { ...item, name: nextName } : item,
                      ),
                    )
                  }
                  onDelete={(id) =>
                    setNodes((current) => current.filter((item) => item.id !== id))
                  }
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
        <div className="flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-md"
            disabled={pending || nodes.length >= 20}
            onClick={addNode}
          >
            <Plus aria-hidden="true" />
            添加节点
          </Button>
          <Button
            type="button"
            size="sm"
            className="rounded-md"
            disabled={pending}
            // dnd-kit can suppress the click after a pointer activation on a drag handle.
            onPointerUp={() => void save()}
            onClick={(event) => {
              if (event.detail === 0) void save();
            }}
          >
            保存模板
          </Button>
        </div>
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
      </div>
    </TooltipProvider>
  );
}
