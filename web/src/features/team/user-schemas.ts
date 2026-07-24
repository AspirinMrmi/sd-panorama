import { truncates } from "bcryptjs";
import { Role } from "@/generated/prisma/enums";
import { z } from "zod";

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
});

export const updateUserRoleSchema = z.object({
  userId: userIdSchema,
  role: roleSchema,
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

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type SetUserActiveInput = z.infer<typeof setUserActiveSchema>;
export type DeleteUserInput = z.infer<typeof deleteUserSchema>;
export type UpdateUserManagerInput = z.infer<typeof updateUserManagerSchema>;
