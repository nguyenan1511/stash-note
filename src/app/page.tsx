import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/server/auth";
import { Landing } from "@/components/landing";

export const metadata: Metadata = {
  alternates: { canonical: "/", languages: { en: "/", vi: "/vi", "x-default": "/" } },
};

export default async function Home() {
  if (await getUser()) redirect("/projects");
  return <Landing lang="en" />;
}
