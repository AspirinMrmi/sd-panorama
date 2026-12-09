"use server";

import { revalidatePath } from "next/cache";
import {
  createTemplateSchema,
  deleteTemplateSchema,
  updateTemplateSchema,
  type CreateTemplateInput,
  type UpdateTemplateInput,
} from "@/features/templates/schemas";
import {
  createTemplate,
  deleteTemplate,
  updateTemplate,
  type TemplateWithNodes,
} from "@/features/templates/server/template-service";
import { requireUser } from "@/lib/authorization";

export type TemplateActionErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "SOURCE_NOT_FOUND"
  | "NO_DEPARTMENT"
  | "NAME_EXISTS"
  | "VALIDATION_ERROR"
  | "SAVE_FAILED";

export type TemplateActionResult =
  | { ok: true; template: TemplateWithNodes; refreshFailed?: true }
  | { ok: true; id: string; refreshFailed?: true }
  | { ok: false; code: TemplateActionErrorCode; message: string };

const errorMessages: Record<TemplateActionErrorCode, string> = {
  UNAUTHENTICATED: "登录状态已失效，请重新登录",
  FORBIDDEN: "仅模板创建者可编辑或删除该模板",
  NOT_FOUND: "模板不存在或无权访问",
  SOURCE_NOT_FOUND: "所选源模板不存在或不支持 Fork",
  NO_DEPARTMENT: "当前账号尚未归属部门，请联系管理员分配部门后再创建原创模板",
  NAME_EXISTS: "当前范围已存在同名模板，请更换名称",
  VALIDATION_ERROR: "请填写模板名称并至少保留一个节点",
  SAVE_FAILED: "保存失败，请重试",
};

function errorCode(error: unknown): TemplateActionErrorCode {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
  ) {
    switch (error.code) {
      case "UNAUTHENTICATED":
        return "UNAUTHENTICATED";
      case "FORBIDDEN":
        return "FORBIDDEN";
      case "TEMPLATE_NOT_FOUND":
        return "NOT_FOUND";
      case "SOURCE_TEMPLATE_NOT_FOUND":
        return "SOURCE_NOT_FOUND";
      case "NO_DEPARTMENT":
        return "NO_DEPARTMENT";
      case "TEMPLATE_NAME_EXISTS":
        return "NAME_EXISTS";
    }
  }
  return "SAVE_FAILED";
}

function validationResult(): TemplateActionResult {
  return {
    ok: false,
    code: "VALIDATION_ERROR",
    message: errorMessages.VALIDATION_ERROR,
  };
}

function revalidateTemplateConsumers() {
  let refreshFailed = false;
  for (const path of ["/templates", "/projects"]) {
    try {
      revalidatePath(path);
    } catch {
      refreshFailed = true;
    }
  }
  return refreshFailed;
}

export async function createTemplateAction(
  input: CreateTemplateInput,
): Promise<TemplateActionResult> {
  const parsed = createTemplateSchema.safeParse(input);
  if (!parsed.success) return validationResult();

  try {
    const template = await createTemplate(await requireUser(), parsed.data);
    const refreshFailed = revalidateTemplateConsumers();
    return refreshFailed
      ? { ok: true, template, refreshFailed: true }
      : { ok: true, template };
  } catch (error) {
    const code = errorCode(error);
    return { ok: false, code, message: errorMessages[code] };
  }
}

export async function updateTemplateAction(
  input: UpdateTemplateInput,
): Promise<TemplateActionResult> {
  const parsed = updateTemplateSchema.safeParse(input);
  if (!parsed.success) return validationResult();

  try {
    const template = await updateTemplate(await requireUser(), parsed.data);
    const refreshFailed = revalidateTemplateConsumers();
    return refreshFailed
      ? { ok: true, template, refreshFailed: true }
      : { ok: true, template };
  } catch (error) {
    const code = errorCode(error);
    return { ok: false, code, message: errorMessages[code] };
  }
}

export async function deleteTemplateAction(id: string): Promise<TemplateActionResult> {
  if (!deleteTemplateSchema.safeParse(id).success) return validationResult();

  try {
    const template = await deleteTemplate(await requireUser(), id);
    const refreshFailed = revalidateTemplateConsumers();
    return refreshFailed
      ? { ok: true, id: template.id, refreshFailed: true }
      : { ok: true, id: template.id };
  } catch (error) {
    const code = errorCode(error);
    return { ok: false, code, message: errorMessages[code] };
  }
}
