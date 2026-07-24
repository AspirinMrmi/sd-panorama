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
import type { Actor } from "@/lib/authorization";

const MANAGER_NONE = "__none__";

export type ManagerOption = { id: string; name: string };

export function TeamMemberDialog({
  action,
  canAssignAdmin = false,
  actorRole,
  managers = [],
}: {
  action: CreateUserAction;
  canAssignAdmin?: boolean;
  actorRole?: Actor["role"];
  managers?: ManagerOption[];
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();
  const [role, setRole] = useState("MEMBER");
  const [managerId, setManagerId] = useState(MANAGER_NONE);

  function resetFormState() {
    setMessage(undefined);
    setRole("MEMBER");
    setManagerId(MANAGER_NONE);
    formRef.current?.reset();
  }

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) resetFormState();
  }

  // 仅超管在创建「成员」时可选派直属主管；主管创建成员自动归属到自己。
  const showManagerSelect =
    actorRole === "ADMIN" && role === "MEMBER" && managers.length > 0;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const submittedManager =
      formData.get("managerId") && formData.get("managerId") !== MANAGER_NONE
        ? (formData.get("managerId") as string)
        : undefined;
    const parsed = createUserSchema.safeParse({
      name: formData.get("name"),
      login: formData.get("login"),
      password: formData.get("password"),
      role: formData.get("role"),
      managerId: submittedManager,
    });
    if (!parsed.success) {
      const passwordIssue = parsed.error.issues.find(
        (issue) => issue.path[0] === "password",
      );
      const managerIssue = parsed.error.issues.find(
        (issue) => issue.path[0] === "managerId",
      );
      setMessage(
        managerIssue?.message ??
          passwordIssue?.message ??
          "请填写有效的姓名、登录账号、密码和角色",
      );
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
                // 切到非成员角色时清掉已选主管，避免误提交。
                if (value !== "MEMBER") setManagerId(MANAGER_NONE);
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
          {showManagerSelect ? (
            <div className="grid gap-1.5">
              <Label htmlFor="team-member-manager">直属主管</Label>
              <Select value={managerId} onValueChange={setManagerId}>
                <SelectTrigger type="button" id="team-member-manager" className="h-8 w-full">
                  <SelectValue placeholder="未指派（稍后在组织架构中调整）" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={MANAGER_NONE}>未指派</SelectItem>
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
