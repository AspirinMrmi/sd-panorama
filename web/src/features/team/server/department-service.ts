import {
  createDepartmentSchema,
  deleteDepartmentSchema,
  renameDepartmentSchema,
  type CreateDepartmentInput,
  type DeleteDepartmentInput,
  type RenameDepartmentInput,
} from "@/features/team/department-schemas";
import type { Actor } from "@/lib/authorization";
import { assertAdmin, assertTeamManager } from "@/lib/authorization";

const departmentSelect = {
  id: true,
  name: true,
  teamId: true,
  createdAt: true,
  updatedAt: true,
} as const;

export type Department = {
  id: string;
  name: string;
  teamId: string;
  createdAt: Date;
  updatedAt: Date;
};

export type DepartmentOption = { id: string; name: string };

export type DepartmentServiceErrorCode =
  | "DEPARTMENT_NOT_FOUND"
  | "DEPARTMENT_EXISTS"
  | "DEPARTMENT_IN_USE";

export class DepartmentServiceError extends Error {
  constructor(readonly code: DepartmentServiceErrorCode) {
    super(code);
    this.name = "DepartmentServiceError";
  }
}

function isUniqueConstraintError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

export async function listDepartments(actor: Actor): Promise<Department[]> {
  assertTeamManager(actor);
  const { db } = await import("@/lib/db");
  return db.department.findMany({
    where: { teamId: actor.teamId },
    orderBy: { name: "asc" },
    select: departmentSelect,
  });
}

/**
 * 校验部门归属：必须存在且属于操作者所在团队。返回通过校验的 departmentId。
 */
export async function resolveDepartment(
  actor: Actor,
  departmentId: string,
): Promise<string> {
  const { db } = await import("@/lib/db");
  const department = await db.department.findFirst({
    where: { id: departmentId, teamId: actor.teamId },
    select: { id: true },
  });
  if (!department) throw new DepartmentServiceError("DEPARTMENT_NOT_FOUND");
  return department.id;
}

export async function createDepartment(
  actor: Actor,
  input: CreateDepartmentInput,
): Promise<Department> {
  assertAdmin(actor);
  const data = createDepartmentSchema.parse(input);
  const { db } = await import("@/lib/db");
  try {
    return await db.department.create({
      data: { name: data.name, teamId: actor.teamId },
      select: departmentSelect,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new DepartmentServiceError("DEPARTMENT_EXISTS");
    }
    throw error;
  }
}

export async function renameDepartment(
  actor: Actor,
  input: RenameDepartmentInput,
): Promise<Department> {
  assertAdmin(actor);
  const data = renameDepartmentSchema.parse(input);
  const { db } = await import("@/lib/db");
  const existing = await db.department.findFirst({
    where: { id: data.departmentId, teamId: actor.teamId },
    select: { id: true },
  });
  if (!existing) throw new DepartmentServiceError("DEPARTMENT_NOT_FOUND");
  try {
    return await db.department.update({
      where: { id: existing.id },
      data: { name: data.name },
      select: departmentSelect,
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new DepartmentServiceError("DEPARTMENT_EXISTS");
    }
    throw error;
  }
}

export async function deleteDepartment(
  actor: Actor,
  input: DeleteDepartmentInput,
): Promise<Department> {
  assertAdmin(actor);
  const data = deleteDepartmentSchema.parse(input);
  const { db } = await import("@/lib/db");
  const department = await db.department.findFirst({
    where: { id: data.departmentId, teamId: actor.teamId },
    select: { id: true, name: true, teamId: true, createdAt: true, updatedAt: true },
  });
  if (!department) throw new DepartmentServiceError("DEPARTMENT_NOT_FOUND");

  // 仍有在职主管归属该部门时禁止删除（避免主管失去部门、其成员失去派生部门）。
  const supervisorCount = await db.user.count({
    where: {
      departmentId: department.id,
      role: "SUPERVISOR",
      deletedAt: null,
    },
  });
  if (supervisorCount > 0) throw new DepartmentServiceError("DEPARTMENT_IN_USE");

  await db.department.delete({ where: { id: department.id } });
  return department;
}
