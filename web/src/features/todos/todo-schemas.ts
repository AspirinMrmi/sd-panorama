import { z } from "zod";
import { isValidYmd } from "./todo-domain";

export const todoIdSchema = z.string().trim().min(1, "待办 ID 不能为空");

export const todoTitleSchema = z
  .string()
  .trim()
  .min(1, "待办内容不能为空")
  .max(80, "待办内容不超过 80 个字");

export const todoNotesSchema = z
  .string()
  .trim()
  .max(300, "备注不超过 300 个字")
  .transform((value) => (value.length > 0 ? value : null))
  .nullable()
  .optional();

export const todoStatusSchema = z.enum(["IN_PROGRESS", "COMPLETED"]);

export const todoPrioritySchema = z
  .enum(["HIGH", "MEDIUM", "LOW"])
  .nullable()
  .optional();

export const todoDueDateSchema = z
  .string()
  .refine(isValidYmd, "日期格式无效")
  .nullable()
  .optional();

export const createTodoSchema = z.object({
  title: todoTitleSchema,
  notes: todoNotesSchema,
  priority: todoPrioritySchema,
  dueDate: todoDueDateSchema,
});

export const updateTodoSchema = z.object({
  id: todoIdSchema,
  title: todoTitleSchema.optional(),
  notes: todoNotesSchema,
  priority: todoPrioritySchema,
  dueDate: todoDueDateSchema,
  status: todoStatusSchema.optional(),
});

export const toggleTodoStatusSchema = z.object({
  id: todoIdSchema,
  status: todoStatusSchema,
});

export const rescheduleTodoSchema = z.object({
  id: todoIdSchema,
  dueDate: todoDueDateSchema,
});

export const reorderTodosSchema = z.object({
  orderedIds: z
    .array(todoIdSchema)
    .min(1, "排序列表不能为空")
    .max(500, "单次最多排序 500 条待办")
    .refine((ids) => new Set(ids).size === ids.length, "排序列表包含重复 ID"),
});

export type CreateTodoInput = z.infer<typeof createTodoSchema>;
export type UpdateTodoInput = z.infer<typeof updateTodoSchema>;
export type ToggleTodoStatusInput = z.infer<typeof toggleTodoStatusSchema>;
export type RescheduleTodoInput = z.infer<typeof rescheduleTodoSchema>;
export type ReorderTodosInput = z.infer<typeof reorderTodosSchema>;
