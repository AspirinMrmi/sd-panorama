import { redirect } from "next/navigation";
import { isDemoMode } from "@/features/demo/demo-config";
import { requireUser } from "@/lib/authorization";

export default async function AuthLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  if (isDemoMode()) {
    try {
      await requireUser();
    } catch {
      return children;
    }
    redirect("/projects");
  }

  return children;
}
