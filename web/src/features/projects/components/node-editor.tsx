"use client";

import { useState } from "react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical, Plus, Save, Trash2 } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  addProjectNodeAction,
  deleteProjectNodeAction,
  reorderProjectNodesAction,
  updateProjectNodeAction,
  type AddProjectNodeAction,
  type DeleteProjectNodeAction,
  type ReorderProjectNodesAction,
  type UpdateProjectNodeAction,
} from "@/features/projects/manage-actions";
import type { ProjectTimelineNodeView } from "@/features/projects/server/project-queries";

type MemberOption = { id: string; name: string };

type Props = {
  projectId: string;
  projectVersion: number;
  nodes: ProjectTimelineNodeView[];
  members: MemberOption[];
  addAction?: AddProjectNodeAction;
  updateAction?: UpdateProjectNodeAction;
  deleteAction?: DeleteProjectNodeAction;
  reorderAction?: ReorderProjectNodesAction;
  readOnly?: boolean;
  onCommitted?: (
    projectVersion: number,
    nodes: ProjectTimelineNodeView[],
  ) => void;
};

type EditableValues = Pick<
  ProjectTimelineNodeView,
  | "name"
  | "responsibleUserId"
  | "responsibleParty"
  | "requiresSdFollowUp"
  | "contextOnly"
>;

function IconTooltip({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function SortableNodeRow({
  node,
  members,
  pending,
  readOnly = false,
  onSave,
  onDelete,
}: {
  node: ProjectTimelineNodeView;
  members: MemberOption[];
  pending: boolean;
  readOnly?: boolean;
  onSave: (nodeId: string, values: EditableValues) => Promise<void>;
  onDelete: (node: ProjectTimelineNodeView) => Promise<void>;
}) {
  const [values, setValues] = useState<EditableValues>({
    name: node.name,
    responsibleUserId: node.responsibleUserId,
    responsibleParty: node.responsibleParty,
    requiresSdFollowUp: node.requiresSdFollowUp,
    contextOnly: node.contextOnly,
  });
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: node.id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-testid={`node-editor-row-${node.id}`}
      data-node-id={node.id}
      className={`grid grid-cols-[32px_minmax(130px,1.2fr)_minmax(120px,1fr)_minmax(120px,1fr)_106px_106px_64px] items-center gap-2 border-b border-border bg-surface-2 px-2 py-2 ${
        isDragging ? "z-10 shadow-md" : ""
      }`}
    >
      {readOnly ? (
        <span aria-hidden="true" />
      ) : (
        <IconTooltip label="拖动排序">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="cursor-grab rounded-md text-muted-foreground active:cursor-grabbing"
            aria-label={`拖动排序：${node.name}`}
            {...attributes}
            {...listeners}
          >
            <GripVertical aria-hidden="true" />
          </Button>
        </IconTooltip>
      )}
      <Input
        aria-label="节点名称"
        value={values.name}
        maxLength={120}
        disabled={readOnly}
        onChange={(event) =>
          setValues((current) => ({ ...current, name: event.target.value }))
        }
        className="h-8 rounded-md"
      />
      <Select
        value={values.responsibleUserId ?? "__none__"}
        disabled={readOnly}
        onValueChange={(value) =>
          setValues((current) => ({
            ...current,
            responsibleUserId: value === "__none__" ? null : value,
          }))
        }
      >
        <SelectTrigger type="button" aria-label="内部责任人" className="h-8 w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__none__">未指定</SelectItem>
          {members.map((member) => (
            <SelectItem key={member.id} value={member.id}>
              {member.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Input
        aria-label="外部责任方"
        value={values.responsibleParty ?? ""}
        maxLength={120}
        placeholder="如：客户医学部"
        disabled={readOnly}
        onChange={(event) =>
          setValues((current) => ({
            ...current,
            responsibleParty: event.target.value || null,
          }))
        }
        className="h-8 rounded-md"
      />
      <label className="flex items-center gap-1.5 whitespace-nowrap text-[11px] text-muted-foreground">
        <input
          type="checkbox"
          checked={values.requiresSdFollowUp}
          disabled={readOnly}
          onChange={(event) =>
            setValues((current) => ({
              ...current,
              requiresSdFollowUp: event.target.checked,
            }))
          }
          className="size-4 rounded border-border"
        />
        需要 SD 跟进
      </label>
      <label className="flex items-center gap-1.5 whitespace-nowrap text-[11px] text-muted-foreground">
        <input
          type="checkbox"
          checked={values.contextOnly}
          disabled={readOnly}
          onChange={(event) =>
            setValues((current) => ({
              ...current,
              contextOnly: event.target.checked,
            }))
          }
          className="size-4 rounded border-border"
        />
        仅作为上下文
      </label>
      {readOnly ? (
        <span aria-hidden="true" />
      ) : (
      <div className="flex items-center justify-end gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="rounded-md text-brand"
          aria-label={`保存节点：${node.name}`}
          title="保存节点"
          disabled={pending || !values.name.trim()}
          onClick={() => onSave(node.id, values)}
        >
          <Save aria-hidden="true" />
        </Button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="rounded-md text-red-600"
              aria-label={`删除节点：${node.name}`}
              title="删除节点"
              disabled={pending}
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent className="rounded-lg">
            <AlertDialogHeader>
              <AlertDialogTitle>确认删除节点？</AlertDialogTitle>
              <AlertDialogDescription>
                删除“{node.name}”后无法恢复，其他节点顺序保持不变。
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="rounded-b-lg">
              <AlertDialogCancel>取消</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => onDelete(node)}
              >
                确认删除
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
      )}
    </div>
  );
}

export function NodeEditor({
  projectId,
  projectVersion,
  nodes: initialNodes,
  members,
  addAction = addProjectNodeAction,
  updateAction = updateProjectNodeAction,
  deleteAction = deleteProjectNodeAction,
  reorderAction = reorderProjectNodesAction,
  readOnly = false,
  onCommitted,
}: Props) {
  const [nodes, setNodes] = useState(initialNodes);
  const [version, setVersion] = useState(projectVersion);
  const [newNodeName, setNewNodeName] = useState("");
  const [pending, setPending] = useState(false);
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function commit(
    nextVersion: number,
    nextNodes: ProjectTimelineNodeView[],
  ) {
    setVersion(nextVersion);
    setNodes(nextNodes);
    onCommitted?.(nextVersion, nextNodes);
  }

  async function addNode() {
    if (readOnly) return;
    const name = newNodeName.trim();
    if (!name) return;
    setPending(true);
    try {
      const response = await addAction({
        projectId,
        expectedVersion: version,
        name,
      });
      if (!response.ok) {
        if (isUnauthenticatedActionResult(response)) {
          redirectToLogin();
          return;
        }
        toast.error(response.message);
        return;
      }
      const member = members.find(
        (item) => item.id === response.result.node.responsibleUserId,
      );
      const node: ProjectTimelineNodeView = {
        ...response.result.node,
        responsibleUserName: member?.name ?? null,
        plannedCompletedAt:
          response.result.node.plannedCompletedAt?.toISOString() ?? null,
        actualCompletedAt:
          response.result.node.actualCompletedAt?.toISOString() ?? null,
      };
      commit(response.result.projectVersion, [...nodes, node]);
      setNewNodeName("");
    } catch {
      toast.error("操作失败，请重试");
    } finally {
      setPending(false);
    }
  }

  async function saveNode(nodeId: string, values: EditableValues) {
    setPending(true);
    try {
      const response = await updateAction({
        projectId,
        nodeId,
        expectedVersion: version,
        ...values,
      });
      if (!response.ok) {
        if (isUnauthenticatedActionResult(response)) {
          redirectToLogin();
          return;
        }
        toast.error(response.message);
        return;
      }
      const responsibleUserName =
        members.find(
          (member) => member.id === response.result.node.responsibleUserId,
        )?.name ?? null;
      const nextNodes = nodes.map((node) =>
        node.id === nodeId
          ? {
              ...node,
              ...response.result.node,
              responsibleUserName,
              plannedCompletedAt:
                response.result.node.plannedCompletedAt?.toISOString() ?? null,
              actualCompletedAt:
                response.result.node.actualCompletedAt?.toISOString() ?? null,
            }
          : node,
      );
      commit(response.result.projectVersion, nextNodes);
      toast.success("节点已保存");
    } catch {
      toast.error("操作失败，请重试");
    } finally {
      setPending(false);
    }
  }

  async function confirmDelete(target: ProjectTimelineNodeView) {
    setPending(true);
    try {
      const response = await deleteAction({
        projectId,
        nodeId: target.id,
        expectedVersion: version,
      });
      if (!response.ok) {
        if (isUnauthenticatedActionResult(response)) {
          redirectToLogin();
          return;
        }
        toast.error(response.message);
        return;
      }
      commit(
        response.result.projectVersion,
        nodes.filter((node) => node.id !== response.result.deletedNodeId),
      );
    } catch {
      toast.error("操作失败，请重试");
    } finally {
      setPending(false);
    }
  }

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = nodes.findIndex((node) => node.id === active.id);
    const newIndex = nodes.findIndex((node) => node.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const previousNodes = nodes;
    const reordered = arrayMove(nodes, oldIndex, newIndex).map((node, index) => ({
      ...node,
      sortOrder: (index + 1) * 100,
    }));
    setNodes(reordered);
    setPending(true);
    try {
      const response = await reorderAction({
        projectId,
        expectedVersion: version,
        orderedIds: reordered.map((node) => node.id),
      });
      if (!response.ok) {
        setNodes(previousNodes);
        if (isUnauthenticatedActionResult(response)) {
          redirectToLogin();
          return;
        }
        toast.error(response.message);
        return;
      }
      commit(response.result.projectVersion, reordered);
    } catch {
      setNodes(previousNodes);
      toast.error("操作失败，请重试");
    } finally {
      setPending(false);
    }
  }

  function nodeName(id: string | number) {
    return nodes.find((node) => node.id === String(id))?.name ?? "当前节点";
  }

  function nodePosition(id: string | number) {
    const index = nodes.findIndex((node) => node.id === String(id));
    return index >= 0 ? index + 1 : null;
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
        {readOnly ? (
          <p className="border-b border-border pb-3 text-xs text-muted-foreground">
            仅可查看，无编辑权限
          </p>
        ) : (
          <div className="flex gap-2 border-b border-border pb-3">
            <Input
              aria-label="新节点名称"
              value={newNodeName}
              maxLength={120}
              placeholder="输入新节点名称"
              onChange={(event) => setNewNodeName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  void addNode();
                }
              }}
              className="h-8 rounded-md"
            />
            <Button
              type="button"
              size="sm"
              className="rounded-md"
              disabled={pending || !newNodeName.trim()}
              onClick={addNode}
            >
              <Plus aria-hidden="true" />
              新增节点
            </Button>
          </div>
        )}

        <div className="overflow-x-auto border border-border">
          <div className="min-w-[850px]">
            <div className="grid h-8 grid-cols-[32px_minmax(130px,1.2fr)_minmax(120px,1fr)_minmax(120px,1fr)_106px_106px_64px] items-center gap-2 border-b border-border bg-muted px-2 text-[10px] font-semibold text-muted-foreground">
              <span />
              <span>节点名称</span>
              <span>内部责任人</span>
              <span>外部责任方</span>
              <span>跟进</span>
              <span>上下文</span>
              <span className="text-right">操作</span>
            </div>
            {nodes.length > 0 ? (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                accessibility={accessibility}
                onDragEnd={handleDragEnd}
              >
                <SortableContext
                  items={nodes.map((node) => node.id)}
                  strategy={verticalListSortingStrategy}
                >
                  {nodes.map((node) => (
                    <SortableNodeRow
                      key={node.id}
                      node={node}
                      members={members}
                      pending={pending}
                      readOnly={readOnly}
                      onSave={saveNode}
                      onDelete={confirmDelete}
                    />
                  ))}
                </SortableContext>
              </DndContext>
            ) : (
              <p className="py-10 text-center text-xs text-muted-foreground">
                暂无节点，可从上方新增
              </p>
            )}
          </div>
        </div>
      </div>

    </TooltipProvider>
  );
}
