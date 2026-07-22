import { Role } from "@/generated/prisma/enums";
import { z } from "zod";

export const userIdSchema = z.string().min(1).max(100);

export const loginSchema = z
  .string()
  .trim()
  .min(3)
  .max(50)
  .regex(/^[A-Za-z0-9._-]+$/);

export const passwordSchema = z.string().min(10).max(100);

export const roleSchema = z.enum(Role);

export const createUserSchema = z.object({
  name: z.string().trim().min(1).max(80),
  login: loginSchema,
  password: passwordSchema,
  role: roleSchema,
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

export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type SetUserActiveInput = z.infer<typeof setUserActiveSchema>;
