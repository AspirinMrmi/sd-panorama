import { requireUser } from "@/lib/authorization";
import { listUserTodos } from "@/features/todos/server/todo-queries";
import { TodosWorkspace } from "@/features/todos/components/todos-workspace";

export const metadata = {
  title: "待办清单",
};

export default async function TodosPage() {
  const actor = await requireUser();
  const { todayYmd, todos } = await listUserTodos(actor);

  return (
    <TodosWorkspace initialTodayYmd={todayYmd} initialTodos={todos} />
  );
}
