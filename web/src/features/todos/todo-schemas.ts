import { z } from "zod";
import { isValidYmd } from "./todo-domain";
import {
  normalizeTodoTitleRuns,
  TODO_TITLE_BGS,
  TODO_TITLE_COLORS,
  TODO_TITLE_MAX_LENGTH,
  type TodoTitleRun,
} from "./todo-title-rich";

export const todoIdSchema = z.string().trim().min(1, "待办 ID 不能为空");

export const todoTitleSchema = z
  .string()
  .trim()
  .min(1, "待办内容不能为空")
  .max(TODO_TITLE_MAX_LENGTH, `待办内容不超过 ${TODO_TITLE_MAX_LENGTH} 个字`);

export const todoTitleRunSchema = z.object({
  text: z.string(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  underline: z.boolean().optional(),
  strike: z.boolean().optional(),
  color: z.enum(TODO_TITLE_COLORS).optional(),
  bg: z.enum(TODO_TITLE_BGS).optional(),
});

export const todoTitleRunsSchema = z
  .array(todoTitleRunSchema)
  .max(200, "标题格式片段过多")
  .nullable()
  .optional();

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

export const todoProjectIdSchema = z
  .string()
  .trim()
  .min(1, "项目 ID 不能为空")
  .nullable()
  .optional();

export const todoTimelineRowSchema = z
  .number()
  .int("Timeline 行号必须为整数")
  .min(0, "Timeline 行号不能小于 0")
  .max(9, "Timeline 行号不能大于 9")
  .nullable()
  .optional();

export const createTodoSchema = z.object({
  title: todoTitleSchema,
  notes: todoNotesSchema,
  priority: todoPrioritySchema,
  dueDate: todoDueDateSchema,
  projectId: todoProjectIdSchema,
  timelineRow: todoTimelineRowSchema,
});

export const updateTodoSchema = z
  .object({
    id: todoIdSchema,
    title: todoTitleSchema.optional(),
    titleRuns: todoTitleRunsSchema,
    notes: todoNotesSchema,
    priority: todoPrioritySchema,
    dueDate: todoDueDateSchema,
    status: todoStatusSchema.optional(),
    projectId: todoProjectIdSchema,
    timelineRow: todoTimelineRowSchema,
  })
  .superRefine((data, ctx) => {
    if (!Array.isArray(data.titleRuns)) return;
    const normalized = normalizeTodoTitleRuns(data.titleRuns);
    if (normalized.title.length < 1) {
      ctx.addIssue({
        code: "custom",
        path: ["titleRuns"],
        message: "待办内容不能为空",
      });
    } else if (normalized.title.length > TODO_TITLE_MAX_LENGTH) {
      ctx.addIssue({
        code: "custom",
        path: ["titleRuns"],
        message: `待办内容不超过 ${TODO_TITLE_MAX_LENGTH} 个字`,
      });
    }
  })
  .transform((data) => {
    if (Array.isArray(data.titleRuns)) {
      const normalized = normalizeTodoTitleRuns(data.titleRuns);
      return {
        ...data,
        title: normalized.title,
        titleRuns: normalized.titleRuns,
      };
    }
    return {
      ...data,
      titleRuns: data.titleRuns as TodoTitleRun[] | null | undefined,
    };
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
