"use server";

import { revalidatePath } from "next/cache";
import { createProjectSchema } from "@/features/projects/schemas";
import {
  createProject,
  ProjectServiceError,
} from "@/features/projects/server/project-service";
import { requireUser } from "@/lib/authorization";

export type CreateProjectActionResult =
  | { ok: true; projectId: string }
  | {
      ok: false;
      code:
        | "UNAUTHENTICATED"
        | "FORBIDDEN"
        | "VALIDATION_ERROR"
        | "PROJECT_CODE_EXISTS"
        | "TEMPLATE_NOT_FOUND"
        | "SAVE_FAILED";
      message: string;
    };

export type CreateProjectActionState = CreateProjectActionResult | undefined;

export type CreateProjectAction = (
  previousState: CreateProjectActionState,
  formData: FormData,
) => Promise<CreateProjectActionResult>;

function formString(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}
export async function createProjectAction(
  _previousState: CreateProjectActionState,
  formData: FormData,
): Promise<CreateProjectActionResult> {
  try {
    const actor = await requireUser();
    const templateId = formString(formData, "templateId");
    const parsed = createProjectSchema.safeParse({
      code: formString(formData, "code"),
      name: formString(formData, "name"),
      customer: formString(formData, "customer"),
      description: formString(formData, "description"),
      templateId: templateId || null,
    });

    if (!parsed.success) {
      return {
        ok: false,
        code: "VALIDATION_ERROR",
        message: "请检查项目表单后重试",
      };
    }

    const project = await createProject(actor, parsed.data);
    revalidatePath("/projects");

    return { ok: true, projectId: project.id };
  } catch (error) {
    if (
      error instanceof ProjectServiceError &&
      error.code === "PROJECT_CODE_EXISTS"
    ) {
      return {
        ok: false,
        code: "PROJECT_CODE_EXISTS",
        message: "项目编号已存在",
      };
    }

    if (
      error instanceof ProjectServiceError &&
      error.code === "TEMPLATE_NOT_FOUND"
    ) {
      return {
        ok: false,
        code: "TEMPLATE_NOT_FOUND",
        message: "所选节点模板不存在或不可用",
      };
    }

    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error.code === "FORBIDDEN" || error.code === "UNAUTHENTICATED")
    ) {
      const code = error.code;
      return {
        ok: false,
        code,
        message:
          code === "UNAUTHENTICATED"
            ? "登录状态已失效，请重新登录"
            : "无权创建项目",
      };
    }

    return {
      ok: false,
      code: "SAVE_FAILED",
      message: "创建项目失败，请稍后重试",
    };
  }
}
