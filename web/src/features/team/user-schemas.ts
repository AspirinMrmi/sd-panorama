import { truncates } from "bcryptjs";
import { Role } from "@/generated/prisma/enums";
import { z } from "zod";
import { departmentIdSchema } from "./department-schemas";

export const userIdSchema = z.string().min(1).max(100);

export const loginSchema = z
  .string()
  .trim()
  .min(3)
  .max(50)
  .regex(/^[A-Za-z0-9._-]+$/);

export const bcryptPasswordByteLimitMessage =
  "密码不能超过 72 个 UTF-8 字节";

const bcryptCompatible = (schema: z.ZodString) =>
  schema.refine((password) => !truncates(password), {
    message: bcryptPasswordByteLimitMessage,
  });

export const passwordSchema = bcryptCompatible(
  z
    .string()
    .min(10, "密码至少需要 10 个字符")
    .max(100, "密码不能超过 100 个字符"),
);

export const loginPasswordSchema = bcryptCompatible(z.string().min(1));

export const roleSchema = z.enum(Role);

export const createUserSchema = z.object({
  name: z.string().trim().min(1).max(80),
  login: loginSchema,
  password: passwordSchema,
  role: roleSchema,
  managerId: userIdSchema.optional(),
  departmentId: departmentIdSchema.optional(),
});

export const updateUserRoleSchema = z.object({
  userId: userIdSchema,
  role: roleSchema,
  // 角色转换时所需的上下文：晋升主管需指定部门，降级为成员需指定直属主管。
  departmentId: departmentIdSchema.optional(),
  managerId: userIdSchema.optional(),
});

export const assignDepartmentSchema = z.object({
  userId: userIdSchema,
  departmentId: departmentIdSchema,
});

export const resetPasswordSchema = z.object({
  userId: userIdSchema,
  password: passwordSchema,
});

export const setUserActiveSchema = z.object({
  userId: userIdSchema,
  active: z.boolean(),
});

export const deleteUserSchema = z.object({
  userId: userIdSchema,
});

export const updateUserManagerSchema = z.object({
  userId: userIdSchema,
  managerId: userIdSchema.nullable(),
});

export const reorderTeamUsersSchema = z.object({
  // 顺序为用户 id 数组（首项排最前）。不使用 cuid 校验：seed 固定 id 含连字符。
  userIds: z.array(z.string().min(1)).min(1),
});

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type SetUserActiveInput = z.infer<typeof setUserActiveSchema>;
export type DeleteUserInput = z.infer<typeof deleteUserSchema>;
export type UpdateUserManagerInput = z.infer<typeof updateUserManagerSchema>;
export type ReorderUsersInput = z.infer<typeof reorderTeamUsersSchema>;
export type AssignDepartmentInput = z.infer<typeof assignDepartmentSchema>;
