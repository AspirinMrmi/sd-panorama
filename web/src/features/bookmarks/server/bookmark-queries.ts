import type { Actor } from "@/lib/authorization";

export type BookmarkView = {
  id: string;
  categoryId: string;
  name: string;
  url: string;
  description: string | null;
  sortOrder: number;
};

export type BookmarkCategoryView = {
  id: string;
  name: string;
  sortOrder: number;
  bookmarks: BookmarkView[];
};

export type BookmarkQueryErrorCode =
  | "CATEGORY_EXISTS"
  | "CATEGORY_NOT_FOUND"
  | "BOOKMARK_NOT_FOUND";

export class BookmarkQueryError extends Error {
  constructor(readonly code: BookmarkQueryErrorCode) {
    super(code);
    this.name = "BookmarkQueryError";
  }
}

/** 列出当前团队的所有分类及其下的网站，按 sortOrder + 名称排序。 */
export async function listBookmarkCategoriesWithBookmarks(
  actor: Actor,
): Promise<BookmarkCategoryView[]> {
  const { db } = await import("@/lib/db");

  return db.bookmarkCategory.findMany({
    where: { teamId: actor.teamId },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      sortOrder: true,
      bookmarks: {
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: {
          id: true,
          categoryId: true,
          name: true,
          url: true,
          description: true,
          sortOrder: true,
        },
      },
    },
  });
}

/** 新建分类。团队内名称唯一。 */
export async function createBookmarkCategory(
  actor: Actor,
  name: string,
): Promise<{ id: string }> {
  const { db } = await import("@/lib/db");

  const existing = await db.bookmarkCategory.findFirst({
    where: { teamId: actor.teamId, name },
    select: { id: true },
  });
  if (existing) {
    throw new BookmarkQueryError("CATEGORY_EXISTS");
  }

  const category = await db.bookmarkCategory.create({
    data: { teamId: actor.teamId, name },
    select: { id: true },
  });
  return { id: category.id };
}

/** 重命名分类。校验团队归属。 */
export async function renameBookmarkCategory(
  actor: Actor,
  id: string,
  name: string,
): Promise<void> {
  const { db } = await import("@/lib/db");

  // 重名校验（排除自身）
  const duplicate = await db.bookmarkCategory.findFirst({
    where: { teamId: actor.teamId, name, NOT: { id } },
    select: { id: true },
  });
  if (duplicate) {
    throw new BookmarkQueryError("CATEGORY_EXISTS");
  }

  const updated = await db.bookmarkCategory.updateMany({
    where: { id, teamId: actor.teamId },
    data: { name },
  });
  if (updated.count === 0) {
    throw new BookmarkQueryError("CATEGORY_NOT_FOUND");
  }
}

/** 删除分类（级联删除其下网站）。校验团队归属。 */
export async function deleteBookmarkCategory(
  actor: Actor,
  id: string,
): Promise<void> {
  const { db } = await import("@/lib/db");

  const deleted = await db.bookmarkCategory.deleteMany({
    where: { id, teamId: actor.teamId },
  });
  if (deleted.count === 0) {
    throw new BookmarkQueryError("CATEGORY_NOT_FOUND");
  }
}

/** 新建网站。校验分类属于本团队。 */
export async function createBookmark(
  actor: Actor,
  input: {
    categoryId: string;
    name: string;
    url: string;
    description?: string | null;
  },
): Promise<{ id: string }> {
  const { db } = await import("@/lib/db");

  const category = await db.bookmarkCategory.findFirst({
    where: { id: input.categoryId, teamId: actor.teamId },
    select: { id: true },
  });
  if (!category) {
    throw new BookmarkQueryError("CATEGORY_NOT_FOUND");
  }

  const bookmark = await db.bookmark.create({
    data: {
      teamId: actor.teamId,
      categoryId: input.categoryId,
      name: input.name,
      url: input.url,
      description: input.description ?? null,
    },
    select: { id: true },
  });
  return { id: bookmark.id };
}

/** 更新网站。校验团队归属。 */
export async function updateBookmark(
  actor: Actor,
  input: {
    id: string;
    categoryId: string;
    name: string;
    url: string;
    description?: string | null;
  },
): Promise<void> {
  const { db } = await import("@/lib/db");

  // 校验目标分类属于本团队
  const category = await db.bookmarkCategory.findFirst({
    where: { id: input.categoryId, teamId: actor.teamId },
    select: { id: true },
  });
  if (!category) {
    throw new BookmarkQueryError("CATEGORY_NOT_FOUND");
  }

  const updated = await db.bookmark.updateMany({
    where: { id: input.id, teamId: actor.teamId },
    data: {
      categoryId: input.categoryId,
      name: input.name,
      url: input.url,
      description: input.description ?? null,
    },
  });
  if (updated.count === 0) {
    throw new BookmarkQueryError("BOOKMARK_NOT_FOUND");
  }
}

/** 删除网站。校验团队归属。 */
export async function deleteBookmark(
  actor: Actor,
  id: string,
): Promise<void> {
  const { db } = await import("@/lib/db");

  const deleted = await db.bookmark.deleteMany({
    where: { id, teamId: actor.teamId },
  });
  if (deleted.count === 0) {
    throw new BookmarkQueryError("BOOKMARK_NOT_FOUND");
  }
}
