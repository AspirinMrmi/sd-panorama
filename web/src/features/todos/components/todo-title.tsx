import type { TodoTitleRun } from "@/features/todos/todo-title-rich";
import { cn } from "@/lib/utils";

type TodoTitleProps = {
  title: string;
  titleRuns?: TodoTitleRun[] | null;
  done?: boolean;
};

/**
 * 渲染待办标题（支持纯文本降级与结构化富文本片段）；已完成态自动褪色为父级灰色划线。
 */
export function TodoTitle({ title, titleRuns, done = false }: TodoTitleProps) {
  if (!titleRuns || titleRuns.length === 0) {
    return <>{title}</>;
  }

  return (
    <>
      {titleRuns.map((run, idx) => {
        const className = cn(
          run.bold && "font-bold",
          run.italic && "italic",
          !done && run.underline && run.strike
            ? "[text-decoration-line:underline_line-through] underline-offset-2"
            : !done && run.underline
              ? "underline underline-offset-2"
              : !done && run.strike
                ? "line-through"
                : undefined,
        );

        const hasColor = !done && Boolean(run.color);
        const hasBg = !done && Boolean(run.bg);

        if (!className && !hasColor && !hasBg) {
          return <span key={idx}>{run.text}</span>;
        }

        return (
          <span
            key={idx}
            data-todo-color={hasColor ? run.color : undefined}
            data-todo-bg={hasBg ? run.bg : undefined}
            className={className || undefined}
          >
            {run.text}
          </span>
        );
      })}
    </>
  );
}
