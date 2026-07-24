"use client";

import { LoaderCircle, UserCog } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import {
  isUnauthenticatedActionResult,
  redirectToLogin,
} from "@/features/auth/client/redirect-to-login";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { UpdateUserManagerAction } from "@/features/team/user-actions";
import type { TeamUser } from "@/features/team/server/user-service";
import type { ManagerOption } from "./team-member-dialog";

const MANAGER_NONE = "__none__";

export function ManagerAssignDialog({
  user,
  managers,
  currentManagerId,
  action,
}: {
  user: TeamUser;
  managers: ManagerOption[];
  currentManagerId: string | null;
  action: UpdateUserManagerAction;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();
  const [managerId, setManagerId] = useState<string>(
    currentManagerId ?? MANAGER_NONE,
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextManagerId = managerId === MANAGER_NONE ? null : managerId;
    setPending(true);
    setMessage(undefined);
    try {
      const result = await action({ userId: user.id, managerId: nextManagerId });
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
          setManagerId(currentManagerId ?? MANAGER_NONE);
        }
      }}
    >
      <Button
        type="button"
        size="icon-sm"
        variant="ghost"
        title="调整主管"
        aria-label={`调整${user.name}的直属主管`}
        onClick={() => setOpen(true)}
      >
        <UserCog />
      </Button>
      <DialogContent className="rounded-md sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>调整直属主管</DialogTitle>
          <DialogDescription>
            将 {user.name} 归入某位启用中的主管或管理员名下，用于组织架构管理。
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" noValidate onSubmit={handleSubmit}>
          <div className="grid gap-1.5">
            <Label htmlFor={`member-manager-${user.id}`}>直属主管</Label>
            <Select value={managerId} onValueChange={setManagerId}>
              <SelectTrigger
                type="button"
                id={`member-manager-${user.id}`}
                className="h-8 w-full"
              >
                <SelectValue placeholder="未指派" />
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
              保存归属
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
