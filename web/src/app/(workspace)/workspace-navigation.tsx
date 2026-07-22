"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type WorkspaceNavigationItem = {
  label: string;
  href: string;
};

export function WorkspaceNavigation({
  items,
}: {
  items: WorkspaceNavigationItem[];
}) {
  const pathname = usePathname();

  return (
    <nav className="ml-10 flex h-full items-center gap-7" aria-label="工作台主导航">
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
                ? "flex h-full items-center border-b-2 border-blue-600 text-[13px] font-semibold text-blue-700"
                : "flex h-full items-center border-b-2 border-transparent text-[13px] text-slate-500 hover:text-slate-800"
            }
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
