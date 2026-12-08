import { notFound } from "next/navigation";
import { ProjectTimelineWorkspace } from "@/features/project-timeline/components/project-timeline-workspace";
import {
  getProjectTimelinePageData,
  TimelineQueryError,
} from "@/features/project-timeline/server/timeline-queries";
import type { ProjectTimelinePageData } from "@/features/project-timeline/timeline-domain";
import { isValidYmd } from "@/features/todos/todo-domain";
import { requireUser } from "@/lib/authorization";

export const metadata = {
  title: "项目 Timeline",
};

type ProjectTimelinePageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function ProjectTimelinePage({
  params,
  searchParams,
}: ProjectTimelinePageProps) {
  const [{ id }, rawSearchParams] = await Promise.all([params, searchParams]);
  const actor = await requireUser();

  let pageData: ProjectTimelinePageData;
  try {
    pageData = await getProjectTimelinePageData(actor, id);
  } catch (error) {
    if (error instanceof TimelineQueryError) {
      notFound();
    }
    throw error;
  }

  const rawDate = rawSearchParams.date;
  const initialDate =
    typeof rawDate === "string" && isValidYmd(rawDate) ? rawDate : undefined;

  const rawTodoId = rawSearchParams.todoId;
  const initialTodoId =
    typeof rawTodoId === "string" && rawTodoId.trim().length > 0
      ? rawTodoId.trim()
      : undefined;

  return (
    <ProjectTimelineWorkspace
      key={pageData.project.id}
      initialData={pageData}
      initialHighlightDate={initialDate}
      initialHighlightTodoId={initialTodoId}
    />
  );
}
