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
import { Label } from "@/components/ui/label";
import {
  createBookmarkCategoryAction,
  renameBookmarkCategoryAction,
} from "../server/bookmark-actions";

export function CategoryFormDialog({
  editingCategoryId,
  editingInitialName,
  parentId,
  parentName,
  onCreated,
  trigger,
}: {
  editingCategoryId?: string;
  editingInitialName?: string;
  parentId?: string;
  parentName?: string;
  onCreated?: (id: string) => void;
  trigger?: React.ReactNode;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();

  const isEditing = Boolean(editingCategoryId);
  const isSubcategory = !isEditing && Boolean(parentId);

  function resetFormState() {
    setMessage(undefined);
    formRef.current?.reset();
  }

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (!nextOpen) resetFormState();
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const name = String(formData.get("name") ?? "").trim();
    setPending(true);
    setMessage(undefined);
    try {
      const result = isEditing
        ? await renameBookmarkCategoryAction({
            id: editingCategoryId!,
            name,
          })
        : await createBookmarkCategoryAction({
            name,
            parentId: parentId ?? null,
          });
      if (!result.ok) {
        if (isUnauthenticatedActionResult(result)) {
          redirectToLogin();
          return;
        }
        setMessage(result.message);
        return;
      }
      if (!isEditing && result.ok && "data" in result && result.data) {
        onCreated?.(result.data.id);
      }
      router.refresh();
      setOpen(false);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button type="button" variant="outline" size="sm" className="w-full rounded-md">
            <Plus aria-hidden="true" />
            {isEditing ? "重命名分类" : "新建分类"}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "重命名分类" : isSubcategory ? "新建子分类" : "新建分类"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? "为该分类输入新的名称。"
              : isSubcategory
                ? `在「${parentName ?? "当前分类"}」下创建一个子分类，用于进一步细分网站。`
                : "创建一个网站分类，用于归类常用网站。"}
          </DialogDescription>
        </DialogHeader>
        <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="category-name">
              {isSubcategory ? "子分类名称" : "分类名称"}
            </Label>
            <Input
              id="category-name"
              name="name"
              required
              maxLength={30}
              defaultValue={editingInitialName ?? ""}
              placeholder={isSubcategory ? "例如：生信分析" : "例如：文献检索"}
            />
          </div>
          {message ? (
            <p className="text-sm text-red-600">{message}</p>
          ) : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline" size="sm">
                取消
              </Button>
            </DialogClose>
            <Button type="submit" size="sm" disabled={pending}>
              {pending ? (
                <LoaderCircle className="animate-spin" aria-hidden="true" />
              ) : null}
              保存
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
