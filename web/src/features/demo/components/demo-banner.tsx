"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { resetDemoDataAction, switchDemoRoleAction } from "../actions";
import type { DemoRoleKey } from "../demo-config";

const ROLE_OPTIONS: Array<{ key: DemoRoleKey; label: string }> = [
  { key: "supervisor", label: "SD 主管" },
  { key: "member", label: "SD 成员" },
  { key: "admin", label: "管理员" },
];

export function DemoBanner({
  currentRole,
}: {
  currentRole: DemoRoleKey;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [isSwitching, startTransition] = useTransition();
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const busy = isSwitching || resetting;

  function handleRoleSwitch(nextRole: DemoRoleKey) {
    if (busy || nextRole === currentRole) return;
    startTransition(async () => {
      try {
        const result = await switchDemoRoleAction(nextRole, pathname);
        if (!result.ok) {
          toast.error(result.message);
          return;
        }
        toast.success(`已切换为「${result.label} · ${result.userName}」视角`);
        if (result.redirectTo) {
          router.push(result.redirectTo);
        }
        router.refresh();
      } catch {
        toast.error("切换角色失败，请重试");
      }
    });
  }

  async function handleConfirmReset() {
    if (busy) return;
    setResetting(true);
    try {
      const result = await resetDemoDataAction();
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setResetOpen(false);
      toast.success("演示数据已恢复为初始状态");
      router.refresh();
    } catch {
      toast.error("重置演示数据失败，请重试");
    } finally {
      setResetting(false);
    }
  }

  return (
    <div
      data-testid="demo-banner"
      className="flex h-10 shrink-0 items-center gap-3 border-b border-brand/20 bg-brand-muted/70 px-4 text-xs"
    >
      <span className="inline-flex shrink-0 items-center rounded-full bg-brand px-2 py-0.5 text-[11px] font-semibold text-brand-fg">
        免注册演示版
      </span>
      <span className="truncate text-muted-foreground">
        可自由体验编辑 · 数据每 2 小时自动重置
      </span>

      <div className="ml-auto flex shrink-0 items-center gap-2">
        <div
          role="group"
          aria-label="切换演示视角"
          className="inline-flex rounded border border-border bg-muted p-0.5"
        >
          {ROLE_OPTIONS.map((option) => {
            const active = currentRole === option.key;
            return (
              <button
                key={option.key}
                type="button"
                aria-pressed={active}
                disabled={busy}
                onClick={() => handleRoleSwitch(option.key)}
                className={cn(
                  "rounded px-2.5 py-0.5 text-xs transition-colors disabled:opacity-60",
                  active
                    ? "bg-surface-2 font-medium text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <AlertDialog open={resetOpen} onOpenChange={setResetOpen}>
          <AlertDialogTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={busy}
              className="h-7 rounded-md bg-surface-2 px-2 text-xs"
            >
              <RotateCcw className="size-3" aria-hidden="true" />
              恢复初始数据
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent className="rounded-lg">
            <AlertDialogHeader>
              <AlertDialogTitle>恢复初始演示数据？</AlertDialogTitle>
              <AlertDialogDescription>
                这会清空当前所有体验修改，将项目、排期、待办与模板还原为初始演示数据，且对所有当前体验访客生效。
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={resetting}>取消</AlertDialogCancel>
              <AlertDialogAction
                disabled={resetting}
                onClick={(event) => {
                  event.preventDefault();
                  void handleConfirmReset();
                }}
              >
                {resetting ? "正在恢复…" : "确认恢复"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
