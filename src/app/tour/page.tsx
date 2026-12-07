import type { Metadata } from "next";
import { Tour } from "@/components/tour";

export const metadata: Metadata = {
  title: "Screenshots — a look inside",
  description: "What Stash looks like inside: projects, ⌘K search, tasks, the password vault, shortcuts, commands and end-to-end encryption.",
  alternates: { canonical: "/tour", languages: { en: "/tour", vi: "/vi/tour" } },
};

export default function TourPage() {
  return <Tour lang="en" />;
}
