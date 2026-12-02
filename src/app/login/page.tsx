import { redirect } from "next/navigation";
import { getUser } from "@/lib/server/auth";
import { AuthForm } from "./auth-form";

export default async function LoginPage() {
  if (await getUser()) redirect("/projects");
  return <AuthForm />;
}
