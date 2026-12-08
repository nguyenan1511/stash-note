import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/server/auth";
import { isDesktopApp } from "@/lib/server/desktop";
import { Landing } from "@/components/landing";

export const metadata: Metadata = {
  alternates: { canonical: "/", languages: { en: "/", vi: "/vi", "x-default": "/" } },
};

export default async function Home() {
  if (await getUser()) redirect("/projects");
  if (await isDesktopApp()) redirect("/login"); // the desktop app has no landing page
  return <Landing lang="en" />;
}
