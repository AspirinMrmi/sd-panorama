"use client";

import { Suspense, useActionState } from "react";
import { LoaderCircle } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { signInAction } from "@/features/auth/actions/sign-in";
import { safeCallbackUrl } from "@/features/auth/callback-url";

function LoginForm() {
  const [state, formAction, pending] = useActionState(signInAction, undefined);
  const callbackUrl = safeCallbackUrl(useSearchParams().get("callbackUrl"));

  return (
    <form action={formAction} className="w-full max-w-sm space-y-6">
      <input type="hidden" name="callbackUrl" value={callbackUrl} />
      <h2 className="text-2xl font-semibold">登录</h2>

      <div className="space-y-2">
        <Label htmlFor="login">账号</Label>
        <Input
          id="login"
          name="login"
          autoComplete="username"
          autoFocus
          required
          className="h-10"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="password">密码</Label>
        <PasswordInput
          id="password"
          name="password"
          autoComplete="current-password"
          required
          className="h-10"
        />
      </div>

      {state?.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "登录中..." : "登录"}
      </Button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <main className="grid min-h-screen grid-cols-[minmax(0,1fr)_30rem] bg-background">
      <section className="relative flex flex-col justify-between overflow-hidden bg-zinc-950 p-12 text-zinc-50">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: "url('/login-bg.jpg')" }}
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-black/40"
          aria-hidden="true"
        />
        <div className="relative">
          <img
            src="https://cdn.biocytogen.com/web/frontend/Public/Images/25logo-cn.png"
            alt="百奥赛图"
            className="h-12 w-auto"
          />
        </div>
        <p className="relative text-sm text-zinc-400">© 2026 ❤ Made for Yana</p>
      </section>

      <section className="flex flex-col items-center justify-center border-l bg-surface-2 px-16">
        <div className="w-full max-w-sm">
          <h1 className="mb-8 text-center text-3xl font-semibold">SD 项目工作台</h1>
          <Suspense
            fallback={
              <div
                role="status"
                className="flex w-full items-center justify-center gap-2 text-sm text-zinc-500"
              >
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                正在准备登录
              </div>
            }
          >
            <LoginForm />
          </Suspense>
        </div>
      </section>
    </main>
  );
}
