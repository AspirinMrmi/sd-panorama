import { requireUser } from "@/lib/authorization";
import { listOwnedProjectOptions } from "@/features/project-timeline/server/timeline-queries";
import { listUserTodos } from "@/features/todos/server/todo-queries";
import { TodosWorkspace } from "@/features/todos/components/todos-workspace";

export const metadata = {
  title: "待办清单",
};

type TodosPageProps = {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
};

export default async function TodosPage({ searchParams }: TodosPageProps) {
  const actor = await requireUser();
  const [resolvedParams, { todayYmd, todos }, projectOptions] =
    await Promise.all([
      searchParams ? searchParams : Promise.resolve(undefined),
      listUserTodos(actor),
      listOwnedProjectOptions(actor),
    ]);

  const rawProjectId = resolvedParams?.projectId;
  const projectIdParam = Array.isArray(rawProjectId)
    ? rawProjectId[0]
    : rawProjectId;
  const trimmedProjectId = projectIdParam?.trim();
  const initialProjectFilter =
    trimmedProjectId &&
    (trimmedProjectId === "NONE" ||
      projectOptions.some((p) => p.id === trimmedProjectId) ||
      todos.some((t) => t.projectId === trimmedProjectId))
      ? trimmedProjectId
      : "ALL";

  return (
    <TodosWorkspace
      initialTodayYmd={todayYmd}
      initialTodos={todos}
      initialProjectOptions={projectOptions}
      initialProjectFilter={initialProjectFilter}
    />
  );
}
