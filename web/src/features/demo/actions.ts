"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import {
  DEMO_ACCOUNTS,
  DEMO_ROLE_COOKIE,
  isDemoMode,
  parseDemoRole,
  safeDemoLandingPath,
  type DemoRoleKey,
} from "./demo-config";

export type SwitchDemoRoleResult =
  | {
      ok: true;
      role: DemoRoleKey;
      label: string;
      userName: string;
      redirectTo: string | null;
    }
  | { ok: false; message: string };

export type ResetDemoDataResult = { ok: true } | { ok: false; message: string };

const RESET_COOLDOWN_MS = 10_000;
let lastResetCompletedAt = 0;
let resetInFlight: Promise<void> | null = null;

const DEMO_REVALIDATE_PATHS = [
  "/projects",
  "/todos",
  "/team-projects",
  "/completed",
  "/templates",
  "/team",
  "/tools/bookmarks",
  "/reports",
] as const;

export async function switchDemoRoleAction(
  roleKey: DemoRoleKey,
  currentPath?: string,
): Promise<SwitchDemoRoleResult> {
  if (!isDemoMode()) {
    return { ok: false, message: "当前未开启演示模式" };
  }

  const nextKey = parseDemoRole(roleKey);
  const account = DEMO_ACCOUNTS[nextKey];
  const cookieStore = await cookies();
  cookieStore.set(DEMO_ROLE_COOKIE, nextKey, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });

  return {
    ok: true,
    role: nextKey,
    label: account.label,
    userName: account.name,
    redirectTo: safeDemoLandingPath(nextKey, currentPath),
  };
}

export async function resetDemoDataAction(): Promise<ResetDemoDataResult> {
  if (!isDemoMode()) {
    return { ok: false, message: "当前未开启演示模式" };
  }

  if (resetInFlight) {
    try {
      await resetInFlight;
      return { ok: true };
    } catch {
      return { ok: false, message: "重置演示数据失败，请稍后重试" };
    }
  }

  if (Date.now() - lastResetCompletedAt < RESET_COOLDOWN_MS) {
    return { ok: false, message: "操作过于频繁，请 10 秒后再试" };
  }

  const runReset = async () => {
    const { db } = await import("@/lib/db");
    const { resetDemoDatabase } = await import("../../../prisma/demo-seed-data");
    await resetDemoDatabase(db);
    lastResetCompletedAt = Date.now();
  };

  resetInFlight = runReset();
  try {
    await resetInFlight;
  } catch {
    return { ok: false, message: "重置演示数据失败，请稍后重试" };
  } finally {
    resetInFlight = null;
  }

  for (const path of DEMO_REVALIDATE_PATHS) {
    try {
      revalidatePath(path);
    } catch {
      // Ignore outside Next request context.
    }
  }

  return { ok: true };
}
