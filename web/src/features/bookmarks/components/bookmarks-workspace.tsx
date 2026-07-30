"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Globe, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { EmptyState } from "@/components/empty-state";
import { cn } from "@/lib/utils";
import type { BookmarkCategoryView } from "../server/bookmark-queries";
import {
  deleteBookmarkAction,
  deleteBookmarkCategoryAction,
} from "../server/bookmark-actions";
import { BookmarkFormDialog } from "./bookmark-form-dialog";
import { CategoryFormDialog } from "./category-form-dialog";

type SelectedCategory = "all" | string;

type DeleteTarget =
  | { type: "category"; id: string; name: string; count: number }
  | { type: "bookmark"; id: string; name: string }
  | null;

export function BookmarksWorkspace({
  categories,
}: {
  categories: BookmarkCategoryView[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<SelectedCategory>("all");
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const [deleting, setDeleting] = useState(false);

  const allBookmarks = categories.flatMap((c) => c.bookmarks);
  const selectedCategory =
    selected === "all" ? null : (categories.find((c) => c.id === selected) ?? null);
  const visibleBookmarks = selectedCategory
    ? selectedCategory.bookmarks
    : allBookmarks;

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === "category") {
        const result = await deleteBookmarkCategoryAction(deleteTarget.id);
        if (result.ok) {
          if (selected === deleteTarget.id) setSelected("all");
          router.refresh();
        }
      } else {
        const result = await deleteBookmarkAction(deleteTarget.id);
        if (result.ok) router.refresh();
      }
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  }

  return (
    <div className="flex min-h-full flex-col bg-surface-1">
      <div className="flex h-14 items-center border-b border-border bg-surface-2 px-5">
        <div>
          <h1 className="text-sm font-semibold text-foreground">常用网站</h1>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            收录团队常用网站，按分类整理 · 共 {allBookmarks.length} 个网站
          </p>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-56 shrink-0 flex-col border-r border-border bg-surface-2 p-3">
          <p className="px-2 pb-2 text-[11px] font-medium tracking-wide text-muted-foreground">
            分类
          </p>
          <div className="flex-1 space-y-0.5 overflow-y-auto">
            <button
              type="button"
              onClick={() => setSelected("all")}
              className={cn(
                "flex w-full items-center justify-between rounded-md px-3 py-2 text-[13px]",
                selected === "all"
                  ? "bg-brand-muted font-semibold text-brand"
                  : "text-muted-foreground hover:bg-surface-1",
              )}
            >
              <span>全部</span>
              <span className="text-[11px] text-muted-foreground">
                {allBookmarks.length}
              </span>
            </button>
            {categories.map((cat) => (
              <div
                key={cat.id}
                className={cn(
                  "group flex items-center justify-between rounded-md px-3 py-2 text-[13px]",
                  selected === cat.id
                    ? "bg-brand-muted font-semibold text-brand"
                    : "text-muted-foreground hover:bg-surface-1",
                )}
              >
                <button
                  type="button"
                  onClick={() => setSelected(cat.id)}
                  className="min-w-0 flex-1 truncate text-left"
                >
                  {cat.name}
                </button>
                <span className="flex shrink-0 items-center gap-1">
                  <span className="text-[11px] text-muted-foreground">
                    {cat.bookmarks.length}
                  </span>
                  <span className="hidden gap-0.5 group-hover:flex">
                    <CategoryFormDialog
                      editingCategoryId={cat.id}
                      editingInitialName={cat.name}
                      trigger={
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-6 text-muted-foreground hover:text-foreground"
                          aria-label={`重命名分类 ${cat.name}`}
                        >
                          <Pencil className="size-3" aria-hidden="true" />
                        </Button>
                      }
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-6 text-muted-foreground hover:text-red-600"
                      aria-label={`删除分类 ${cat.name}`}
                      onClick={() =>
                        setDeleteTarget({
                          type: "category",
                          id: cat.id,
                          name: cat.name,
                          count: cat.bookmarks.length,
                        })
                      }
                    >
                      <Trash2 className="size-3" aria-hidden="true" />
                    </Button>
                  </span>
                </span>
              </div>
            ))}
            {categories.length === 0 ? (
              <p className="px-3 py-2 text-xs text-muted-foreground">
                暂无分类，先新建一个
              </p>
            ) : null}
          </div>
          <div className="shrink-0 pt-2">
            <CategoryFormDialog />
          </div>
        </aside>

        <div className="min-w-0 flex-1 overflow-y-auto p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-medium text-foreground">
              {selectedCategory ? selectedCategory.name : "全部网站"}
            </h2>
            {categories.length > 0 ? (
              <BookmarkFormDialog
                categories={categories}
                defaultCategoryId={selectedCategory?.id}
              />
            ) : null}
          </div>

          {visibleBookmarks.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {visibleBookmarks.map((bm) => {
                const cat = categories.find((c) => c.id === bm.categoryId);
                return (
                  <article
                    key={bm.id}
                    className="group flex flex-col rounded-lg border border-border bg-surface-2 p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="grid size-8 shrink-0 place-items-center rounded-md bg-brand-muted text-brand">
                          <Globe className="size-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-foreground">
                            {bm.name}
                          </p>
                          {cat ? (
                            <p className="text-[11px] text-muted-foreground">
                              {cat.name}
                            </p>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                        <BookmarkFormDialog
                          categories={categories}
                          editingBookmark={bm}
                          trigger={
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="size-7 text-muted-foreground hover:text-foreground"
                              aria-label={`编辑网站 ${bm.name}`}
                            >
                              <Pencil
                                className="size-3.5"
                                aria-hidden="true"
                              />
                            </Button>
                          }
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-7 text-muted-foreground hover:text-red-600"
                          aria-label={`删除网站 ${bm.name}`}
                          onClick={() =>
                            setDeleteTarget({
                              type: "bookmark",
                              id: bm.id,
                              name: bm.name,
                            })
                          }
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </div>
                    {bm.description ? (
                      <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">
                        {bm.description}
                      </p>
                    ) : null}
                    <a
                      href={bm.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 inline-flex items-center gap-1 truncate text-xs text-brand hover:underline"
                    >
                      <ExternalLink
                        className="size-3 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">{bm.url}</span>
                    </a>
                  </article>
                );
              })}
            </div>
          ) : (
            <EmptyState
              title={
                categories.length === 0
                  ? "还没有分类"
                  : "该分类下暂无网站"
              }
              description={
                categories.length === 0
                  ? "先新建一个分类，再添加常用网站"
                  : "点击右上角「新建网站」添加"
              }
            >
              {categories.length === 0 ? <CategoryFormDialog /> : null}
            </EmptyState>
          )}
        </div>
      </div>

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget?.type === "category"
                ? `分类「${deleteTarget.name}」及其下 ${deleteTarget.count} 个网站将被删除，此操作不可撤销。`
                : `网站「${deleteTarget?.name}」将被删除，此操作不可撤销。`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>取消</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deleting}
              onClick={confirmDelete}
            >
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
