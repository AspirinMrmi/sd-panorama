"use server";

import { revalidatePath } from "next/cache";
import {
  assignSupervisorDepartment,
  createUser,
  deleteUser,
  reorderTeamUsers,
  resetPassword,
  setUserActive,
  updateUserManager,
  updateUserRole,
  UserServiceError,
  type TeamUser,
  type UserServiceErrorCode,
} from "@/features/team/server/user-service";
import {
  assignDepartmentSchema,
  createUserSchema,
  deleteUserSchema,
  reorderTeamUsersSchema,
  resetPasswordSchema,
  setUserActiveSchema,
  updateUserManagerSchema,
  updateUserRoleSchema,
  type AssignDepartmentInput,
  type CreateUserInput,
  type DeleteUserInput,
  type ReorderUsersInput,
  type ResetPasswordInput,
  type SetUserActiveInput,
  type UpdateUserManagerInput,
  type UpdateUserRoleInput,
} from "@/features/team/user-schemas";
import { requireUser } from "@/lib/authorization";

export type UserActionErrorCode =
  | UserServiceErrorCode
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "VALIDATION_ERROR"
  | "SAVE_FAILED";

export type UserActionResult =
  | { ok: true; user: TeamUser; refreshFailed?: true }
  | { ok: false; code: UserActionErrorCode; message: string };

export type ReorderUsersAction = (
  input: ReorderUsersInput,
) => Promise<
  { ok: true } | { ok: false; code: UserActionErrorCode; message: string }
>;

export type CreateUserAction = (input: CreateUserInput) => Promise<UserActionResult>;
export type UpdateUserRoleAction = (
  input: UpdateUserRoleInput,
) => Promise<UserActionResult>;
export type ResetPasswordAction = (
  input: ResetPasswordInput,
) => Promise<UserActionResult>;
export type SetUserActiveAction = (
  input: SetUserActiveInput,
) => Promise<UserActionResult>;
export type DeleteUserAction = (
  input: DeleteUserInput,
) => Promise<UserActionResult>;
export type UpdateUserManagerAction = (
  input: UpdateUserManagerInput,
) => Promise<UserActionResult>;
export type AssignDepartmentAction = (
  input: AssignDepartmentInput,
) => Promise<UserActionResult>;

const errorMessages: Record<UserActionErrorCode, string> = {
  LOGIN_EXISTS: "登录账号已存在",
  USER_NOT_FOUND: "成员不存在或不属于当前团队",
  CANNOT_DISABLE_SELF: "不能停用当前登录账号",
  CANNOT_DEMOTE_SELF: "不能降低当前登录账号的管理员角色",
  CANNOT_DELETE_SELF: "不能删除当前登录账号",
  LAST_ACTIVE_ADMIN: "团队必须至少保留一个启用中的管理员",
  CANNOT_MANAGE_ADMIN: "无权操作管理员账号",
  INVALID_MANAGER: "成员只能归属启用中且已设部门的主管",
  DEPARTMENT_REQUIRED: "主管必须指定部门",
  MANAGER_REQUIRED: "成员必须指定直属主管",
  USER_VERSION_CONFLICT: "成员信息已被更新，请刷新后重试",
  INVALID_ORDER: "成员顺序不合法",
  DEMO_ACCOUNT_PROTECTED: "演示模式已保护核心体验账号，不可修改或删除",
  UNAUTHENTICATED: "登录状态已失效，请重新登录",
  FORBIDDEN: "无权维护团队成员",
  VALIDATION_ERROR: "请检查成员信息后重试",
  SAVE_FAILED: "保存失败，请稍后重试",
};

function failure(error: unknown): UserActionResult {
  if (error instanceof UserServiceError) {
    return { ok: false, code: error.code, message: errorMessages[error.code] };
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "FORBIDDEN" || error.code === "UNAUTHENTICATED")
  ) {
    const code = error.code;
    return { ok: false, code, message: errorMessages[code] };
  }
  return { ok: false, code: "SAVE_FAILED", message: errorMessages.SAVE_FAILED };
}

function success(user: TeamUser): UserActionResult {
  try {
    revalidatePath("/team");
    return { ok: true, user };
  } catch {
    return { ok: true, user, refreshFailed: true };
  }
}

export const createUserAction: CreateUserAction = async (input) => {
  try {
    const actor = await requireUser();
    const parsed = createUserSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        code: "VALIDATION_ERROR",
        message: errorMessages.VALIDATION_ERROR,
      };
    }
    return success(await createUser(actor, parsed.data));
  } catch (error) {
    return failure(error);
  }
};

export const updateUserRoleAction: UpdateUserRoleAction = async (input) => {
  try {
    const actor = await requireUser();
    const parsed = updateUserRoleSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        code: "VALIDATION_ERROR",
        message: errorMessages.VALIDATION_ERROR,
      };
    }
    return success(
      await updateUserRole(actor, parsed.data.userId, parsed.data.role, {
        departmentId: parsed.data.departmentId,
        managerId: parsed.data.managerId,
      }),
    );
  } catch (error) {
    return failure(error);
  }
};

export const assignSupervisorDepartmentAction: AssignDepartmentAction = async (input) => {
  try {
    const actor = await requireUser();
    const parsed = assignDepartmentSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        code: "VALIDATION_ERROR",
        message: errorMessages.VALIDATION_ERROR,
      };
    }
    return success(await assignSupervisorDepartment(actor, parsed.data));
  } catch (error) {
    return failure(error);
  }
};

export const resetPasswordAction: ResetPasswordAction = async (input) => {
  try {
    const actor = await requireUser();
    const parsed = resetPasswordSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        code: "VALIDATION_ERROR",
        message: errorMessages.VALIDATION_ERROR,
      };
    }
    return success(await resetPassword(actor, parsed.data.userId, parsed.data.password));
  } catch (error) {
    return failure(error);
  }
};

export const setUserActiveAction: SetUserActiveAction = async (input) => {
  try {
    const actor = await requireUser();
    const parsed = setUserActiveSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        code: "VALIDATION_ERROR",
        message: errorMessages.VALIDATION_ERROR,
      };
    }
    return success(await setUserActive(actor, parsed.data.userId, parsed.data.active));
  } catch (error) {
    return failure(error);
  }
};

export const deleteUserAction: DeleteUserAction = async (input) => {
  try {
    const actor = await requireUser();
    const parsed = deleteUserSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        code: "VALIDATION_ERROR",
        message: errorMessages.VALIDATION_ERROR,
      };
    }
    return success(await deleteUser(actor, parsed.data.userId));
  } catch (error) {
    return failure(error);
  }
};

export const updateUserManagerAction: UpdateUserManagerAction = async (input) => {
  try {
    const actor = await requireUser();
    const parsed = updateUserManagerSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        code: "VALIDATION_ERROR",
        message: errorMessages.VALIDATION_ERROR,
      };
    }
    return success(
      await updateUserManager(actor, parsed.data.userId, parsed.data.managerId),
    );
  } catch (error) {
    return failure(error);
  }
};

export const reorderTeamUsersAction: ReorderUsersAction = async (input) => {
  try {
    const actor = await requireUser();
    const parsed = reorderTeamUsersSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        code: "VALIDATION_ERROR",
        message: errorMessages.VALIDATION_ERROR,
      };
    }
    await reorderTeamUsers(actor, parsed.data.userIds);
    revalidatePath("/team");
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
};
