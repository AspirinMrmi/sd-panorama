"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bookmark,
  CheckCircle2,
  FolderKanban,
  Layers,
  ListTodo,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export type WorkspaceNavigationItem = {
  label: string;
  href: string;
};

const NAV_ICONS: Record<string, LucideIcon> = {
  "/projects": FolderKanban,
  "/todos": ListTodo,
  "/team-projects": Users,
  "/reports": BarChart3,
  "/completed": CheckCircle2,
  "/templates": Layers,
  "/team": UserCog,
  "/tools/bookmarks": Bookmark,
};

export function WorkspaceNavigation({
  items,
  groupLabel,
  grow = false,
  collapsed = false,
}: {
  items: WorkspaceNavigationItem[];
  groupLabel?: string;
  grow?: boolean;
  collapsed?: boolean;
}) {
  const pathname = usePathname();

  const nav = (
    <nav
      className={cn(
        "flex flex-col gap-1 py-3",
        collapsed ? "px-2" : "px-3",
        grow ? "min-h-0 flex-1 overflow-y-auto" : "shrink-0",
      )}
      aria-label={groupLabel ?? "工作台主导航"}
    >
      {!collapsed && groupLabel ? (
        <p className="px-3 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground">
          {groupLabel}
        </p>
      ) : null}
      {items.map((item) => {
        const active =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = NAV_ICONS[item.href] ?? FolderKanban;

        if (collapsed) {
          return (
            <Tooltip key={item.href}>
              <TooltipTrigger asChild>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={
                    active
                      ? "mx-auto flex size-9 items-center justify-center rounded-md bg-brand-muted text-brand"
                      : "mx-auto flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                  }
                >
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  <span className="sr-only">{item.label}</span>
                </Link>
              </TooltipTrigger>
              <TooltipContent side="right">{item.label}</TooltipContent>
            </Tooltip>
          );
        }

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={
              active
                ? "flex items-center gap-2.5 rounded-md bg-brand-muted px-3 py-2 text-[13px] font-semibold text-brand"
                : "flex items-center gap-2.5 rounded-md px-3 py-2 text-[13px] text-muted-foreground hover:bg-muted hover:text-foreground"
            }
          >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  if (collapsed) {
    return <TooltipProvider delayDuration={150}>{nav}</TooltipProvider>;
  }

  return nav;
}
