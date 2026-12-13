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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { BookmarkCategoryView, BookmarkView } from "../server/bookmark-queries";
import {
  createBookmarkAction,
  updateBookmarkAction,
} from "../server/bookmark-actions";

type EditingBookmark = Pick<BookmarkView, "id" | "categoryId" | "name" | "url" | "description">;

export function BookmarkFormDialog({
  categories,
  defaultCategoryId,
  editingBookmark,
  trigger,
}: {
  categories: BookmarkCategoryView[];
  defaultCategoryId?: string;
  editingBookmark?: EditingBookmark | null;
  trigger?: React.ReactNode;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const categoryOptions = categories.flatMap((cat) => [
    { id: cat.id, label: cat.name, isChild: false },
    ...cat.children.map((sub) => ({
      id: sub.id,
      label: `└ ${sub.name}`,
      isChild: true,
    })),
  ]);

  const resolvedDefaultCategoryId =
    editingBookmark?.categoryId ?? defaultCategoryId ?? categoryOptions[0]?.id ?? "";

  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string>();
  const [categoryId, setCategoryId] = useState(resolvedDefaultCategoryId);

  const isEditing = Boolean(editingBookmark);

  function resetFormState() {
    setMessage(undefined);
    setCategoryId(resolvedDefaultCategoryId);
    formRef.current?.reset();
  }

  function handleOpenChange(nextOpen: boolean) {
    setOpen(nextOpen);
    if (nextOpen) {
      setCategoryId(resolvedDefaultCategoryId);
    } else {
      resetFormState();
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!categoryId) {
      setMessage("请先选择分类");
      return;
    }
    const formData = new FormData(event.currentTarget);
    const input = {
      categoryId,
      name: String(formData.get("name") ?? ""),
      url: String(formData.get("url") ?? ""),
      description: String(formData.get("description") ?? "").trim() || null,
    };
    setPending(true);
    setMessage(undefined);
    try {
      const result = isEditing
        ? await updateBookmarkAction({ ...input, id: editingBookmark!.id })
        : await createBookmarkAction(input);
      if (!result.ok) {
        if (isUnauthenticatedActionResult(result)) {
          redirectToLogin();
          return;
        }
        setMessage(result.message);
        return;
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
          <Button type="button" size="sm" className="rounded-md">
            <Plus aria-hidden="true" />
            {isEditing ? "编辑网站" : "新建网站"}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEditing ? "编辑网站" : "新建网站"}</DialogTitle>
          <DialogDescription>
            收录一个常用网站到指定分类。
          </DialogDescription>
        </DialogHeader>
        <form ref={formRef} onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="bookmark-name">网站名称</Label>
            <Input
              id="bookmark-name"
              name="name"
              required
              maxLength={50}
              defaultValue={editingBookmark?.name ?? ""}
              placeholder="例如：PubMed"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="bookmark-url">网址</Label>
            <Input
              id="bookmark-url"
              name="url"
              type="url"
              required
              defaultValue={editingBookmark?.url ?? ""}
              placeholder="https://pubmed.ncbi.nlm.nih.gov"
            />
          </div>
          <div className="space-y-2">
            <Label>分类</Label>
            <input type="hidden" name="categoryId" value={categoryId} />
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger type="button" className="w-full">
                <SelectValue placeholder="选择分类" />
              </SelectTrigger>
              <SelectContent>
                {categoryOptions.map((opt) => (
                  <SelectItem
                    key={opt.id}
                    value={opt.id}
                    className={opt.isChild ? "pl-6 text-muted-foreground" : undefined}
                  >
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {categories.length === 0 ? (
              <p className="text-xs text-muted-foreground">请先在左侧新建一个分类</p>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="bookmark-description">描述（可选）</Label>
            <textarea
              id="bookmark-description"
              name="description"
              maxLength={200}
              rows={2}
              defaultValue={editingBookmark?.description ?? ""}
              placeholder="一句话说明该网站的用途"
              className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm outline-none focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/15"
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
            <Button type="submit" size="sm" disabled={pending || categories.length === 0}>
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
