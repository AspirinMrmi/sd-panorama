"use client";

import { useMemo, useState } from "react";
import { CalendarDays, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { isValidYmd } from "@/features/todos/todo-domain";
import { cn } from "@/lib/utils";

export function ymdToCalendarDate(
  ymd: string | null | undefined,
): Date | undefined {
  if (!ymd || !isValidYmd(ymd)) return undefined;
  const [year, month, day] = ymd.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function calendarDateToYmd(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

type TimelineDatePickerProps = {
  id?: string;
  ariaLabel?: string;
  value: string | null;
  defaultMonthYmd?: string;
  placeholder?: string;
  disabled?: boolean;
  title?: string;
  clearable?: boolean;
  align?: "start" | "center" | "end";
  className?: string;
  onChange: (nextYmd: string | null) => void;
};

export function TimelineDatePicker({
  id,
  ariaLabel,
  value,
  defaultMonthYmd,
  placeholder = "选择日期",
  disabled = false,
  title,
  clearable = false,
  align = "start",
  className,
  onChange,
}: TimelineDatePickerProps) {
  const [open, setOpen] = useState(false);

  const selectedDay = useMemo(() => ymdToCalendarDate(value), [value]);
  const fallbackMonth = useMemo(
    () => ymdToCalendarDate(defaultMonthYmd) ?? new Date(),
    [defaultMonthYmd],
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          title={title}
          aria-label={ariaLabel}
          className={cn(
            "h-8 justify-start gap-1.5 rounded-md px-2 font-mono text-xs font-normal tabular-nums shadow-xs hover:border-brand focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/15",
            !value && "font-sans text-muted-foreground",
            className,
          )}
        >
          <CalendarDays
            className="size-3.5 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <span className="truncate">{value ?? placeholder}</span>
        </Button>
      </PopoverTrigger>
      {open ? (
        <PopoverContent
          align={align}
          className="w-auto gap-0 p-0"
        >
          <Calendar
            mode="single"
            selected={selectedDay}
            defaultMonth={selectedDay ?? fallbackMonth}
            onSelect={(day) => {
              if (!day) return;
              onChange(calendarDateToYmd(day));
              setOpen(false);
            }}
          />
          {clearable && value ? (
            <div className="border-t border-border p-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-full justify-center rounded-md text-xs"
                onClick={() => {
                  onChange(null);
                  setOpen(false);
                }}
              >
                <X className="size-3.5" aria-hidden="true" />
                清除日期
              </Button>
            </div>
          ) : null}
        </PopoverContent>
      ) : null}
    </Popover>
  );
}
