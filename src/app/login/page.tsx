import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/server/auth";
import { ThemeToggle } from "@/components/theme-toggle";
import { AuthForm } from "./auth-form";

export const metadata: Metadata = {
  title: "Sign in",
  alternates: { canonical: "/login" },
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  if (await getUser()) redirect("/projects");
  const { mode } = await searchParams;
  return (
    <>
      <ThemeToggle className="fixed right-[max(1rem,env(safe-area-inset-right))] top-[max(1rem,env(safe-area-inset-top))] z-10" />
      <AuthForm initialMode={mode === "register" ? "register" : "login"} />
    </>
  );
}
