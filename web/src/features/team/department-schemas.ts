import { z } from "zod";

export const departmentIdSchema = z.string().min(1).max(100);

export const departmentNameSchema = z
  .string()
  .trim()
  .min(1, "部门名称不能为空")
  .max(60, "部门名称不能超过 60 个字符");

export const createDepartmentSchema = z.object({
  name: departmentNameSchema,
});

export const renameDepartmentSchema = z.object({
  departmentId: departmentIdSchema,
  name: departmentNameSchema,
});

export const deleteDepartmentSchema = z.object({
  departmentId: departmentIdSchema,
});

export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>;
export type RenameDepartmentInput = z.infer<typeof renameDepartmentSchema>;
export type DeleteDepartmentInput = z.infer<typeof deleteDepartmentSchema>;
