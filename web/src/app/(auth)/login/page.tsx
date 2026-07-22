"use client";

import { useActionState } from "react";
import { PanelsTopLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signInAction } from "@/features/auth/actions/sign-in";

export default function LoginPage() {
  const [state, formAction, pending] = useActionState(signInAction, undefined);

  return (
    <main className="grid min-h-screen grid-cols-[minmax(0,1fr)_30rem] bg-background">
      <section className="flex flex-col justify-between bg-zinc-950 p-12 text-zinc-50">
        <div className="flex items-center gap-3 text-sm font-medium">
          <PanelsTopLeft className="size-5" aria-hidden="true" />
          百奥赛图
        </div>
        <h1 className="max-w-xl text-4xl font-semibold leading-tight">SD 项目工作台</h1>
      </section>

      <section className="flex items-center justify-center border-l bg-white px-16">
        <form action={formAction} className="w-full max-w-sm space-y-6">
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
            <Input
              id="password"
              name="password"
              type="password"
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
      </section>
    </main>
  );
}
