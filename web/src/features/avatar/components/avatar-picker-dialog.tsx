"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, LoaderCircle, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import {
  isUnauthenticatedActionResult,
  redirectToLogin,
} from "@/features/auth/client/redirect-to-login";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { updateAvatarAction, type UpdateAvatarResult } from "../actions";
import {
  FEMALE_AVATARS,
  MALE_AVATARS,
  type AvatarGender,
} from "../avatar-catalog";
import { UserAvatar } from "./user-avatar";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userName: string;
  currentAvatar: string | null;
  onUpdated?: (avatar: string | null) => void;
  onSave?: (avatar: string | null) => Promise<UpdateAvatarResult>;
};

export function AvatarPickerDialog({
  open,
  onOpenChange,
  userName,
  currentAvatar,
  onUpdated,
  onSave = updateAvatarAction,
}: Props) {
  const router = useRouter();
  const [gender, setGender] = useState<AvatarGender>(
    currentAvatar?.startsWith("female-") ? "female" : "male",
  );
  const [selected, setSelected] = useState<string | null>(currentAvatar);
  const [pending, startTransition] = useTransition();

  const items = gender === "male" ? MALE_AVATARS : FEMALE_AVATARS;

  function handleOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      setSelected(currentAvatar);
      setGender(currentAvatar?.startsWith("female-") ? "female" : "male");
    }
    onOpenChange(nextOpen);
  }

  function handleSave() {
    startTransition(async () => {
      try {
        const result = await onSave(selected);
        if (!result.ok) {
          if (isUnauthenticatedActionResult(result)) {
            redirectToLogin();
            return;
          }
          toast.error(result.message);
          return;
        }
        onUpdated?.(result.avatar);
        toast.success("头像已更新");
        onOpenChange(false);
        router.refresh();
      } catch {
        toast.error("保存头像失败，请重试");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>更换头像</DialogTitle>
          <DialogDescription>
            选择一款迪士尼风格角色头像（男生 12 款 / 女生 12 款）
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface-1 px-3.5 py-2.5">
            <div className="flex items-center gap-3">
              <UserAvatar name={userName} avatar={selected} size="lg" />
              <div>
                <p className="text-sm font-medium text-foreground">{userName}</p>
                <p className="text-xs text-muted-foreground">
                  {selected ? "当前预览选中头像" : "当前使用默认文字头像"}
                </p>
              </div>
            </div>
            {selected ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={() => setSelected(null)}
                className="h-8 text-xs text-muted-foreground hover:text-foreground"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                恢复默认
              </Button>
            ) : null}
          </div>

          <div
            role="tablist"
            aria-label="头像分类"
            className="inline-flex rounded-md border border-border bg-muted p-0.5"
          >
            {(
              [
                { value: "male", label: `男生 (${MALE_AVATARS.length})` },
                { value: "female", label: `女生 (${FEMALE_AVATARS.length})` },
              ] as const
            ).map((tab) => {
              const active = gender === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setGender(tab.value)}
                  className={cn(
                    "rounded px-3 py-1 text-xs transition-colors",
                    active
                      ? "bg-surface-2 font-medium text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-4 gap-3 sm:grid-cols-6">
            {items.map((item) => {
              const isSelected = selected === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={pending}
                  aria-label={`选择头像：${item.label}`}
                  aria-pressed={isSelected}
                  title={item.label}
                  onClick={() => setSelected(item.id)}
                  className={cn(
                    "group relative flex flex-col items-center gap-1 rounded-lg p-1.5 outline-none transition-all focus-visible:ring-2 focus-visible:ring-brand",
                    isSelected
                      ? "bg-brand-muted ring-2 ring-brand"
                      : "hover:bg-muted/70",
                  )}
                >
                  <span className="relative block size-14 overflow-hidden rounded-full border border-border/60 bg-surface-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.src}
                      alt={item.label}
                      className="size-full object-cover transition-transform duration-150 group-hover:scale-105"
                    />
                  </span>
                  {isSelected ? (
                    <span className="absolute right-1 top-1 grid size-4 place-items-center rounded-full bg-brand text-brand-fg shadow-xs">
                      <Check className="size-2.5" aria-hidden="true" />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={pending}>
              取消
            </Button>
          </DialogClose>
          <Button
            type="button"
            disabled={pending || selected === currentAvatar}
            onClick={handleSave}
          >
            {pending ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : null}
            保存头像
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
