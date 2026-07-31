"use client";

import { LoaderCircle, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import {
  isUnauthenticatedActionResult,
  redirectToLogin,
} from "@/features/auth/client/redirect-to-login";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createUserSchema } from "@/features/team/user-schemas";
import type { CreateUserAction } from "@/features/team/user-actions";
import type { DepartmentOption } from "@/features/team/server/department-service";
import type { Actor } from "@/lib/authorization";

const NONE = "__none__";

export type ManagerOption = { id: string; name: string };

export function TeamMemberDialog({
  action,
  canAssignAdmin = false,
  actorRole,
  managers = [],
  departments = [],
}: {
  action: CreateUserAction;
  canAssignAdmin?: boolean;
  actorRole?: Actor["role"];
  managers?: ManagerOption[];
  departments?: DepartmentOption[];
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();
  const [role, setRole] = useState("MEMBER");
  const [managerId, setManagerId] = useState(NONE);
  const [departmentId, setDepartmentId] = useState(NONE);

  function resetFormState() {
    setMessage(undefined);
    setRole("MEMBER");
    setManagerId(NONE);
    setDepartmentId(NONE);
    formRef.current?.reset();
  }

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) resetFormState();
  }

  // 主管需选部门；成员（超管创建时）需选有部门的主管。
  const showDepartmentSelect = role === "SUPERVISOR" && departments.length > 0;
  const showManagerSelect =
    actorRole === "ADMIN" && role === "MEMBER" && managers.length > 0;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const submittedManager =
      formData.get("managerId") && formData.get("managerId") !== NONE
        ? (formData.get("managerId") as string)
        : undefined;
    const submittedDepartment =
      formData.get("departmentId") && formData.get("departmentId") !== NONE
        ? (formData.get("departmentId") as string)
        : undefined;
    const parsed = createUserSchema.safeParse({
      name: formData.get("name"),
      login: formData.get("login"),
      password: formData.get("password"),
      role: formData.get("role"),
      managerId: role === "MEMBER" ? submittedManager : undefined,
      departmentId: role === "SUPERVISOR" ? submittedDepartment : undefined,
    });
    if (!parsed.success) {
      const passwordIssue = parsed.error.issues.find(
        (issue) => issue.path[0] === "password",
      );
      setMessage(passwordIssue?.message ?? "请填写有效的姓名、登录账号、密码和角色");
      return;
    }

    // 客户端预校验：主管必填部门；超管创建成员必填主管。
    if (role === "SUPERVISOR" && !submittedDepartment) {
      setMessage("主管必须选择部门");
      return;
    }
    if (showManagerSelect && !submittedManager) {
      setMessage("成员必须选择直属主管");
      return;
    }

    setPending(true);
    setMessage(undefined);
    try {
      const result = await action(parsed.data);
      if (!result.ok) {
        if (isUnauthenticatedActionResult(result)) {
          redirectToLogin();
          return;
        }
        setMessage(result.message);
        return;
      }
      handleOpenChange(false);
      router.refresh();
    } catch {
      setMessage("提交失败，请稍后重试");
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <Plus data-icon="inline-start" />
          新增成员
        </Button>
      </DialogTrigger>
      <DialogContent className="rounded-md sm:max-w-md">
        <DialogHeader>
          <DialogTitle>新增成员</DialogTitle>
          <DialogDescription>为当前团队创建一个可登录的账号。</DialogDescription>
        </DialogHeader>
        <form ref={formRef} className="grid gap-4" noValidate onSubmit={handleSubmit}>
          <div className="grid gap-1.5">
            <Label htmlFor="team-member-name">姓名</Label>
            <Input id="team-member-name" name="name" maxLength={80} autoComplete="name" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="team-member-login">登录账号</Label>
            <Input
              id="team-member-login"
              name="login"
              minLength={3}
              maxLength={50}
              autoComplete="username"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="team-member-password">初始密码</Label>
            <PasswordInput
              id="team-member-password"
              name="password"
              minLength={10}
              maxLength={100}
              autoComplete="new-password"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="team-member-role">角色</Label>
            <Select
              value={role}
              onValueChange={(value) => {
                setRole(value);
                setManagerId(NONE);
                setDepartmentId(NONE);
              }}
            >
              <SelectTrigger type="button" id="team-member-role" className="h-8 w-full">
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
          {showDepartmentSelect ? (
            <div className="grid gap-1.5">
              <Label htmlFor="team-member-department">所属部门</Label>
              <Select value={departmentId} onValueChange={setDepartmentId}>
                <SelectTrigger type="button" id="team-member-department" className="h-8 w-full">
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
          {showManagerSelect ? (
            <div className="grid gap-1.5">
              <Label htmlFor="team-member-manager">直属主管</Label>
              <Select value={managerId} onValueChange={setManagerId}>
                <SelectTrigger type="button" id="team-member-manager" className="h-8 w-full">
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
              创建账号
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
