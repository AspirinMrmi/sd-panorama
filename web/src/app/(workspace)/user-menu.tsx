"use client";

import { useState, useTransition } from "react";
import { LogOut, UserRoundPen } from "lucide-react";
import type { Role } from "@/generated/prisma/enums";
import { signOutAction } from "@/features/auth/actions/sign-out";
import { AvatarPickerDialog } from "@/features/avatar/components/avatar-picker-dialog";
import { UserAvatar } from "@/features/avatar/components/user-avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const roleLabels: Record<Role, string> = {
  MEMBER: "SD 成员",
  SUPERVISOR: "SD 主管",
  ADMIN: "系统管理员",
};

export function UserMenu({
  name,
  avatar = null,
  role,
  collapsed = false,
  demoMode = false,
}: {
  name?: string | null;
  avatar?: string | null;
  role: Role;
  collapsed?: boolean;
  demoMode?: boolean;
}) {
  const displayName = name ?? "当前用户";
  const [open, setOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [localAvatar, setLocalAvatar] = useState<{
    propAvatar: string | null;
    value: string | null;
  }>({ propAvatar: avatar, value: avatar });
  const [isPending, startTransition] = useTransition();

  const currentAvatar =
    localAvatar.propAvatar === avatar ? localAvatar.value : avatar;

  function handleSignOut() {
    startTransition(async () => {
      await signOutAction();
    });
  }

  return (
    <div className={cn("shrink-0 border-t border-border", collapsed ? "p-2" : "p-3")}>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="账户菜单"
            aria-expanded={open}
            title={collapsed ? displayName : undefined}
            className={
              collapsed
                ? "mx-auto flex size-9 items-center justify-center rounded-md outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-brand"
                : "flex w-full items-center gap-2 rounded-md px-2 py-2 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-brand"
            }
          >
            <UserAvatar name={displayName} avatar={currentAvatar} size="sm" />
            {!collapsed ? (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-foreground">
                  {displayName}
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {roleLabels[role]}
                </span>
              </span>
            ) : null}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          portalled={false}
          align="start"
          side="top"
          sideOffset={4}
          className="w-52"
        >
          <DropdownMenuLabel className="flex flex-col gap-0.5">
            <span className="text-sm font-medium text-foreground">
              {displayName}
            </span>
            <span className="text-xs font-normal text-muted-foreground">
              {roleLabels[role]}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              setOpen(false);
              setPickerOpen(true);
            }}
          >
            <UserRoundPen />
            更换头像
          </DropdownMenuItem>
          {demoMode ? (
            <DropdownMenuItem disabled>
              演示模式免登录 · 顶部可切换视角
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              variant="destructive"
              disabled={isPending}
              onSelect={(event) => {
                event.preventDefault();
                handleSignOut();
              }}
            >
              <LogOut />
              {isPending ? "正在退出…" : "退出登录"}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <AvatarPickerDialog
        key={`${displayName}-${currentAvatar ?? "default"}`}
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        userName={displayName}
        currentAvatar={currentAvatar}
        onUpdated={(nextAvatar) =>
          setLocalAvatar({ propAvatar: avatar, value: nextAvatar })
        }
      />
    </div>
  );
}
