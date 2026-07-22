import { redirect } from "next/navigation";
import {
  isAuthenticationError,
  requireUser,
} from "@/lib/authorization";

export default async function Home() {
  try {
    await requireUser();
  } catch (error) {
    if (isAuthenticationError(error)) redirect("/login");
    throw error;
  }
  redirect("/projects");
}
