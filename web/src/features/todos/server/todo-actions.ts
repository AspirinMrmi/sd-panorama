"use server";

import { revalidatePath } from "next/cache";
import { requireUser, type Actor } from "@/lib/authorization";
import type { TodoView } from "../todo-domain";
import {
  createTodoSchema,
  reorderTodosSchema,
  rescheduleTodoSchema,
  todoIdSchema,
  toggleTodoStatusSchema,
  updateTodoSchema,
} from "../todo-schemas";
import {
  createTodo,
  deleteTodo,
  reorderTodos,
  TodoQueryError,
  type TodoQueryErrorCode,
  updateTodo,
} from "./todo-queries";

export type TodoActionErrorCode =
  | "UNAUTHENTICATED"
  | "VALIDATION"
  | "TODO_NOT_FOUND"
  | "PAST_DATE_NOT_ALLOWED"
  | "PROJECT_NOT_FOUND"
  | "UNKNOWN";

export type TodoActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; code: TodoActionErrorCode; message: string };

function isUnauthenticatedError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "UNAUTHENTICATED"
  );
}

function messageFor(code: TodoQueryErrorCode): string {
  switch (code) {
    case "TODO_NOT_FOUND":
      return "待办事项不存在或已被删除";
    case "PAST_DATE_NOT_ALLOWED":
      return "未完成任务不能排到今天之前";
    case "PROJECT_NOT_FOUND":
      return "关联项目不存在或无权绑定";
  }
}

type RevalidateTargets = {
  projectId?: string | null;
  allTimelines?: boolean;
};

function revalidateTodoPaths(targets: RevalidateTargets = {}) {
  try {
    revalidatePath("/todos");
    if (targets.projectId) {
      revalidatePath(`/projects/${targets.projectId}/timeline`);
    }
    if (targets.allTimelines) {
      revalidatePath("/projects/[id]/timeline", "page");
    }
  } catch {
    // 变更已落库，缓存失效异常不影响返回结果（并兼容单测环境）。
  }
}

async function resolveActor(): Promise<
  { ok: true; actor: Actor } | { ok: false; result: TodoActionResult<never> }
> {
  try {
    const actor = await requireUser();
    return { ok: true, actor };
  } catch (error) {
    if (isUnauthenticatedError(error)) {
      return {
        ok: false,
        result: { ok: false, code: "UNAUTHENTICATED", message: "请先登录" },
      };
    }
    return {
      ok: false,
      result: {
        ok: false,
        code: "UNKNOWN",
        message: "操作失败，请稍后重试",
      },
    };
  }
}

async function executeMutation<T>(
  run: () => Promise<T>,
  getTargets?: (data: T) => RevalidateTargets,
): Promise<TodoActionResult<T>> {
  try {
    const data = await run();
    revalidateTodoPaths(getTargets ? getTargets(data) : undefined);
    return { ok: true, data };
  } catch (error) {
    if (error instanceof TodoQueryError) {
      return {
        ok: false,
        code: error.code,
        message: messageFor(error.code),
      };
    }
    return {
      ok: false,
      code: "UNKNOWN",
      message: "操作失败，请稍后重试",
    };
  }
}

export async function createTodoAction(
  input: unknown,
): Promise<TodoActionResult<TodoView>> {
  const authResult = await resolveActor();
  if (!authResult.ok) return authResult.result;

  const parsed = createTodoSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION",
      message: parsed.error.issues[0]?.message ?? "输入不合法",
    };
  }

  return executeMutation(
    () => createTodo(authResult.actor, parsed.data),
    (created) => ({ projectId: created.projectId }),
  );
}

export async function updateTodoAction(
  input: unknown,
): Promise<TodoActionResult<{ todo: TodoView; autoRolledTo: string | null }>> {
  const authResult = await resolveActor();
  if (!authResult.ok) return authResult.result;

  const parsed = updateTodoSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION",
      message: parsed.error.issues[0]?.message ?? "输入不合法",
    };
  }

  return executeMutation(
    () => updateTodo(authResult.actor, parsed.data),
    (res) => ({
      projectId: res.todo.projectId,
      allTimelines: parsed.data.projectId !== undefined,
    }),
  );
}

export async function toggleTodoStatusAction(
  input: unknown,
): Promise<TodoActionResult<{ todo: TodoView; autoRolledTo: string | null }>> {
  const authResult = await resolveActor();
  if (!authResult.ok) return authResult.result;

  const parsed = toggleTodoStatusSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION",
      message: parsed.error.issues[0]?.message ?? "输入不合法",
    };
  }

  return executeMutation(
    () => updateTodo(authResult.actor, parsed.data),
    (res) => ({ projectId: res.todo.projectId }),
  );
}

export async function rescheduleTodoAction(
  input: unknown,
): Promise<TodoActionResult<{ todo: TodoView; autoRolledTo: string | null }>> {
  const authResult = await resolveActor();
  if (!authResult.ok) return authResult.result;

  const parsed = rescheduleTodoSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION",
      message: parsed.error.issues[0]?.message ?? "输入不合法",
    };
  }

  return executeMutation(
    () => updateTodo(authResult.actor, parsed.data),
    (res) => ({ projectId: res.todo.projectId }),
  );
}

export async function deleteTodoAction(
  id: string,
): Promise<TodoActionResult<void>> {
  const authResult = await resolveActor();
  if (!authResult.ok) return authResult.result;

  const parsedId = todoIdSchema.safeParse(id);
  if (!parsedId.success) {
    return {
      ok: false,
      code: "VALIDATION",
      message: parsedId.error.issues[0]?.message ?? "输入不合法",
    };
  }

  return executeMutation(
    () => deleteTodo(authResult.actor, parsedId.data),
    () => ({ allTimelines: true }),
  );
}

export async function reorderTodosAction(
  input: unknown,
): Promise<TodoActionResult<void>> {
  const authResult = await resolveActor();
  if (!authResult.ok) return authResult.result;

  const parsed = reorderTodosSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      code: "VALIDATION",
      message: parsed.error.issues[0]?.message ?? "输入不合法",
    };
  }

  return executeMutation(() =>
    reorderTodos(authResult.actor, parsed.data.orderedIds),
  );
}
