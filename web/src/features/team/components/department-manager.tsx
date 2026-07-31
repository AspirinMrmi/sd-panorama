"use client";

import { Building2, LoaderCircle, Pencil, Plus, Trash2 } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createDepartmentAction,
  deleteDepartmentAction,
  renameDepartmentAction,
} from "@/features/team/department-actions";
import type { DepartmentOption } from "@/features/team/server/department-service";

function DepartmentFormDialog({
  mode,
  department,
  onSaved,
}: {
  mode: "create" | "rename";
  department?: DepartmentOption;
  onSaved?: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();
  const [name, setName] = useState(department?.name ?? "");

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) {
      setMessage(undefined);
      setName(department?.name ?? "");
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage(undefined);
    try {
      const result =
        mode === "create"
          ? await createDepartmentAction({ name })
          : await renameDepartmentAction({ departmentId: department!.id, name });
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
      onSaved?.();
    } catch {
      setMessage("提交失败，请稍后重试");
    } finally {
      setPending(false);
    }
  }

  const isRename = mode === "rename";
  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {isRename ? (
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            title="重命名部门"
            aria-label={`重命名部门${department?.name ?? ""}`}
          >
            <Pencil />
          </Button>
        ) : (
          <Button>
            <Plus data-icon="inline-start" />
            新增部门
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="rounded-md sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{isRename ? "重命名部门" : "新增部门"}</DialogTitle>
          <DialogDescription>
            {isRename ? "修改部门名称。" : "为当前团队创建一个部门，主管可归属其中。"}
          </DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" noValidate onSubmit={handleSubmit}>
          <div className="grid gap-1.5">
            <Label htmlFor={`department-name-${mode}`}>部门名称</Label>
            <Input
              id={`department-name-${mode}`}
              name="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={60}
              autoComplete="off"
            />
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
              {isRename ? "保存" : "创建"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DepartmentDeleteDialog({
  department,
}: {
  department: DepartmentOption;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();

  async function confirm() {
    setPending(true);
    setMessage(undefined);
    try {
      const result = await deleteDepartmentAction({ departmentId: department.id });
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
        title="删除部门"
        aria-label={`删除部门${department.name}`}
        onClick={() => setOpen(true)}
      >
        <Trash2 />
      </Button>
      <AlertDialogContent className="rounded-md">
        <AlertDialogHeader>
          <AlertDialogTitle>删除部门</AlertDialogTitle>
          <AlertDialogDescription>
            确认删除「{department.name}」？若有主管仍归属该部门，需先调整其部门。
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

export function DepartmentManager({
  departments,
}: {
  departments: DepartmentOption[];
}) {
  return (
    <section aria-labelledby="department-manager-title" className="mb-6">
      <div className="mb-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Building2 className="size-4 text-muted-foreground" />
          <h2 id="department-manager-title" className="text-base font-semibold text-foreground">
            部门
          </h2>
          <span className="text-sm text-muted-foreground">共 {departments.length} 个</span>
        </div>
        <DepartmentFormDialog mode="create" />
      </div>
      {departments.length > 0 ? (
        <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-surface-2">
          {departments.map((department) => (
            <li
              key={department.id}
              className="flex items-center justify-between gap-3 px-4 py-2.5"
            >
              <p className="truncate text-sm font-medium text-foreground">{department.name}</p>
              <div className="flex shrink-0 gap-1">
                <DepartmentFormDialog mode="rename" department={department} />
                <DepartmentDeleteDialog department={department} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-md border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          暂无部门。新增主管前需先创建部门。
        </p>
      )}
    </section>
  );
}
