"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TeamMemberDialog, type ManagerOption } from "./team-member-dialog";
import {
  MemberRowActions,
  defaultActions,
  type DepartmentOption,
  type TeamUserActions,
} from "./member-row-actions";
import { RoleBadge, MemberStatusBadge } from "./member-badges";
import type { TeamUser } from "@/features/team/server/user-service";
import type { Actor } from "@/lib/authorization";

function SortableMemberRow({
  user,
  actorId,
  actorRole,
  actions,
  departments,
  managers,
}: {
  user: TeamUser;
  actorId: string;
  actorRole: Actor["role"];
  actions: TeamUserActions;
  departments: DepartmentOption[];
  managers: ManagerOption[];
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: user.id });

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    ...(isDragging ? { zIndex: 20, position: "relative" } : {}),
  };

  return (
    <TableRow
      ref={setNodeRef}
      style={style}
      className={isDragging ? "bg-muted" : undefined}
    >
      <TableCell className="w-9 px-2">
        <button
          type="button"
          aria-label={`拖动排序 ${user.name}`}
          className="flex size-7 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground active:cursor-grabbing"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" />
        </button>
      </TableCell>
      <TableCell className="font-medium">{user.name}</TableCell>
      <TableCell className="font-mono text-xs text-muted-foreground">{user.login}</TableCell>
      <TableCell>
        <RoleBadge role={user.role} />
      </TableCell>
      <TableCell>
        <MemberStatusBadge active={user.active} />
      </TableCell>
      <TableCell>
        <MemberRowActions
          user={user}
          actorId={actorId}
          actorRole={actorRole}
          actions={actions}
          departments={departments}
          managers={managers}
        />
      </TableCell>
    </TableRow>
  );
}

function SortableMemberList({
  actorId,
  actorRole,
  users,
  actions,
  departments,
  managers,
}: {
  actorId: string;
  actorRole: Actor["role"];
  users: TeamUser[];
  actions: TeamUserActions;
  departments: DepartmentOption[];
  managers: ManagerOption[];
}) {
  const router = useRouter();
  // 初始顺序来自 props；拖拽时本地乐观更新。组件因 key 变化而在
  // 服务端重排/增删后重新挂载时，items 会重新从新的 users 初始化。
  const [items, setItems] = useState<TeamUser[]>(users);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = items.findIndex((user) => user.id === active.id);
    const newIndex = items.findIndex((user) => user.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;

    const next = arrayMove(items, oldIndex, newIndex);
    setItems(next);

    const reorder = actions.reorderUsers;
    if (!reorder) return;
    const result = await reorder({ userIds: next.map((user) => user.id) });
    if (result.ok) {
      router.refresh();
    }
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-9" />
            <TableHead>姓名</TableHead>
            <TableHead>登录账号</TableHead>
            <TableHead>角色</TableHead>
            <TableHead>状态</TableHead>
            <TableHead className="text-right">动作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <SortableContext
            items={items.map((user) => user.id)}
            strategy={verticalListSortingStrategy}
          >
            {items.map((user) => (
              <SortableMemberRow
                key={user.id}
                user={user}
                actorId={actorId}
                actorRole={actorRole}
                actions={actions}
                departments={departments}
                managers={managers}
              />
            ))}
          </SortableContext>
        </TableBody>
      </Table>
    </DndContext>
  );
}

export function TeamMemberTable({
  actorId,
  actorRole,
  users,
  actions = defaultActions,
  departments = [],
  managers = [],
}: {
  actorId: string;
  actorRole: Actor["role"];
  users: TeamUser[];
  actions?: TeamUserActions;
  departments?: DepartmentOption[];
  managers?: ManagerOption[];
}) {
  const canAssignAdmin = actorRole === "ADMIN";
  return (
    <section aria-labelledby="team-member-list-title">
      <div className="mb-4 flex items-center justify-between gap-4">
        <div>
          <h2 id="team-member-list-title" className="text-base font-semibold text-foreground">
            团队成员
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            共 {users.length} 个账号
            {users.length > 1 ? "，拖拽左侧手柄可调整顺序" : ""}
          </p>
        </div>
        <TeamMemberDialog
          action={actions.createUser}
          canAssignAdmin={canAssignAdmin}
          actorRole={actorRole}
          managers={managers}
          departments={departments}
        />
      </div>
      <div className="overflow-hidden rounded-md border border-border bg-surface-2">
        <SortableMemberList
          key={users.map((user) => user.id).join("|")}
          actorId={actorId}
          actorRole={actorRole}
          users={users}
          actions={actions}
          departments={departments}
          managers={managers}
        />
      </div>
    </section>
  );
}
