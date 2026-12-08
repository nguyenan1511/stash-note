import type { Metadata } from "next";
import { Download } from "@/components/download";

export const metadata: Metadata = {
  title: "Download the desktop app",
  description: "Stash for macOS and Windows: your notes, commands and passwords in their own window, with ⌥⌘K from any app. Free.",
  alternates: { canonical: "/download", languages: { en: "/download", vi: "/vi/download" } },
};

export default function DownloadPage() {
  return <Download lang="en" />;
}
