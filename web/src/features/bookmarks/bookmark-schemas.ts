import { z } from "zod";

export const bookmarkCategoryNameSchema = z
  .string()
  .trim()
  .min(1, "分类名称不能为空")
  .max(30, "分类名称不超过 30 个字");

export const createBookmarkCategorySchema = z.object({
  name: bookmarkCategoryNameSchema,
  parentId: z.string().min(1).optional().nullable(),
});

export const renameBookmarkCategorySchema = z.object({
  id: z.string().min(1),
  name: bookmarkCategoryNameSchema,
});

export const bookmarkNameSchema = z
  .string()
  .trim()
  .min(1, "网站名称不能为空")
  .max(50, "网站名称不超过 50 个字");

export const bookmarkUrlSchema = z
  .string()
  .trim()
  .min(1, "网址不能为空")
  .url("请输入有效的网址，需以 http:// 或 https:// 开头");

export const bookmarkDescriptionSchema = z
  .string()
  .trim()
  .max(200, "描述不超过 200 个字")
  .optional()
  .nullable();

export const createBookmarkSchema = z.object({
  categoryId: z.string().min(1),
  name: bookmarkNameSchema,
  url: bookmarkUrlSchema,
  description: bookmarkDescriptionSchema,
});

export const updateBookmarkSchema = z.object({
  id: z.string().min(1),
  categoryId: z.string().min(1),
  name: bookmarkNameSchema,
  url: bookmarkUrlSchema,
  description: bookmarkDescriptionSchema,
});

export type CreateBookmarkCategoryInput = z.infer<
  typeof createBookmarkCategorySchema
>;
export type RenameBookmarkCategoryInput = z.infer<
  typeof renameBookmarkCategorySchema
>;
export type CreateBookmarkInput = z.infer<typeof createBookmarkSchema>;
export type UpdateBookmarkInput = z.infer<typeof updateBookmarkSchema>;
