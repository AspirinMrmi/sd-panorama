import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { Role } from "@/generated/prisma/enums";
import {
  loginPath,
  safeCallbackUrl,
  WORKSPACE_CALLBACK_HEADER,
} from "@/features/auth/callback-url";
import {
  isAuthenticationError,
  requireUser,
} from "@/lib/authorization";
import { WorkspaceNavigation } from "./workspace-navigation";
import { UserMenu } from "./user-menu";

type NavigationItem = {
  label: string;
  href: string;
  roles?: Role[];
};

const workspaceNav: NavigationItem[] = [
  { label: "我的项目", href: "/projects" },
  { label: "团队项目", href: "/team-projects", roles: ["SUPERVISOR"] },
  { label: "团队周报", href: "/reports", roles: ["SUPERVISOR"] },
  { label: "已完成项目", href: "/completed" },
  { label: "节点模板", href: "/templates" },
  { label: "团队管理", href: "/team", roles: ["ADMIN", "SUPERVISOR"] },
];

const toolNav: NavigationItem[] = [
  { label: "常用网站", href: "/tools/bookmarks" },
];

export default async function WorkspaceLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  let actor: Awaited<ReturnType<typeof requireUser>>;
  try {
    actor = await requireUser();
  } catch (error) {
    if (isAuthenticationError(error)) {
      const callbackUrl = safeCallbackUrl(
        (await headers()).get(WORKSPACE_CALLBACK_HEADER),
      );
      redirect(loginPath(callbackUrl));
    }
    throw error;
  }

  const visibleWorkspaceNav = workspaceNav.filter(
    (item) => !item.roles || item.roles.includes(actor.role),
  );
  const visibleToolNav = toolNav.filter(
    (item) => !item.roles || item.roles.includes(actor.role),
  );

  return (
    <div className="flex min-h-screen min-w-[1180px] bg-slate-100 text-slate-900">
      <aside className="flex w-60 shrink-0 flex-col border-r border-slate-200 bg-white">
        <div className="flex h-13 shrink-0 items-center gap-2 border-b border-slate-200 px-5">
          <Link href="/projects" className="flex items-center gap-2">
            <img
              src="https://cdn.biocytogen.com/web/frontend/Public/Images/25logo-cn.png"
              alt="百奥赛图"
              className="h-7 w-auto"
            />
            <span className="text-sm font-bold text-brand">SD 项目工作台</span>
          </Link>
        </div>
        <WorkspaceNavigation
          items={visibleWorkspaceNav}
          groupLabel="工作台"
          grow
        />
        <div className="mx-3 border-t border-slate-100" />
        <WorkspaceNavigation
          items={visibleToolNav}
          groupLabel="工具箱"
        />
        <UserMenu name={actor.name} role={actor.role} />
      </aside>
      <main className="min-h-0 min-w-0 flex-1">{children}</main>
    </div>
  );
}
