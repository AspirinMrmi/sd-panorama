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

function displayUrl(rawUrl: string) {
  try {
    const parsed = new URL(rawUrl);
    const path = parsed.pathname === "/" ? "" : parsed.pathname;
    return `${parsed.host}${path}`;
  } catch {
    return rawUrl;
  }
}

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
    <div className="flex h-full flex-col overflow-hidden bg-surface-1">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-surface-2 px-5">
        <div>
          <h1 className="text-sm font-semibold text-foreground">常用网站</h1>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            收录团队常用网站，按分类整理 · 共 {allBookmarks.length} 个网站
          </p>
        </div>
        {categories.length > 0 ? (
          <BookmarkFormDialog
            categories={categories}
            defaultCategoryId={selectedCategory?.id}
          />
        ) : null}
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-surface-2">
          <div className="shrink-0 px-4 pt-3 pb-2">
            <p className="text-[11px] font-medium tracking-wide text-muted-foreground">
              分类
            </p>
          </div>
          <nav
            aria-label="网站分类"
            className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2.5 pb-3"
          >
            <button
              type="button"
              onClick={() => setSelected("all")}
              className={cn(
                "flex h-9 w-full items-center justify-between rounded-md px-3 text-[13px] transition-colors",
                selected === "all"
                  ? "bg-brand-muted font-semibold text-brand"
                  : "text-muted-foreground hover:bg-surface-1 hover:text-foreground",
              )}
            >
              <span className="truncate">全部</span>
              <span className="ml-2 shrink-0 text-[11px] tabular-nums text-muted-foreground">
                {allBookmarks.length}
              </span>
            </button>
            {categories.map((cat) => {
              const isSelected = selected === cat.id;
              return (
                <div
                  key={cat.id}
                  data-testid={`bookmark-category-${cat.id}`}
                  className={cn(
                    "group relative flex h-9 items-center rounded-md px-3 text-[13px] transition-colors",
                    isSelected
                      ? "bg-brand-muted font-semibold text-brand"
                      : "text-muted-foreground hover:bg-surface-1 hover:text-foreground",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setSelected(cat.id)}
                    className="min-w-0 flex-1 truncate text-left"
                  >
                    {cat.name}
                  </button>
                  <span className="ml-2 shrink-0 text-[11px] tabular-nums text-muted-foreground transition-opacity group-hover:opacity-0 group-focus-within:opacity-0">
                    {cat.bookmarks.length}
                  </span>
                  <div
                    className={cn(
                      "pointer-events-none absolute inset-y-0 right-1.5 flex items-center gap-0.5 rounded-r-md pl-2 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100",
                      isSelected ? "bg-brand-muted" : "bg-surface-1",
                    )}
                  >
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
                  </div>
                </div>
              );
            })}
            {categories.length === 0 ? (
              <p className="px-3 py-2 text-xs text-muted-foreground">
                暂无分类，先新建一个
              </p>
            ) : null}
          </nav>
          <div className="shrink-0 border-t border-border p-3">
            <CategoryFormDialog />
          </div>
        </aside>

        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto p-6">
          <div className="mb-4 flex items-center gap-2">
            <h2 className="text-sm font-semibold text-foreground">
              {selectedCategory ? selectedCategory.name : "全部网站"}
            </h2>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
              {visibleBookmarks.length}
            </span>
          </div>

          {visibleBookmarks.length > 0 ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {visibleBookmarks.map((bm) => {
                const cat = categories.find((c) => c.id === bm.categoryId);
                return (
                  <article
                    key={bm.id}
                    className="group flex h-full flex-col rounded-lg border border-border bg-surface-2 p-4 transition-colors hover:border-brand/40"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="grid size-9 shrink-0 place-items-center rounded-md bg-brand-muted text-brand">
                          <Globe className="size-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-medium text-foreground">
                            {bm.name}
                          </h3>
                          {!selectedCategory && cat ? (
                            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                              {cat.name}
                            </p>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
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
                      <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                        {bm.description}
                      </p>
                    ) : null}
                    <div className="mt-auto pt-3">
                      <a
                        href={bm.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={bm.url}
                        className="inline-flex max-w-full items-center gap-1.5 text-xs text-brand hover:underline"
                      >
                        <ExternalLink
                          className="size-3 shrink-0"
                          aria-hidden="true"
                        />
                        <span className="truncate">{displayUrl(bm.url)}</span>
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <EmptyState
              className="rounded-lg border border-dashed border-border"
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
