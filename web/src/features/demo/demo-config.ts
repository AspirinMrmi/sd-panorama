export const DEMO_ROLE_COOKIE = "sd-panorama-demo-role";

export type DemoRoleKey = "supervisor" | "member" | "admin";

export const DEFAULT_DEMO_ROLE: DemoRoleKey = "supervisor";

export const DEMO_ACCOUNTS: Record<
  DemoRoleKey,
  {
    role: "SUPERVISOR" | "MEMBER" | "ADMIN";
    id: string;
    login: string;
    name: string;
    label: string;
    defaultPath: string;
  }
> = {
  supervisor: {
    role: "SUPERVISOR",
    id: "demo-supervisor-1",
    login: "demo-supervisor",
    name: "林悦",
    label: "SD 主管",
    defaultPath: "/projects",
  },
  member: {
    role: "MEMBER",
    id: "demo-member-1",
    login: "demo-member",
    name: "陈序",
    label: "SD 成员",
    defaultPath: "/projects",
  },
  admin: {
    role: "ADMIN",
    id: "demo-admin-1",
    login: "demo-admin",
    name: "周明",
    label: "系统管理员",
    defaultPath: "/team",
  },
};

export const PROTECTED_DEMO_USER_IDS = new Set([
  "demo-admin-1",
  "demo-supervisor-1",
  "demo-supervisor-2",
  "demo-member-1",
  "demo-member-2",
  "demo-member-3",
]);

export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === "true";
}

export function parseDemoRole(raw: string | null | undefined): DemoRoleKey {
  if (raw === "supervisor" || raw === "member" || raw === "admin") {
    return raw;
  }
  return DEFAULT_DEMO_ROLE;
}

export function demoRoleKeyFromRole(
  role: "MEMBER" | "SUPERVISOR" | "ADMIN",
): DemoRoleKey {
  if (role === "MEMBER") return "member";
  if (role === "ADMIN") return "admin";
  return "supervisor";
}

/**
 * Determine whether switching to `nextRole` requires redirecting away from `currentPath`.
 * Returns `null` when the visitor can stay on the same route and simply refresh.
 */
export function safeDemoLandingPath(
  nextRole: DemoRoleKey,
  currentPath?: string | null,
): string | null {
  if (!currentPath) return null;

  if (currentPath.startsWith("/projects/")) {
    return DEMO_ACCOUNTS[nextRole].defaultPath;
  }

  if (
    nextRole === "member" &&
    (currentPath.startsWith("/team-projects") ||
      currentPath.startsWith("/reports") ||
      currentPath.startsWith("/team"))
  ) {
    return "/projects";
  }

  if (
    nextRole === "admin" &&
    (currentPath.startsWith("/team-projects") ||
      currentPath.startsWith("/reports"))
  ) {
    return "/team";
  }

  return null;
}
