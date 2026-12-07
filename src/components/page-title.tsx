"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import useSWR from "swr";
import type { Project } from "@/lib/api";
import { SITE_NAME } from "@/lib/site";

// The tab title follows the page: "Lumen CRM · Stash", "Password vault · Stash"… Project names are end-to-end
// encrypted, so they can only be set here in the browser, once decrypted — never in the server-rendered <head>.
const PAGES: Record<string, string> = {
  "/projects": "All projects",
  "/vault": "Password vault",
  "/tasks": "Tasks",
  "/watch": "Watch later",
  "/commands": "Commands",
  "/settings": "Settings",
  "/shared": "Shared with me",
};

export function usePageTitle() {
  const pathname = usePathname();
  const projectId = /^\/projects\/([^/]+)/.exec(pathname)?.[1];
  const { data: projects } = useSWR<Project[]>(projectId ? "/api/projects" : null);
  const page = projectId
    ? projects?.find((p) => p.id === projectId)?.name
    : pathname.startsWith("/shared/tasks/")
      ? "Shared tasks"
      : PAGES[pathname];
  const title = page ? `${page} · ${SITE_NAME}` : SITE_NAME;

  useEffect(() => {
    document.title = title;
    // Next re-applies the layout's <title> on some navigations; put ours back if that happens.
    const mo = new MutationObserver(() => {
      if (document.title !== title) document.title = title;
    });
    mo.observe(document.head, { childList: true, characterData: true, subtree: true });
    return () => mo.disconnect();
  }, [title]);
}
