"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import type { Role } from "@/generated/prisma/enums";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { UserMenu } from "./user-menu";
import {
  WorkspaceNavigation,
  type WorkspaceNavigationItem,
} from "./workspace-navigation";

const SIDEBAR_COLLAPSED_STORAGE_KEY =
  "sd-panorama.workspace.sidebar-collapsed";
let memoryFallback = false;
const listeners = new Set<() => void>();

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === "1";
  } catch {
    return memoryFallback;
  }
}

function getServerCollapsedSnapshot(): boolean {
  return false;
}

function writeCollapsed(next: boolean): void {
  memoryFallback = next;
  try {
    window.localStorage.setItem(
      SIDEBAR_COLLAPSED_STORAGE_KEY,
      next ? "1" : "0",
    );
  } catch {
    // Retain in-memory preference when browser storage is restricted.
  }
  for (const listener of listeners) {
    listener();
  }
}

function subscribeCollapsed(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === SIDEBAR_COLLAPSED_STORAGE_KEY) {
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function WorkspaceSidebar({
  workspaceItems,
  toolItems,
  userName,
  userAvatar,
  userRole,
  demoMode = false,
}: {
  workspaceItems: WorkspaceNavigationItem[];
  toolItems: WorkspaceNavigationItem[];
  userName?: string | null;
  userAvatar?: string | null;
  userRole: Role;
  demoMode?: boolean;
}) {
  const collapsed = useSyncExternalStore(
    subscribeCollapsed,
    readCollapsed,
    getServerCollapsedSnapshot,
  );

  return (
    <aside
      data-testid="workspace-sidebar"
      data-collapsed={collapsed ? "true" : "false"}
      className={cn(
        "flex h-full shrink-0 flex-col border-r border-border bg-surface-2 transition-[width] duration-200 ease-out",
        collapsed ? "w-16" : "w-60",
      )}
    >
      <div
        className={cn(
          "flex h-14 shrink-0 items-center border-b border-border bg-surface-2",
          collapsed ? "justify-center px-2" : "gap-2 px-4",
        )}
      >
        {collapsed ? (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="展开侧边栏"
            aria-expanded={false}
            title="展开侧边栏"
            onClick={() => writeCollapsed(false)}
            className="size-8 text-muted-foreground hover:text-foreground"
          >
            <PanelLeftOpen className="size-4" aria-hidden="true" />
          </Button>
        ) : (
          <>
            <Link href="/projects" aria-label="SD 项目工作台">
              <img
                src="https://cdn.biocytogen.com/web/frontend/Public/Images/25logo-cn.png"
                alt="百奥赛图"
                className="h-9 w-auto"
              />
            </Link>
            <div className="ml-auto flex items-center gap-0.5">
              <ThemeToggle />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="收起侧边栏"
                aria-expanded={true}
                title="收起侧边栏"
                onClick={() => writeCollapsed(true)}
                className="size-8 text-muted-foreground hover:text-foreground"
              >
                <PanelLeftClose className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </>
        )}
      </div>

      <WorkspaceNavigation
        items={workspaceItems}
        groupLabel="SD 项目工作台"
        grow
        collapsed={collapsed}
      />
      <div className="mx-3 border-t border-border" />
      <WorkspaceNavigation
        items={toolItems}
        groupLabel="工具箱"
        collapsed={collapsed}
      />
      {collapsed ? (
        <div className="flex justify-center pb-2">
          <ThemeToggle />
        </div>
      ) : null}
      <UserMenu
        name={userName}
        avatar={userAvatar}
        role={userRole}
        collapsed={collapsed}
        demoMode={demoMode}
      />
    </aside>
  );
}
