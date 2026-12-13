"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Globe,
  LayoutGrid,
  List,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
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
import type {
  BookmarkCategoryView,
  BookmarkView,
} from "../server/bookmark-queries";
import {
  deleteBookmarkAction,
  deleteBookmarkCategoryAction,
} from "../server/bookmark-actions";
import { BookmarkFormDialog } from "./bookmark-form-dialog";
import { CategoryFormDialog } from "./category-form-dialog";

type SelectedCategory = "all" | string;
type ViewMode = "card" | "list";

type DeleteTarget =
  | { type: "category"; id: string; name: string; count: number }
  | { type: "bookmark"; id: string; name: string }
  | null;

type ListSection = {
  id: string;
  title: string;
  bookmarks: BookmarkView[];
};

function displayUrl(rawUrl: string) {
  try {
    const parsed = new URL(rawUrl);
    const path = parsed.pathname === "/" ? "" : parsed.pathname;
    return `${parsed.host}${path}`;
  } catch {
    return rawUrl;
  }
}

function getCategoryTotalCount(cat: BookmarkCategoryView): number {
  return (
    cat.bookmarks.length +
    cat.children.reduce((sum, child) => sum + child.bookmarks.length, 0)
  );
}

export function BookmarksWorkspace({
  categories,
}: {
  categories: BookmarkCategoryView[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<SelectedCategory>("all");
  const [viewMode, setViewMode] = useState<ViewMode>("card");
  // 子分类树默认收起
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const [deleting, setDeleting] = useState(false);

  const categoryIndex = new Map<
    string,
    { category: BookmarkCategoryView; parent: BookmarkCategoryView | null }
  >();
  for (const cat of categories) {
    categoryIndex.set(cat.id, { category: cat, parent: null });
    for (const sub of cat.children) {
      categoryIndex.set(sub.id, { category: sub, parent: cat });
    }
  }

  const allBookmarks = categories.flatMap((cat) => [
    ...cat.bookmarks,
    ...cat.children.flatMap((sub) => sub.bookmarks),
  ]);

  const selectedEntry =
    selected === "all" ? null : (categoryIndex.get(selected) ?? null);
  const selectedCategory = selectedEntry?.category ?? null;
  const selectedParent = selectedEntry?.parent ?? null;

  const visibleBookmarks = selectedCategory
    ? selectedParent
      ? selectedCategory.bookmarks
      : [
          ...selectedCategory.bookmarks,
          ...selectedCategory.children.flatMap((sub) => sub.bookmarks),
        ]
    : allBookmarks;

  function toggleExpand(categoryId: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(categoryId)) {
        next.delete(categoryId);
      } else {
        next.add(categoryId);
      }
      return next;
    });
  }

  function expandCategory(categoryId: string) {
    setExpandedIds((prev) => {
      if (prev.has(categoryId)) return prev;
      const next = new Set(prev);
      next.add(categoryId);
      return next;
    });
  }

  function getCategorySubtitle(bm: BookmarkView): string | null {
    const entry = categoryIndex.get(bm.categoryId);
    if (!entry) return null;
    if (!selectedCategory) {
      return entry.parent
        ? `${entry.parent.name} / ${entry.category.name}`
        : entry.category.name;
    }
    // 选中一级分类时，若网站属于子分类，展示子分类名
    if (!selectedParent && entry.parent) {
      return entry.category.name;
    }
    return null;
  }

  function buildListSections(): ListSection[] {
    if (selectedCategory) {
      if (selectedParent) {
        return selectedCategory.bookmarks.length > 0
          ? [
              {
                id: selectedCategory.id,
                title: selectedCategory.name,
                bookmarks: selectedCategory.bookmarks,
              },
            ]
          : [];
      }
      const sections: ListSection[] = [];
      for (const sub of selectedCategory.children) {
        if (sub.bookmarks.length > 0) {
          sections.push({
            id: sub.id,
            title: sub.name,
            bookmarks: sub.bookmarks,
          });
        }
      }
      if (selectedCategory.bookmarks.length > 0) {
        sections.push({
          id: `${selectedCategory.id}-direct`,
          title: selectedCategory.children.length > 0 ? "未归类" : selectedCategory.name,
          bookmarks: selectedCategory.bookmarks,
        });
      }
      return sections;
    }

    const sections: ListSection[] = [];
    for (const cat of categories) {
      for (const sub of cat.children) {
        if (sub.bookmarks.length > 0) {
          sections.push({
            id: sub.id,
            title: `${cat.name} / ${sub.name}`,
            bookmarks: sub.bookmarks,
          });
        }
      }
      if (cat.bookmarks.length > 0) {
        sections.push({
          id: `${cat.id}-direct`,
          title: cat.children.length > 0 ? `${cat.name} / 未归类` : cat.name,
          bookmarks: cat.bookmarks,
        });
      }
    }
    return sections;
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === "category") {
        const result = await deleteBookmarkCategoryAction(deleteTarget.id);
        if (result.ok) {
          const deletedEntry = categoryIndex.get(deleteTarget.id);
          const isChildSelected = Boolean(
            deletedEntry?.category.children.some((c) => c.id === selected),
          );
          if (selected === deleteTarget.id || isChildSelected) {
            setSelected("all");
          }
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

  const listSections = viewMode === "list" ? buildListSections() : [];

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
        <aside className="flex w-64 shrink-0 flex-col border-r border-border bg-surface-2">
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
              const hasChildren = cat.children.length > 0;
              const isExpanded = hasChildren && expandedIds.has(cat.id);
              const totalCount = getCategoryTotalCount(cat);

              return (
                <div key={cat.id} className="space-y-0.5">
                  <div
                    data-testid={`bookmark-category-${cat.id}`}
                    className={cn(
                      "group relative flex h-9 items-center rounded-md px-2 text-[13px] transition-colors",
                      isSelected
                        ? "bg-brand-muted font-semibold text-brand"
                        : "text-muted-foreground hover:bg-surface-1 hover:text-foreground",
                    )}
                  >
                    {hasChildren ? (
                      <button
                        type="button"
                        onClick={() => toggleExpand(cat.id)}
                        aria-label={
                          isExpanded
                            ? `收起子分类 ${cat.name}`
                            : `展开子分类 ${cat.name}`
                        }
                        aria-expanded={isExpanded}
                        className="mr-1 grid size-5 shrink-0 place-items-center rounded text-muted-foreground hover:bg-surface-2/80 hover:text-foreground"
                      >
                        {isExpanded ? (
                          <ChevronDown className="size-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronRight className="size-3.5" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      <span className="mr-1 w-5 shrink-0" aria-hidden="true" />
                    )}
                    <button
                      type="button"
                      onClick={() => setSelected(cat.id)}
                      className="min-w-0 flex-1 truncate text-left"
                    >
                      {cat.name}
                    </button>
                    <span className="ml-2 shrink-0 text-[11px] tabular-nums text-muted-foreground transition-opacity group-hover:opacity-0 group-focus-within:opacity-0">
                      {totalCount}
                    </span>
                    <div
                      className={cn(
                        "pointer-events-none absolute inset-y-0 right-1.5 flex items-center gap-0.5 rounded-r-md pl-2 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100",
                        isSelected ? "bg-brand-muted" : "bg-surface-1",
                      )}
                    >
                      <CategoryFormDialog
                        parentId={cat.id}
                        parentName={cat.name}
                        onCreated={() => expandCategory(cat.id)}
                        trigger={
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-6 text-muted-foreground hover:text-foreground"
                            aria-label={`新建子分类 ${cat.name}`}
                            title="新建子分类"
                          >
                            <Plus className="size-3" aria-hidden="true" />
                          </Button>
                        }
                      />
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
                            count: totalCount,
                          })
                        }
                      >
                        <Trash2 className="size-3" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>

                  {isExpanded ? (
                    <div className="ml-4 space-y-0.5 border-l border-border/70 pl-2">
                      {cat.children.map((sub) => {
                        const isSubSelected = selected === sub.id;
                        return (
                          <div
                            key={sub.id}
                            data-testid={`bookmark-category-${sub.id}`}
                            className={cn(
                              "group relative flex h-8 items-center rounded-md px-2.5 text-[12.5px] transition-colors",
                              isSubSelected
                                ? "bg-brand-muted font-semibold text-brand"
                                : "text-muted-foreground hover:bg-surface-1 hover:text-foreground",
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => setSelected(sub.id)}
                              className="min-w-0 flex-1 truncate text-left"
                            >
                              {sub.name}
                            </button>
                            <span className="ml-2 shrink-0 text-[11px] tabular-nums text-muted-foreground transition-opacity group-hover:opacity-0 group-focus-within:opacity-0">
                              {sub.bookmarks.length}
                            </span>
                            <div
                              className={cn(
                                "pointer-events-none absolute inset-y-0 right-1 flex items-center gap-0.5 rounded-r-md pl-1.5 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100",
                                isSubSelected ? "bg-brand-muted" : "bg-surface-1",
                              )}
                            >
                              <CategoryFormDialog
                                editingCategoryId={sub.id}
                                editingInitialName={sub.name}
                                trigger={
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="size-6 text-muted-foreground hover:text-foreground"
                                    aria-label={`重命名分类 ${sub.name}`}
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
                                aria-label={`删除分类 ${sub.name}`}
                                onClick={() =>
                                  setDeleteTarget({
                                    type: "category",
                                    id: sub.id,
                                    name: sub.name,
                                    count: sub.bookmarks.length,
                                  })
                                }
                              >
                                <Trash2 className="size-3" aria-hidden="true" />
                              </Button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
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
          <div className="mb-4 flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-2">
              <h2 className="truncate text-sm font-semibold text-foreground">
                {selectedCategory
                  ? selectedParent
                    ? `${selectedParent.name} / ${selectedCategory.name}`
                    : selectedCategory.name
                  : "全部网站"}
              </h2>
              <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                {visibleBookmarks.length}
              </span>
            </div>

            <div
              role="group"
              aria-label="视图切换"
              className="inline-flex shrink-0 items-center rounded-md border border-border bg-surface-2 p-0.5"
            >
              <Button
                type="button"
                variant={viewMode === "card" ? "secondary" : "ghost"}
                size="sm"
                className="h-7 gap-1.5 px-2.5 text-xs"
                aria-label="卡片视图"
                aria-pressed={viewMode === "card"}
                onClick={() => setViewMode("card")}
              >
                <LayoutGrid className="size-3.5" aria-hidden="true" />
                <span>卡片</span>
              </Button>
              <Button
                type="button"
                variant={viewMode === "list" ? "secondary" : "ghost"}
                size="sm"
                className="h-7 gap-1.5 px-2.5 text-xs"
                aria-label="列表视图"
                aria-pressed={viewMode === "list"}
                onClick={() => setViewMode("list")}
              >
                <List className="size-3.5" aria-hidden="true" />
                <span>列表</span>
              </Button>
            </div>
          </div>

          {visibleBookmarks.length > 0 ? (
            viewMode === "card" ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {visibleBookmarks.map((bm) => {
                  const subtitle = getCategorySubtitle(bm);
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
                            {subtitle ? (
                              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                                {subtitle}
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
              <div className="space-y-6">
                {listSections.map((section) => (
                  <section key={section.id} className="space-y-2">
                    <div className="flex items-center gap-2">
                      <h3 className="text-xs font-semibold tracking-wide text-foreground">
                        {section.title}
                      </h3>
                      <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-muted-foreground">
                        {section.bookmarks.length}
                      </span>
                    </div>
                    <div className="divide-y divide-border rounded-lg border border-border bg-surface-2">
                      {section.bookmarks.map((bm) => (
                        <div
                          key={bm.id}
                          className="group flex items-center justify-between gap-4 px-4 py-2.5 transition-colors hover:bg-surface-1/60"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <span className="grid size-7 shrink-0 place-items-center rounded-md bg-brand-muted text-brand">
                              <Globe className="size-3.5" aria-hidden="true" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-sm font-medium text-foreground">
                                {bm.name}
                              </div>
                              {bm.description ? (
                                <p className="truncate text-xs text-muted-foreground">
                                  {bm.description}
                                </p>
                              ) : null}
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-3">
                            <a
                              href={bm.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={bm.url}
                              className="inline-flex max-w-[260px] items-center gap-1.5 text-xs text-brand hover:underline"
                            >
                              <ExternalLink
                                className="size-3 shrink-0"
                                aria-hidden="true"
                              />
                              <span className="truncate">{displayUrl(bm.url)}</span>
                            </a>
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
                                <Trash2
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            )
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
