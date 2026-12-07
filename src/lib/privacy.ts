"use client";

import { useSyncExternalStore } from "react";

// Link previews (page title + icon for links, title + thumbnail for saved videos) need the server to fetch the link,
// so the server sees that address while it does. Off by default; each device decides (Settings → Privacy).
// YouTube thumbnails don't need this: the browser loads them straight from YouTube.

const KEY = "stash:link-previews";
const listeners = new Set<() => void>();

export function previewsOn() {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function setPreviews(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {}
  listeners.forEach((l) => l());
}

export function usePreviews() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      const onStorage = (e: StorageEvent) => e.key === KEY && l();
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(l);
        window.removeEventListener("storage", onStorage);
      };
    },
    previewsOn,
    () => false,
  );
}
