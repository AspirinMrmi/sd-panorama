"use client";

import {
  Building2,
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
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  assignSupervisorDepartmentAction,
  createUserAction,
  deleteUserAction,
  reorderTeamUsersAction,
  resetPasswordAction,
  setUserActiveAction,
  updateUserManagerAction,
  updateUserRoleAction,
  type AssignDepartmentAction,
  type CreateUserAction,
  type DeleteUserAction,
  type ReorderUsersAction,
  type ResetPasswordAction,
  type SetUserActiveAction,
  type UpdateUserManagerAction,
  type UpdateUserRoleAction,
} from "@/features/team/user-actions";
import type { TeamUser } from "@/features/team/server/user-service";
import { passwordSchema, roleSchema } from "@/features/team/user-schemas";
import type { ManagerOption } from "./team-member-dialog";
import type { Actor } from "@/lib/authorization";

export type DepartmentOption = { id: string; name: string };

export type TeamUserActions = {
  createUser: CreateUserAction;
  updateUserRole: UpdateUserRoleAction;
  resetPassword: ResetPasswordAction;
  setUserActive: SetUserActiveAction;
  deleteUser: DeleteUserAction;
  updateUserManager: UpdateUserManagerAction;
  reorderUsers?: ReorderUsersAction;
  assignDepartment?: AssignDepartmentAction;
};

export const defaultActions: TeamUserActions = {
  createUser: createUserAction,
  updateUserRole: updateUserRoleAction,
  resetPassword: resetPasswordAction,
  setUserActive: setUserActiveAction,
  deleteUser: deleteUserAction,
  updateUserManager: updateUserManagerAction,
  reorderUsers: reorderTeamUsersAction,
  assignDepartment: assignSupervisorDepartmentAction,
};

type MemberDialogProps = {
  user: TeamUser;
  action: UpdateUserRoleAction | ResetPasswordAction;
  mode: "role" | "password";
  canAssignAdmin?: boolean;
  departments?: DepartmentOption[];
  managers?: ManagerOption[];
};

export function MemberEditDialog({
  user,
  action,
  mode,
  canAssignAdmin = false,
  departments = [],
  managers = [],
}: MemberDialogProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();
  const [role, setRole] = useState<TeamUser["role"]>(user.role);
  const [departmentId, setDepartmentId] = useState<string>(
    user.departmentId ?? "__none__",
  );
  const [managerId, setManagerId] = useState<string>("__none__");

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) {
      setMessage(undefined);
    } else {
      setRole(user.role);
      setDepartmentId(user.departmentId ?? "__none__");
      setManagerId("__none__");
    }
  }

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

    if (mode === "role") {
      const nextRole = parsed.data as TeamUser["role"];
      // 晋升为主管需选部门；降级为成员需选主管。
      if (nextRole === "SUPERVISOR") {
        const dept = formData.get("departmentId");
        if (typeof dept !== "string" || !dept) {
          setMessage("主管必须选择部门");
          return;
        }
        setPending(true);
        setMessage(undefined);
        try {
          const result = await (action as UpdateUserRoleAction)({
            userId: user.id,
            role: nextRole,
            departmentId: dept,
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
        return;
      }

      if (nextRole === "MEMBER" && user.role !== "MEMBER") {
        const mgr = formData.get("managerId");
        if (typeof mgr !== "string" || !mgr) {
          setMessage("成员必须选择直属主管");
          return;
        }
        setPending(true);
        setMessage(undefined);
        try {
          const result = await (action as UpdateUserRoleAction)({
            userId: user.id,
            role: nextRole,
            managerId: mgr,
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
        return;
      }

      // 同角色或提升为管理员：无需额外上下文。
      setPending(true);
      setMessage(undefined);
      try {
        const result = await (action as UpdateUserRoleAction)({
          userId: user.id,
          role: nextRole,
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
      return;
    }

    // password 模式
    setPending(true);
    setMessage(undefined);
    try {
      const result = await (action as ResetPasswordAction)({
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
  const showDepartment = roleMode && role === "SUPERVISOR" && departments.length > 0;
  const showManager =
    roleMode && role === "MEMBER" && user.role !== "MEMBER" && managers.length > 0;
  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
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
            <>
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
                    {canAssignAdmin ? (
                      <SelectItem value="ADMIN">管理员</SelectItem>
                    ) : null}
                  </SelectContent>
                </Select>
                <input type="hidden" name="role" value={role} />
              </div>
              {showDepartment ? (
                <div className="grid gap-1.5">
                  <Label htmlFor={`member-department-${user.id}`}>所属部门</Label>
                  <Select value={departmentId} onValueChange={setDepartmentId}>
                    <SelectTrigger
                      type="button"
                      id={`member-department-${user.id}`}
                      className="h-8 w-full"
                    >
                      <SelectValue placeholder="请选择部门" />
                    </SelectTrigger>
                    <SelectContent>
                      {departments.map((department) => (
                        <SelectItem key={department.id} value={department.id}>
                          {department.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <input type="hidden" name="departmentId" value={departmentId} />
                </div>
              ) : null}
              {showManager ? (
                <div className="grid gap-1.5">
                  <Label htmlFor={`member-manager-${user.id}`}>直属主管</Label>
                  <Select value={managerId} onValueChange={setManagerId}>
                    <SelectTrigger
                      type="button"
                      id={`member-manager-${user.id}`}
                      className="h-8 w-full"
                    >
                      <SelectValue placeholder="请选择直属主管" />
                    </SelectTrigger>
                    <SelectContent>
                      {managers.map((manager) => (
                        <SelectItem key={manager.id} value={manager.id}>
                          {manager.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <input type="hidden" name="managerId" value={managerId} />
                </div>
              ) : null}
            </>
          ) : (
            <div className="grid gap-1.5">
              <Label htmlFor={`member-password-${user.id}`}>新密码</Label>
              <PasswordInput
                id={`member-password-${user.id}`}
                name="password"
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

/**
 * 调整主管所属部门（不影响角色）。换部门后其名下成员的派生部门自动跟随。
 */
export function SupervisorDepartmentDialog({
  user,
  departments,
  action,
}: {
  user: TeamUser;
  departments: DepartmentOption[];
  action: AssignDepartmentAction;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();
  const [departmentId, setDepartmentId] = useState<string>(
    user.departmentId ?? "__none__",
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (departmentId === "__none__") {
      setMessage("请选择部门");
      return;
    }
    setPending(true);
    setMessage(undefined);
    try {
      const result = await action({ userId: user.id, departmentId });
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
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) {
          setMessage(undefined);
          setDepartmentId(user.departmentId ?? "__none__");
        }
      }}
    >
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        title="调整部门"
        aria-label={`调整${user.name}的部门`}
        onClick={() => setOpen(true)}
      >
        <Building2 />
      </Button>
      <DialogContent className="rounded-md sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>调整部门</DialogTitle>
          <DialogDescription>
            修改 {user.name} 所属部门。其名下成员的部门将自动跟随。
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" noValidate onSubmit={handleSubmit}>
          <div className="grid gap-1.5">
            <Label htmlFor={`sup-department-${user.id}`}>部门</Label>
            <Select value={departmentId} onValueChange={setDepartmentId}>
              <SelectTrigger
                type="button"
                id={`sup-department-${user.id}`}
                className="h-8 w-full"
              >
                <SelectValue placeholder="请选择部门" />
              </SelectTrigger>
              <SelectContent>
                {departments.map((department) => (
                  <SelectItem key={department.id} value={department.id}>
                    {department.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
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
              保存
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function MemberRowActions({
  user,
  actorId,
  actorRole,
  actions = defaultActions,
  departments = [],
  managers = [],
}: {
  user: TeamUser;
  actorId: string;
  actorRole: Actor["role"];
  actions?: TeamUserActions;
  departments?: DepartmentOption[];
  managers?: ManagerOption[];
}) {
  const canAssignAdmin = actorRole === "ADMIN";
  const isSelf = user.id === actorId;
  const isAdminTarget = user.role === "ADMIN";
  // 主管不可操作管理员账号（改密码、改/删/停用均不可）。
  const supervisorBlocked = actorRole === "SUPERVISOR" && isAdminTarget;
  return (
    <div className="flex min-w-28 justify-end gap-1">
      {!isSelf && !supervisorBlocked ? (
        <MemberEditDialog
          user={user}
          action={actions.updateUserRole}
          mode="role"
          canAssignAdmin={canAssignAdmin}
          departments={departments}
          managers={managers}
        />
      ) : null}
      {!supervisorBlocked ? (
        <MemberEditDialog user={user} action={actions.resetPassword} mode="password" />
      ) : null}
      {!isSelf && !supervisorBlocked ? (
        <ActivationDialog user={user} action={actions.setUserActive} />
      ) : null}
      {!isSelf && !supervisorBlocked ? (
        <DeleteDialog user={user} action={actions.deleteUser} />
      ) : null}
    </div>
  );
}
