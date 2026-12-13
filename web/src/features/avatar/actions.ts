"use server";

import { revalidatePath } from "next/cache";
import { isAuthenticationError, requireUser } from "@/lib/authorization";
import { isValidAvatarId } from "./avatar-catalog";

export type UpdateAvatarResult =
  | { ok: true; avatar: string | null }
  | {
      ok: false;
      code: "UNAUTHENTICATED" | "INVALID_AVATAR" | "SAVE_FAILED";
      message: string;
    };

export async function updateAvatarAction(
  avatar: string | null,
): Promise<UpdateAvatarResult> {
  if (avatar !== null && !isValidAvatarId(avatar)) {
    return {
      ok: false,
      code: "INVALID_AVATAR",
      message: "请选择预设头像",
    };
  }

  let actor: Awaited<ReturnType<typeof requireUser>>;
  try {
    actor = await requireUser();
  } catch (error) {
    if (isAuthenticationError(error)) {
      return {
        ok: false,
        code: "UNAUTHENTICATED",
        message: "登录状态已失效，请重新登录",
      };
    }
    return { ok: false, code: "SAVE_FAILED", message: "保存头像失败，请重试" };
  }

  try {
    const { db } = await import("@/lib/db");
    await db.user.update({
      where: { id: actor.id },
      data: { avatar },
    });
    revalidatePath("/", "layout");
    return { ok: true, avatar };
  } catch {
    return { ok: false, code: "SAVE_FAILED", message: "保存头像失败，请重试" };
  }
}
