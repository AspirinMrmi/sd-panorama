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

type NavigationItem = {
  label: string;
  href: string;
  roles?: Role[];
};

const navigation: NavigationItem[] = [
  { label: "我的项目", href: "/projects" },
  { label: "团队项目", href: "/team-projects", roles: ["SUPERVISOR"] },
  { label: "已完成项目", href: "/completed" },
  { label: "节点模板", href: "/templates" },
  { label: "团队管理", href: "/team", roles: ["ADMIN"] },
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

  const visibleNavigation = navigation.filter(
    (item) => !item.roles || item.roles.includes(actor.role),
  );

  return (
    <div className="flex min-h-screen min-w-[1180px] flex-col bg-slate-100 text-slate-900">
      <header className="flex h-13 shrink-0 items-center border-b border-slate-200 bg-white px-5">
        <Link href="/projects" className="text-sm font-bold text-blue-800">
          SD 项目工作台
        </Link>
        <WorkspaceNavigation items={visibleNavigation} />
        <div
          className="ml-auto grid size-7 place-items-center rounded-full bg-blue-50 text-[11px] font-bold text-blue-700"
          title={actor.name ?? "当前用户"}
        >
          {actor.name?.slice(0, 1) ?? "我"}
        </div>
      </header>
      <main className="min-h-0 flex-1">{children}</main>
    </div>
  );
}
