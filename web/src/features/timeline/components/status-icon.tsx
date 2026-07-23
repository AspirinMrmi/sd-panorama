import {
  Check,
  Circle,
  CircleAlert,
  LoaderCircle,
  type LucideIcon,
} from "lucide-react";
import type { NodeStatus } from "@/features/timeline/domain/types";
import { cn } from "@/lib/cn";

const iconByStatus: Record<NodeStatus, LucideIcon> = {
  COMPLETED: Check,
  IN_PROGRESS: LoaderCircle,
  BLOCKED: CircleAlert,
  NOT_STARTED: Circle,
};

const classByStatus: Record<NodeStatus, string> = {
  COMPLETED: "bg-emerald-600 text-white",
  IN_PROGRESS: "bg-blue-600 text-white ring-4 ring-blue-100",
  BLOCKED: "bg-red-600 text-white",
  NOT_STARTED: "bg-slate-300 text-white",
};

type StatusIconProps = {
  status: NodeStatus;
};

export function StatusIcon({ status }: StatusIconProps) {
  const Icon = iconByStatus[status];

  return (
    <span
      className={cn(
        "relative z-10 grid size-7 shrink-0 place-items-center rounded-full shadow-[0_0_0_4px_white]",
        classByStatus[status],
      )}
      aria-hidden="true"
    >
      <Icon className={cn("size-4", status === "IN_PROGRESS" && "animate-spin")} />
    </span>
  );
}
