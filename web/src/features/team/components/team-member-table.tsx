"use client";

import {
  KeyRound,
  LoaderCircle,
  Power,
  PowerOff,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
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
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  createUserAction,
  deleteUserAction,
  resetPasswordAction,
  setUserActiveAction,
  updateUserRoleAction,
  type CreateUserAction,
  type DeleteUserAction,
  type ResetPasswordAction,
  type SetUserActiveAction,
  type UpdateUserRoleAction,
} from "@/features/team/user-actions";
import type { TeamUser } from "@/features/team/server/user-service";
import { passwordSchema, roleSchema } from "@/features/team/user-schemas";
import { TeamMemberDialog } from "./team-member-dialog";

export type TeamUserActions = {
  createUser: CreateUserAction;
  updateUserRole: UpdateUserRoleAction;
  resetPassword: ResetPasswordAction;
  setUserActive: SetUserActiveAction;
  deleteUser: DeleteUserAction;
};

const defaultActions: TeamUserActions = {
  createUser: createUserAction,
  updateUserRole: updateUserRoleAction,
  resetPassword: resetPasswordAction,
  setUserActive: setUserActiveAction,
  deleteUser: deleteUserAction,
};

const roleLabels = { MEMBER: "成员", SUPERVISOR: "主管", ADMIN: "管理员" } as const;

type MemberDialogProps = {
  user: TeamUser;
  action: UpdateUserRoleAction | ResetPasswordAction;
  mode: "role" | "password";
};

function MemberEditDialog({ user, action, mode }: MemberDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();
  const [role, setRole] = useState<TeamUser["role"]>(user.role);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const value = formData.get(mode);
    const parsed = mode === "role" ? roleSchema.safeParse(value) : passwordSchema.safeParse(value);
    if (!parsed.success) {
      setMessage(
        mode === "role"
          ? "请选择有效角色"
          : (parsed.error.issues[0]?.message ?? "请填写有效密码"),
      );
      return;
    }

    setPending(true);
    setMessage(undefined);
    try {
      const result =
        mode === "role"
          ? await (action as UpdateUserRoleAction)({
              userId: user.id,
              role: parsed.data as TeamUser["role"],
            })
          : await (action as ResetPasswordAction)({
              userId: user.id,
              password: parsed.data,
            });
      if (!result.ok) {
        if (isUnauthenticatedActionResult(result)) {
          redirectToLogin();
          return;
        }
        setMessage(result.message);
        return;
      }
      setOpen(false);
      router.refresh();
    } catch {
      setMessage("提交失败，请稍后重试");
    } finally {
      setPending(false);
    }
  }

  const roleMode = mode === "role";
  return (
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) setMessage(undefined);
          else setRole(user.role);
        }}
      >
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        title={roleMode ? "修改角色" : "重置密码"}
        aria-label={roleMode ? `修改${user.name}的角色` : `重置${user.name}的密码`}
        onClick={() => setOpen(true)}
      >
        {roleMode ? <ShieldCheck /> : <KeyRound />}
      </Button>
      <DialogContent className="rounded-md sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{roleMode ? "修改角色" : "重置密码"}</DialogTitle>
          <DialogDescription>
            {roleMode ? `调整 ${user.name} 的团队角色。` : `为 ${user.name} 设置新的登录密码。`}
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" noValidate onSubmit={handleSubmit}>
          {roleMode ? (
            <div className="grid gap-1.5">
              <Label htmlFor={`member-role-${user.id}`}>新角色</Label>
              <Select
                value={role}
                onValueChange={(value) => setRole(value as TeamUser["role"])}
              >
                <SelectTrigger
                  type="button"
                  id={`member-role-${user.id}`}
                  className="h-8 w-full"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="MEMBER">成员</SelectItem>
                  <SelectItem value="SUPERVISOR">主管</SelectItem>
                  <SelectItem value="ADMIN">管理员</SelectItem>
                </SelectContent>
              </Select>
              <input type="hidden" name="role" value={role} />
            </div>
          ) : (
            <div className="grid gap-1.5">
              <Label htmlFor={`member-password-${user.id}`}>新密码</Label>
              <Input
                id={`member-password-${user.id}`}
                name="password"
                type="password"
                minLength={10}
                maxLength={100}
                autoComplete="new-password"
              />
            </div>
          )}
          {message ? (
            <p role="alert" className="text-sm text-destructive">
              {message}
            </p>
          ) : null}
          <DialogFooter className="rounded-b-md">
            <DialogClose asChild>
              <Button type="button" variant="outline" disabled={pending}>
                取消
              </Button>
            </DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? <LoaderCircle className="animate-spin" data-icon="inline-start" /> : null}
              {roleMode ? "保存角色" : "确认重置"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ActivationDialog({ user, action }: { user: TeamUser; action: SetUserActiveAction }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();
  const nextActive = !user.active;
  const verb = nextActive ? "启用" : "停用";

  async function confirm() {
    setPending(true);
    setMessage(undefined);
    try {
      const result = await action({ userId: user.id, active: nextActive });
      if (!result.ok) {
        if (isUnauthenticatedActionResult(result)) {
          redirectToLogin();
          return;
        }
        setMessage(result.message);
        return;
      }
      setOpen(false);
      router.refresh();
    } catch {
      setMessage("提交失败，请稍后重试");
    } finally {
      setPending(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) setMessage(undefined);
      }}
    >
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        title={`${verb}账号`}
        aria-label={`${verb}${user.name}`}
        onClick={() => setOpen(true)}
      >
        {nextActive ? <Power /> : <PowerOff />}
      </Button>
      <AlertDialogContent className="rounded-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{verb}账号</AlertDialogTitle>
          <AlertDialogDescription>
            {nextActive
              ? `确认恢复 ${user.name} 的登录权限？`
              : `停用后 ${user.name} 将无法新登录。现有 JWT 会话不会立即失效。`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {message ? (
          <p role="alert" className="text-sm text-destructive">
            {message}
          </p>
        ) : null}
        <AlertDialogFooter className="rounded-b-md">
          <AlertDialogCancel disabled={pending}>取消</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            onClick={(event) => {
              event.preventDefault();
              void confirm();
            }}
          >
            {pending ? "正在提交" : `确认${verb}`}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function DeleteDialog({ user, action }: { user: TeamUser; action: DeleteUserAction }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();

  async function confirm() {
    setPending(true);
    setMessage(undefined);
    try {
      const result = await action({ userId: user.id });
      if (!result.ok) {
        if (isUnauthenticatedActionResult(result)) {
          redirectToLogin();
          return;
        }
        setMessage(result.message);
        return;
      }
      setOpen(false);
      router.refresh();
    } catch {
      setMessage("提交失败，请稍后重试");
    } finally {
      setPending(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) setMessage(undefined);
      }}
    >
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        title={`删除成员`}
        aria-label={`删除${user.name}`}
        onClick={() => setOpen(true)}
      >
        <Trash2 />
      </Button>
      <AlertDialogContent className="rounded-md">
        <AlertDialogHeader>
          <AlertDialogTitle>删除成员</AlertDialogTitle>
          <AlertDialogDescription>
            确认删除 {user.name}？该成员将从团队移除，其名下的项目与审计记录保留。
          </AlertDialogDescription>
        </AlertDialogHeader>
        {message ? (
          <p role="alert" className="text-sm text-destructive">
            {message}
          </p>
        ) : null}
        <AlertDialogFooter className="rounded-b-md">
          <AlertDialogCancel disabled={pending}>取消</AlertDialogCancel>
          <AlertDialogAction
            disabled={pending}
            onClick={(event) => {
              event.preventDefault();
              void confirm();
            }}
          >
            {pending ? "正在提交" : "确认删除"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function TeamMemberTable({
  actorId,
  users,
  actions = defaultActions,
}: {
  actorId: string;
  users: TeamUser[];
  actions?: TeamUserActions;
}) {
  return (
    <section aria-labelledby="team-member-list-title">
      <div className="mb-4 flex items-center justify-between gap-4">
        <div>
          <h2 id="team-member-list-title" className="text-base font-semibold text-slate-900">
            团队成员
          </h2>
          <p className="mt-1 text-sm text-slate-600">共 {users.length} 个账号</p>
        </div>
        <TeamMemberDialog action={actions.createUser} />
      </div>
      <div className="overflow-hidden rounded-md border border-slate-200 bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>姓名</TableHead>
              <TableHead>登录账号</TableHead>
              <TableHead>角色</TableHead>
              <TableHead>状态</TableHead>
              <TableHead className="text-right">动作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((user) => {
              const isSelf = user.id === actorId;
              return (
                <TableRow key={user.id}>
                  <TableCell className="font-medium">{user.name}</TableCell>
                  <TableCell className="font-mono text-xs text-slate-600">{user.login}</TableCell>
                  <TableCell>{roleLabels[user.role]}</TableCell>
                  <TableCell>
                    <Badge variant={user.active ? "secondary" : "outline"}>
                      {user.active ? "已启用" : "已停用"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex min-w-28 justify-end gap-1">
                      {!isSelf ? (
                        <MemberEditDialog user={user} action={actions.updateUserRole} mode="role" />
                      ) : null}
                      <MemberEditDialog user={user} action={actions.resetPassword} mode="password" />
                      {!isSelf ? <ActivationDialog user={user} action={actions.setUserActive} /> : null}
                      {!isSelf ? <DeleteDialog user={user} action={actions.deleteUser} /> : null}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
