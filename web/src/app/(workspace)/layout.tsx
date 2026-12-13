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
import { DemoBanner } from "@/features/demo/components/demo-banner";
import { demoRoleKeyFromRole, isDemoMode } from "@/features/demo/demo-config";
import type { WorkspaceNavigationItem } from "./workspace-navigation";
import { WorkspaceSidebar } from "./workspace-sidebar";

type NavigationItem = WorkspaceNavigationItem & {
  roles?: Role[];
};

const workspaceNav: NavigationItem[] = [
  { label: "我的项目", href: "/projects" },
  { label: "待办清单", href: "/todos" },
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

  const visibleWorkspaceNav = workspaceNav
    .filter((item) => !item.roles || item.roles.includes(actor.role))
    .map(({ label, href }) => ({ label, href }));
  const visibleToolNav = toolNav
    .filter((item) => !item.roles || item.roles.includes(actor.role))
    .map(({ label, href }) => ({ label, href }));

  const demoMode = isDemoMode();

  if (demoMode) {
    return (
      <div className="flex h-screen min-w-[1180px] flex-col overflow-hidden bg-surface-1 text-foreground">
        <DemoBanner currentRole={demoRoleKeyFromRole(actor.role)} />
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <WorkspaceSidebar
            workspaceItems={visibleWorkspaceNav}
            toolItems={visibleToolNav}
            userName={actor.name}
            userAvatar={actor.avatar}
            userRole={actor.role}
            demoMode
          />
          <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">
            {children}
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen min-w-[1180px] overflow-hidden bg-surface-1 text-foreground">
      <WorkspaceSidebar
        workspaceItems={visibleWorkspaceNav}
        toolItems={visibleToolNav}
        userName={actor.name}
        userAvatar={actor.avatar}
        userRole={actor.role}
      />
      <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">{children}</main>
    </div>
  );
}
