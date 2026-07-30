import { History } from "lucide-react";
import type { ProjectAuditView } from "@/features/audit/server/audit-queries";

function formatAuditTime(value: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(value));
}

export function AuditList({ events }: { events: ProjectAuditView[] }) {
  if (events.length === 0) {
    return (
      <div className="flex h-44 flex-col items-center justify-center border border-dashed border-border text-muted-foreground">
        <History className="mb-2 size-5" aria-hidden="true" />
        <p className="text-xs">暂无操作记录</p>
      </div>
    );
  }

  return (
    <ol className="divide-y divide-slate-200 border-y border-border">
      {events.slice(0, 100).map((event) => (
        <li key={event.id} className="grid grid-cols-[112px_1fr] gap-3 py-3">
          <time
            dateTime={event.createdAt}
            className="text-[11px] tabular-nums text-muted-foreground"
          >
            {formatAuditTime(event.createdAt)}
          </time>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-foreground">
                {event.actionLabel}
              </span>
              <span className="truncate text-[11px] text-muted-foreground">
                {event.actorName}
              </span>
            </div>
            <p className="mt-1 break-words text-xs leading-5 text-muted-foreground">
              {event.summary}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
