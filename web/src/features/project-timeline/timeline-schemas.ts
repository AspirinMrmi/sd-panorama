import { z } from "zod";
import { isValidYmd } from "@/features/todos/todo-domain";
import {
  TIMELINE_MAX_ROWS,
  TIMELINE_MAX_WEEKS,
  TIMELINE_MIN_ROWS,
  TIMELINE_MIN_WEEKS,
} from "./timeline-domain";

export const timelineRowMetaEntrySchema = z.object({
  group: z.string().trim().max(40, "分组名称不超过 40 个字"),
  note: z.string().trim().max(120, "备注不超过 120 个字"),
});

export const timelineRowMetaSchema = z
  .record(
    z.string().regex(/^\d+-\d+$/, "行元数据键格式无效"),
    timelineRowMetaEntrySchema,
  )
  .refine((value) => Object.keys(value).length <= 600, "行元数据条目过多");

export const timelineCustomHolidaySchema = z.object({
  date: z.string().refine(isValidYmd, "节假日日期格式无效"),
  cn: z
    .string()
    .trim()
    .min(1, "中文名称不能为空")
    .max(40, "中文名称不超过 40 个字"),
  en: z
    .string()
    .trim()
    .min(1, "英文名称不能为空")
    .max(60, "英文名称不超过 60 个字"),
});

export const timelineCustomHolidaysSchema = z
  .array(timelineCustomHolidaySchema)
  .max(100, "自定义节假日最多 100 条");

export const updateProjectTimelineSchema = z.object({
  projectId: z.string().trim().min(1, "项目 ID 不能为空"),
  anchorWeekIdx: z
    .number()
    .int("锚点周序号必须为整数")
    .min(0, "锚点周序号不能小于 0")
    .max(TIMELINE_MAX_WEEKS - 1, `锚点周序号不能大于 ${TIMELINE_MAX_WEEKS - 1}`)
    .optional(),
  anchorDayIdx: z
    .number()
    .int("锚点星期序号必须为整数")
    .min(0, "锚点星期序号不能小于 0")
    .max(6, "锚点星期序号不能大于 6")
    .optional(),
  anchorDate: z
    .string()
    .refine(isValidYmd, "起始日期格式无效")
    .optional(),
  fillMode: z.enum(["forward", "both"]).optional(),
  weeksCount: z
    .number()
    .int("周期周数必须为整数")
    .min(TIMELINE_MIN_WEEKS, `周期周数不能少于 ${TIMELINE_MIN_WEEKS} 周`)
    .max(TIMELINE_MAX_WEEKS, `周期周数不能超过 ${TIMELINE_MAX_WEEKS} 周`)
    .optional(),
  rowsPerWeek: z
    .number()
    .int("每周事项行数必须为整数")
    .min(TIMELINE_MIN_ROWS, `每周事项行数不能少于 ${TIMELINE_MIN_ROWS} 行`)
    .max(TIMELINE_MAX_ROWS, `每周事项行数不能超过 ${TIMELINE_MAX_ROWS} 行`)
    .optional(),
  day0Date: z
    .string()
    .refine(isValidYmd, "Day 0 日期格式无效")
    .nullable()
    .optional(),
  minNegativeDay: z
    .number()
    .int("倒推起点必须为整数")
    .min(-3650, "倒推起点不能早于 -3650")
    .max(0, "倒推起点不能大于 0")
    .nullable()
    .optional(),
  dateFormat: z.enum(["dash", "dot"]).optional(),
  rowMeta: timelineRowMetaSchema.optional(),
  customHolidays: timelineCustomHolidaysSchema.optional(),
});

export type UpdateProjectTimelineInput = z.infer<
  typeof updateProjectTimelineSchema
>;
