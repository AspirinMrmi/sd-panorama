"use server";

import { requireUser } from "@/lib/authorization";
import {
  BookmarkQueryError,
  createBookmark,
  createBookmarkCategory,
  deleteBookmark,
  deleteBookmarkCategory,
  renameBookmarkCategory,
  updateBookmark,
} from "./bookmark-queries";
import {
  createBookmarkCategorySchema,
  createBookmarkSchema,
  renameBookmarkCategorySchema,
  updateBookmarkSchema,
} from "../bookmark-schemas";

export type BookmarkActionErrorCode =
  | "UNAUTHENTICATED"
  | "VALIDATION"
  | "CATEGORY_EXISTS"
  | "CATEGORY_NOT_FOUND"
  | "BOOKMARK_NOT_FOUND"
  | "UNKNOWN";

export type BookmarkActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; code: BookmarkActionErrorCode; message: string };

function toResult<T>(promise: Promise<T>): Promise<BookmarkActionResult<T>> {
  return promise
    .then((data) => ({ ok: true as const, data }))
    .catch((error: unknown) => {
      if (error instanceof BookmarkQueryError) {
        return {
          ok: false as const,
          code: error.code as BookmarkActionErrorCode,
          message: messageFor(error.code),
        };
      }
      return {
        ok: false as const,
        code: "UNKNOWN" as const,
        message: "操作失败，请稍后重试",
      };
    });
}

function messageFor(code: BookmarkActionErrorCode): string {
  switch (code) {
    case "CATEGORY_EXISTS":
      return "该分类名称已存在";
    case "CATEGORY_NOT_FOUND":
      return "分类不存在或已被删除";
    case "BOOKMARK_NOT_FOUND":
      return "网站不存在或已被删除";
    default:
      return "操作失败";
  }
}

export async function createBookmarkCategoryAction(
  input: unknown,
): Promise<BookmarkActionResult<{ id: string }>> {
  const actor = await requireUser().catch(() => null);
  if (!actor) {
    return { ok: false, code: "UNAUTHENTICATED", message: "请先登录" };
  }
  const parsed = createBookmarkCategorySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION",
      message: parsed.error.issues[0]?.message ?? "输入不合法",
    };
  }
  return toResult(
    createBookmarkCategory(actor, parsed.data.name, parsed.data.parentId ?? null),
  );
}

export async function renameBookmarkCategoryAction(
  input: unknown,
): Promise<BookmarkActionResult<void>> {
  const actor = await requireUser().catch(() => null);
  if (!actor) {
    return { ok: false, code: "UNAUTHENTICATED", message: "请先登录" };
  }
  const parsed = renameBookmarkCategorySchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION",
      message: parsed.error.issues[0]?.message ?? "输入不合法",
    };
  }
  return toResult(
    renameBookmarkCategory(actor, parsed.data.id, parsed.data.name),
  );
}

export async function deleteBookmarkCategoryAction(
  id: string,
): Promise<BookmarkActionResult<void>> {
  const actor = await requireUser().catch(() => null);
  if (!actor) {
    return { ok: false, code: "UNAUTHENTICATED", message: "请先登录" };
  }
  return toResult(deleteBookmarkCategory(actor, id));
}

export async function createBookmarkAction(
  input: unknown,
): Promise<BookmarkActionResult<{ id: string }>> {
  const actor = await requireUser().catch(() => null);
  if (!actor) {
    return { ok: false, code: "UNAUTHENTICATED", message: "请先登录" };
  }
  const parsed = createBookmarkSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION",
      message: parsed.error.issues[0]?.message ?? "输入不合法",
    };
  }
  return toResult(createBookmark(actor, parsed.data));
}

export async function updateBookmarkAction(
  input: unknown,
): Promise<BookmarkActionResult<void>> {
  const actor = await requireUser().catch(() => null);
  if (!actor) {
    return { ok: false, code: "UNAUTHENTICATED", message: "请先登录" };
  }
  const parsed = updateBookmarkSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION",
      message: parsed.error.issues[0]?.message ?? "输入不合法",
    };
  }
  return toResult(updateBookmark(actor, parsed.data));
}

export async function deleteBookmarkAction(
  id: string,
): Promise<BookmarkActionResult<void>> {
  const actor = await requireUser().catch(() => null);
  if (!actor) {
    return { ok: false, code: "UNAUTHENTICATED", message: "请先登录" };
  }
  return toResult(deleteBookmark(actor, id));
}
