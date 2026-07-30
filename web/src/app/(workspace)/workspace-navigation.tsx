"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export type WorkspaceNavigationItem = {
  label: string;
  href: string;
};

export function WorkspaceNavigation({
  items,
  groupLabel,
  grow = false,
}: {
  items: WorkspaceNavigationItem[];
  groupLabel?: string;
  grow?: boolean;
}) {
  const pathname = usePathname();

  return (
    <nav
      className={cn(
        "flex flex-col gap-1 px-3 py-3",
        grow ? "min-h-0 flex-1" : "shrink-0",
      )}
      aria-label={groupLabel ?? "工作台主导航"}
    >
      {groupLabel ? (
        <p className="px-3 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground">
          {groupLabel}
        </p>
      ) : null}
      {items.map((item) => {
        const active =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={
              active
                ? "flex items-center rounded-md bg-brand-muted px-3 py-2 text-[13px] font-semibold text-brand"
                : "flex items-center rounded-md px-3 py-2 text-[13px] text-muted-foreground hover:bg-muted hover:text-foreground"
            }
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
