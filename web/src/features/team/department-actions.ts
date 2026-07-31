"use server";

import { revalidatePath } from "next/cache";
import {
  createDepartment,
  deleteDepartment,
  renameDepartment,
  DepartmentServiceError,
  type Department,
  type DepartmentServiceErrorCode,
} from "@/features/team/server/department-service";
import {
  createDepartmentSchema,
  deleteDepartmentSchema,
  renameDepartmentSchema,
  type CreateDepartmentInput,
  type DeleteDepartmentInput,
  type RenameDepartmentInput,
} from "@/features/team/department-schemas";
import { requireUser } from "@/lib/authorization";

export type DepartmentActionErrorCode =
  | DepartmentServiceErrorCode
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "VALIDATION_ERROR"
  | "SAVE_FAILED";

export type DepartmentActionResult =
  | { ok: true; department: Department }
  | { ok: false; code: DepartmentActionErrorCode; message: string };

export type CreateDepartmentAction = (
  input: CreateDepartmentInput,
) => Promise<DepartmentActionResult>;
export type RenameDepartmentAction = (
  input: RenameDepartmentInput,
) => Promise<DepartmentActionResult>;
export type DeleteDepartmentAction = (
  input: DeleteDepartmentInput,
) => Promise<DepartmentActionResult>;

const errorMessages: Record<DepartmentActionErrorCode, string> = {
  DEPARTMENT_NOT_FOUND: "部门不存在或不属于当前团队",
  DEPARTMENT_EXISTS: "部门名称已存在",
  DEPARTMENT_IN_USE: "仍有主管归属该部门，无法删除",
  UNAUTHENTICATED: "登录状态已失效，请重新登录",
  FORBIDDEN: "无权维护部门",
  VALIDATION_ERROR: "请检查部门信息后重试",
  SAVE_FAILED: "保存失败，请稍后重试",
};

function failure(error: unknown): DepartmentActionResult {
  if (error instanceof DepartmentServiceError) {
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
  return {
    ok: false,
    code: "SAVE_FAILED",
    message: errorMessages.SAVE_FAILED,
  };
}

function success(department: Department): DepartmentActionResult {
  try {
    revalidatePath("/team");
    return { ok: true, department };
  } catch {
    return { ok: true, department };
  }
}

export const createDepartmentAction: CreateDepartmentAction = async (input) => {
  try {
    const actor = await requireUser();
    const parsed = createDepartmentSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        code: "VALIDATION_ERROR",
        message: errorMessages.VALIDATION_ERROR,
      };
    }
    return success(await createDepartment(actor, parsed.data));
  } catch (error) {
    return failure(error);
  }
};

export const renameDepartmentAction: RenameDepartmentAction = async (input) => {
  try {
    const actor = await requireUser();
    const parsed = renameDepartmentSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        code: "VALIDATION_ERROR",
        message: errorMessages.VALIDATION_ERROR,
      };
    }
    return success(await renameDepartment(actor, parsed.data));
  } catch (error) {
    return failure(error);
  }
};

export const deleteDepartmentAction: DeleteDepartmentAction = async (input) => {
  try {
    const actor = await requireUser();
    const parsed = deleteDepartmentSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        code: "VALIDATION_ERROR",
        message: errorMessages.VALIDATION_ERROR,
      };
    }
    await deleteDepartment(actor, parsed.data);
    revalidatePath("/team");
    return { ok: true, department: { id: parsed.data.departmentId, name: "", teamId: "", createdAt: new Date(0), updatedAt: new Date(0) } };
  } catch (error) {
    return failure(error);
  }
};
