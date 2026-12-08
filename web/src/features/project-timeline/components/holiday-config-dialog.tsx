"use client";

import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  ADJUSTED_WORKDAYS_2027,
  STATUTORY_HOLIDAYS_2027,
} from "@/features/project-timeline/holidays-2027";
import type { TimelineCustomHoliday } from "@/features/project-timeline/timeline-domain";
import { formatWeekdayCn, isValidYmd } from "@/features/todos/todo-domain";
import { cn } from "@/lib/utils";
import { TimelineDatePicker } from "./timeline-date-picker";

type HolidayTab = "holidays" | "workdays";

type MergedHolidayRow = {
  date: string;
  weekday: string;
  cn: string;
  en: string;
  custom: boolean;
};

type HolidayConfigDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customHolidays: readonly TimelineCustomHoliday[];
  canEdit: boolean;
  pending?: boolean;
  onAddHoliday: (
    entry: TimelineCustomHoliday,
  ) => Promise<boolean> | boolean;
  onRemoveHoliday: (date: string) => Promise<void> | void;
};

export function HolidayConfigDialog({
  open,
  onOpenChange,
  customHolidays,
  canEdit,
  pending = false,
  onAddHoliday,
  onRemoveHoliday,
}: HolidayConfigDialogProps) {
  const [activeTab, setActiveTab] = useState<HolidayTab>("holidays");
  const [dateInput, setDateInput] = useState<string | null>(null);
  const [cnInput, setCnInput] = useState("");
  const [enInput, setEnInput] = useState("");

  const mergedHolidays = useMemo<MergedHolidayRow[]>(() => {
    const byDate = new Map<string, MergedHolidayRow>();
    for (const h of STATUTORY_HOLIDAYS_2027) {
      byDate.set(h.date, {
        date: h.date,
        weekday: h.weekday,
        cn: h.cn,
        en: h.en,
        custom: false,
      });
    }
    for (const h of customHolidays) {
      if (!isValidYmd(h.date)) continue;
      byDate.set(h.date, {
        date: h.date,
        weekday: formatWeekdayCn(h.date),
        cn: h.cn,
        en: h.en,
        custom: true,
      });
    }
    return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  }, [customHolidays]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit || pending) return;
    const date = dateInput?.trim() ?? "";
    const cnName = cnInput.trim();
    const enName = enInput.trim();
    if (!isValidYmd(date)) {
      toast.error("请选择有效的假期日期");
      return;
    }
    if (!cnName || !enName) return;

    const ok = await onAddHoliday({ date, cn: cnName, en: enName });
    if (ok) {
      setCnInput("");
      setEnInput("");
      setActiveTab("holidays");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="border-b border-border px-5 py-3.5 pr-11">
          <DialogTitle className="text-base font-semibold">
            2027 年法定节假日与调休配置
          </DialogTitle>
          <DialogDescription className="text-xs">
            预置 {STATUTORY_HOLIDAYS_2027.length} 天法定放假与{" "}
            {ADJUSTED_WORKDAYS_2027.length}{" "}
            天调休上班（调休仅供排期参考，不标为 Holiday）
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-2.5">
          <div
            role="tablist"
            aria-label="节假日分类"
            className="inline-flex rounded-md border border-border bg-muted p-0.5 text-xs"
          >
            <Button
              type="button"
              role="tab"
              size="xs"
              variant={activeTab === "holidays" ? "default" : "ghost"}
              aria-selected={activeTab === "holidays"}
              onClick={() => setActiveTab("holidays")}
              className={cn(
                "h-6 rounded px-3 text-xs",
                activeTab !== "holidays" && "text-muted-foreground",
              )}
            >
              法定放假 ({mergedHolidays.length})
            </Button>
            <Button
              type="button"
              role="tab"
              size="xs"
              variant={activeTab === "workdays" ? "default" : "ghost"}
              aria-selected={activeTab === "workdays"}
              onClick={() => setActiveTab("workdays")}
              className={cn(
                "h-6 rounded px-3 text-xs",
                activeTab !== "workdays" && "text-muted-foreground",
              )}
            >
              调休上班 ({ADJUSTED_WORKDAYS_2027.length})
            </Button>
          </div>
          <span className="text-xs text-muted-foreground">
            命中放假日在 Day 格内换行无括号高亮显示
          </span>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-3">
          {activeTab === "holidays" ? (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">放假日期</th>
                  <th className="py-2 pr-3 font-medium">星期</th>
                  <th className="py-2 pr-3 font-medium">节假日</th>
                  <th className="py-2 pr-3 font-medium">
                    英文标记（日历换行展示）
                  </th>
                  <th className="py-2 text-right font-medium">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {mergedHolidays.map((holiday) => (
                  <tr key={holiday.date}>
                    <td className="py-1.5 pr-3 font-mono tabular-nums">
                      {holiday.date}
                    </td>
                    <td className="py-1.5 pr-3 text-muted-foreground">
                      {holiday.weekday}
                    </td>
                    <td className="py-1.5 pr-3">{holiday.cn}</td>
                    <td className="py-1.5 pr-3 font-medium text-amber-700 dark:text-warning">
                      {holiday.en}
                    </td>
                    <td className="py-1.5 text-right">
                      {holiday.custom ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          disabled={!canEdit || pending}
                          onClick={() => void onRemoveHoliday(holiday.date)}
                          className="h-6 px-1.5 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                        >
                          移除
                        </Button>
                      ) : (
                        <span className="text-muted-foreground">预置</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-2 pr-3 font-medium">调休上班日期</th>
                  <th className="py-2 pr-3 font-medium">星期</th>
                  <th className="py-2 font-medium">对应节假日</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {ADJUSTED_WORKDAYS_2027.map((workday) => (
                  <tr key={workday.date}>
                    <td className="py-2 pr-3 font-mono tabular-nums">
                      {workday.date}
                    </td>
                    <td className="py-2 pr-3 text-muted-foreground">
                      {workday.weekday}
                    </td>
                    <td className="py-2">{workday.cn}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <form
          onSubmit={(event) => void handleSubmit(event)}
          className="flex flex-wrap items-end gap-2 border-t border-border bg-muted/40 px-5 py-3"
        >
          <div className="space-y-1">
            <label
              htmlFor="sd-new-holiday-date"
              className="block text-xs text-muted-foreground"
            >
              追加假期日期
            </label>
            <TimelineDatePicker
              id="sd-new-holiday-date"
              ariaLabel="追加假期日期"
              value={dateInput}
              defaultMonthYmd="2027-01-01"
              placeholder="选择日期"
              disabled={!canEdit || pending}
              clearable
              align="start"
              onChange={setDateInput}
              className="w-36 bg-surface-2"
            />
          </div>
          <div className="min-w-[110px] flex-1 space-y-1">
            <label
              htmlFor="sd-new-holiday-cn"
              className="block text-xs text-muted-foreground"
            >
              中文名称
            </label>
            <Input
              id="sd-new-holiday-cn"
              type="text"
              required
              maxLength={20}
              disabled={!canEdit || pending}
              placeholder="如：公司年会假"
              value={cnInput}
              onChange={(event) => setCnInput(event.target.value)}
              className="h-8 rounded-md bg-surface-2 text-xs md:text-xs"
            />
          </div>
          <div className="min-w-[140px] flex-1 space-y-1">
            <label
              htmlFor="sd-new-holiday-en"
              className="block text-xs text-muted-foreground"
            >
              英文标记（日历显示）
            </label>
            <Input
              id="sd-new-holiday-en"
              type="text"
              required
              maxLength={36}
              disabled={!canEdit || pending}
              placeholder="如：Company Holiday"
              value={enInput}
              onChange={(event) => setEnInput(event.target.value)}
              className="h-8 rounded-md bg-surface-2 text-xs md:text-xs"
            />
          </div>
          <Button
            type="submit"
            size="sm"
            disabled={!canEdit || pending}
            className="h-8 rounded-md px-3.5 text-xs"
          >
            追加假期
          </Button>
          {!canEdit ? (
            <p className="w-full text-[11px] text-muted-foreground">
              只读模式下不可修改节假日配置。
            </p>
          ) : null}
        </form>
      </DialogContent>
    </Dialog>
  );
}
