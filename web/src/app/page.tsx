import { redirect } from "next/navigation";
import { requireUser } from "@/lib/authorization";

export default async function Home() {
  const actor = await requireUser().catch(() => null);
  redirect(actor ? "/projects" : "/login");
}
