"use client";

import { useMemo, useState } from "react";
import { CalendarDays, X } from "lucide-react";
import { toast } from "sonner";
import {
  isUnauthenticatedActionResult,
  redirectToLogin,
} from "@/features/auth/client/redirect-to-login";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { updateNodeAction } from "@/features/timeline/actions";
import type { NodeStatus } from "@/features/timeline/domain/types";
import type { UpdateNodeResult } from "@/features/timeline/server/update-node";

type Props = {
  projectId: string;
  projectVersion: number;
  nodeId: string;
  status: NodeStatus;
  plannedCompletedAt: Date | null;
  actualCompletedAt: Date | null;
  readOnly?: boolean;
  onCommitted: (result: UpdateNodeResult) => void;
};

const shanghaiDateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function shanghaiDateParts(value: Date) {
  const parts = Object.fromEntries(
    shanghaiDateFormatter
      .formatToParts(value)
      .map((part) => [part.type, Number(part.value)]),
  );
  return { year: parts.year, month: parts.month, day: parts.day };
}

function formatShanghaiDate(value: Date) {
  const { year, month, day } = shanghaiDateParts(value);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function calendarDate(value: Date) {
  const { year, month, day } = shanghaiDateParts(value);
  return new Date(year, month - 1, day);
}

function shanghaiMidnight(value: Date) {
  return new Date(
    Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()) -
      8 * 60 * 60 * 1000,
  );
}

function sameDate(left: Date | null, right: Date | null) {
  return left?.getTime() === right?.getTime();
}

export function NodeDatePicker({
  projectId,
  projectVersion,
  nodeId,
  status,
  plannedCompletedAt,
  actualCompletedAt,
  readOnly = false,
  onCommitted,
}: Props) {
  const [dateOverride, setDateOverride] = useState<{
    plannedDate: Date | null;
    actualDate: Date | null;
    sourcePlannedDate: Date | null;
    sourceActualDate: Date | null;
  } | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const usesOverride =
    dateOverride &&
    sameDate(dateOverride.sourcePlannedDate, plannedCompletedAt) &&
    sameDate(dateOverride.sourceActualDate, actualCompletedAt);
  const plannedDate = usesOverride
    ? dateOverride.plannedDate
    : plannedCompletedAt;
  const actualDate = usesOverride
    ? dateOverride.actualDate
    : actualCompletedAt;
  const editsActualDate = status === "COMPLETED";
  const displayedDate =
    editsActualDate && actualDate ? actualDate : plannedDate;
  const buttonText = displayedDate
    ? `${editsActualDate && actualDate ? "实际" : "计划"} ${formatShanghaiDate(displayedDate)}`
    : "未排期";
  const selectedDay = useMemo(
    () => (displayedDate ? calendarDate(displayedDate) : undefined),
    [displayedDate],
  );

  async function commitDate(nextDate: Date | null) {
    const previousPlannedDate = plannedDate;
    const previousActualDate = actualDate;
    setDateOverride({
      plannedDate: editsActualDate ? plannedDate : nextDate,
      actualDate: editsActualDate ? nextDate : actualDate,
      sourcePlannedDate: plannedCompletedAt,
      sourceActualDate: actualCompletedAt,
    });
    setIsOpen(false);
    setIsSaving(true);

    try {
      const response = await updateNodeAction({
        projectId,
        nodeId,
        expectedVersion: projectVersion,
        ...(editsActualDate
          ? { actualCompletedAt: nextDate }
          : { plannedCompletedAt: nextDate }),
      });

      if (!response.ok) {
        if (isUnauthenticatedActionResult(response)) {
          redirectToLogin();
          return;
        }
        setDateOverride({
          plannedDate: previousPlannedDate,
          actualDate: previousActualDate,
          sourcePlannedDate: plannedCompletedAt,
          sourceActualDate: actualCompletedAt,
        });
        toast.error(response.message);
        return;
      }

      const committedNode = response.result.changedNodes.find(
        (node) => node.id === nodeId,
      );
      if (committedNode) {
        setDateOverride({
          plannedDate: committedNode.plannedCompletedAt,
          actualDate: committedNode.actualCompletedAt,
          sourcePlannedDate: plannedCompletedAt,
          sourceActualDate: actualCompletedAt,
        });
      }
      onCommitted(response.result);
    } catch {
      setDateOverride({
        plannedDate: previousPlannedDate,
        actualDate: previousActualDate,
        sourcePlannedDate: plannedCompletedAt,
        sourceActualDate: actualCompletedAt,
      });
      toast.error("保存失败，请重试");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isSaving || readOnly}
          className="h-7 rounded-md px-2 text-xs font-normal tabular-nums text-muted-foreground"
          aria-label={buttonText}
        >
          <CalendarDays aria-hidden="true" />
          {buttonText}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="center">
        <Calendar
          mode="single"
          selected={selectedDay}
          defaultMonth={selectedDay ?? calendarDate(new Date())}
          onSelect={(day) => {
            if (day) void commitDate(shanghaiMidnight(day));
          }}
        />
        {displayedDate ? (
          <div className="border-t p-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full justify-center rounded-md text-xs"
              onClick={() => void commitDate(null)}
            >
              <X aria-hidden="true" />
              清除日期
            </Button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
