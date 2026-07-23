"use client";

import { useState, useTransition } from "react";
import { LogOut } from "lucide-react";
import type { Role } from "@/generated/prisma/enums";
import { signOutAction } from "@/features/auth/actions/sign-out";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const roleLabels: Record<Role, string> = {
  MEMBER: "SD 成员",
  SUPERVISOR: "SD 主管",
  ADMIN: "系统管理员",
};

export function UserMenu({
  name,
  role,
}: {
  name?: string | null;
  role: Role;
}) {
  const displayName = name ?? "当前用户";
  const initial = name?.slice(0, 1) ?? "我";
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSignOut() {
    startTransition(async () => {
      await signOutAction();
    });
  }

  return (
    <div className="ml-auto">
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="账户菜单"
            aria-expanded={open}
            className="grid size-7 place-items-center rounded-full bg-brand-muted text-[11px] font-bold text-brand outline-none ring-offset-2 transition-colors hover:bg-brand hover:text-brand-fg focus-visible:ring-2 focus-visible:ring-brand"
          >
            {initial}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          portalled={false}
          align="end"
          sideOffset={0}
          className="w-52 pt-2"
        >
          <DropdownMenuLabel className="flex flex-col gap-0.5">
            <span className="text-sm font-medium text-slate-900">
              {displayName}
            </span>
            <span className="text-xs font-normal text-slate-500">
              {roleLabels[role]}
            </span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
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
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
