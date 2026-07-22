"use server";

import { AuthError } from "next-auth";
import { signIn } from "@/auth";

export type SignInState = { error: string } | undefined;

export async function signInAction(
  _previousState: SignInState,
  formData: FormData,
): Promise<SignInState> {
  try {
    await signIn("credentials", {
      login: formData.get("login"),
      password: formData.get("password"),
      redirectTo: "/projects",
    });
  } catch (error) {
    if (error instanceof AuthError && error.type === "CredentialsSignin") {
      return { error: "账号或密码错误" };
    }

    throw error;
  }
}
