import Link from "next/link";
import { redirect } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import { auth } from "@/auth";

type NavigationItem = {
  label: string;
  href: string;
  roles?: Role[];
};

const navigation: NavigationItem[] = [
  { label: "我的项目", href: "/projects" },
  { label: "团队项目", href: "/team-projects", roles: ["SUPERVISOR"] },
  { label: "已完成项目", href: "/completed-projects" },
  { label: "节点模板", href: "/templates" },
  { label: "团队管理", href: "/team", roles: ["ADMIN"] },
];

export default async function WorkspaceLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const visibleNavigation = navigation.filter(
    (item) => !item.roles || item.roles.includes(session.user.role),
  );

  return (
    <div className="flex min-h-screen min-w-[1180px] flex-col bg-slate-100 text-slate-900">
      <header className="flex h-13 shrink-0 items-center border-b border-slate-200 bg-white px-5">
        <Link href="/projects" className="text-sm font-bold text-blue-800">
          SD 项目工作台
        </Link>
        <nav className="ml-10 flex h-full items-center gap-7" aria-label="工作台主导航">
          {visibleNavigation.map((item) => {
            const active = item.href === "/projects";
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
        <div
          className="ml-auto grid size-7 place-items-center rounded-full bg-blue-50 text-[11px] font-bold text-blue-700"
          title={session.user.name ?? "当前用户"}
        >
          {session.user.name?.slice(0, 1) ?? "我"}
        </div>
      </header>
      <main className="min-h-0 flex-1">{children}</main>
    </div>
  );
}
