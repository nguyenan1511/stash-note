"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import useSWR, { mutate as globalMutate } from "swr";
import useSWRInfinite from "swr/infinite";
import { api } from "@/lib/api";
import { isShortLink, normalizeUrl, parseMedia, type MediaCounts, type MediaMeta, type SavedMedia } from "@/lib/media";
import { previewsOn, usePreviews } from "@/lib/privacy";

export const COUNT_KEY = "/api/media/count";
type Page = { items: SavedMedia[]; next: string | null };

export const useMediaCounts = () => useSWR<MediaCounts>(COUNT_KEY);

/** One tab's list, 50 at a time. */
export function useMediaList(watched: boolean) {
  const r = useSWRInfinite<Page>(
    (i, prev: Page | null) => (i === 0 ? `/api/media?w=${watched ? 1 : 0}` : prev?.next ? `/api/media?w=${watched ? 1 : 0}&cursor=${prev.next}` : null),
    { revalidateFirstPage: false, revalidateOnFocus: true },
  );
  const items = r.data?.flatMap((p) => p.items) ?? [];
  const more = !!r.data?.[r.data.length - 1]?.next;
  return { ...r, items, more, loading: !r.data && !r.error };
}
export type MediaList = ReturnType<typeof useMediaList>;

const edit = (list: MediaList, fn: (items: SavedMedia[]) => SavedMedia[]) =>
  list.mutate((pages) => {
    if (!pages?.length) return [{ items: fn([]), next: null }];
    // Apply to the flattened list, then hand it back as the first page (later pages keep their cursor).
    const all = fn(pages.flatMap((p) => p.items));
    return [{ items: all, next: pages[pages.length - 1].next }];
  }, { revalidate: false });

const bumpCounts = (todo: number, done: number) =>
  globalMutate<MediaCounts>(COUNT_KEY, (c) => (c ? { todo: Math.max(0, c.todo + todo), done: Math.max(0, c.done + done) } : c), { revalidate: false });

/** Save / mark / delete with the UI updating first and the server catching up. */
export function useMediaActions(todo: MediaList, done: MediaList) {
  const save = useCallback(
    async (urls: string[]) => {
      // Links are encrypted before they reach the server, so cleaning them up and spotting ones already saved
      // happens here. Short links are only expanded (through the server) when link previews are on.
      let clean = urls.map((u) => normalizeUrl(u)).filter((x): x is string => !!x);
      const invalid = urls.length - clean.length;
      if (!clean.length) throw new Error("That doesn't look like a link");
      if (previewsOn() && clean.some(isShortLink)) {
        const r = await api<{ urls: string[] }>("/api/media/expand", { method: "POST", json: { urls: clean } }).catch(() => null);
        if (r) clean = r.urls.map((u) => normalizeUrl(u) ?? u);
      }
      clean = [...new Set(clean)];
      const known = new Map([...done.items, ...todo.items].filter((x) => !x.id.startsWith("tmp-")).map((x) => [x.url, x]));
      const dupes = clean.map((u) => known.get(u)).filter((x): x is SavedMedia => !!x);
      const fresh = clean.filter((u) => !known.has(u));

      const now = Date.now();
      const temp: SavedMedia[] = fresh.map((u, i) => ({ id: `tmp-${now}-${i}`, url: u, watched: false, createdAt: new Date(now - i).toISOString() }));
      const tempIds = new Set(temp.map((t) => t.id));
      const dupeIds = new Set(dupes.map((d) => d.id));
      const moved = dupes.map((d) => ({ ...d, watched: false, createdAt: new Date(now + 1).toISOString() }));
      edit(todo, (items) => [...moved, ...temp, ...items.filter((x) => !dupeIds.has(x.id))]);
      const wasDone = dupes.filter((d) => d.watched).length;
      if (wasDone) edit(done, (items) => items.filter((x) => !dupeIds.has(x.id)));
      try {
        const [r] = await Promise.all([
          fresh.length ? api<{ items: SavedMedia[] }>("/api/media", { method: "POST", json: { urls: fresh } }) : Promise.resolve({ items: [] as SavedMedia[] }),
          ...dupes.map((d) => api(`/api/media/${d.id}`, { method: "PATCH", json: { top: true } })),
        ]);
        edit(todo, (items) => [...moved, ...r.items, ...items.filter((x) => !tempIds.has(x.id) && !dupeIds.has(x.id))]);
        bumpCounts(r.items.length + wasDone, -wasDone);
        return { items: [...moved, ...r.items], duplicates: dupes.map((d) => d.id), invalid };
      } catch (e) {
        todo.mutate();
        done.mutate();
        throw e;
      }
    },
    [todo, done],
  );

  const setWatched = useCallback(
    async (m: SavedMedia, watched: boolean) => {
      const from = watched ? todo : done;
      const to = watched ? done : todo;
      edit(from, (items) => items.filter((x) => x.id !== m.id));
      edit(to, (items) => [{ ...m, watched }, ...items.filter((x) => x.id !== m.id)].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      bumpCounts(watched ? -1 : 1, watched ? 1 : -1);
      await api(`/api/media/${m.id}`, { method: "PATCH", json: { watched } }).catch(() => {
        todo.mutate();
        done.mutate();
        globalMutate(COUNT_KEY);
      });
    },
    [todo, done],
  );

  const remove = useCallback(
    async (m: SavedMedia) => {
      const list = m.watched ? done : todo;
      edit(list, (items) => items.filter((x) => x.id !== m.id));
      bumpCounts(m.watched ? 0 : -1, m.watched ? -1 : 0);
      await api(`/api/media/${m.id}`, { method: "DELETE" }).catch(() => {
        list.mutate();
        globalMutate(COUNT_KEY);
      });
    },
    [todo, done],
  );

  /** Undo a delete: same link, same place in the list. */
  const restore = useCallback(
    async (m: SavedMedia) => {
      const list = m.watched ? done : todo;
      edit(list, (items) => [m, ...items].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
      bumpCounts(m.watched ? 0 : 1, m.watched ? 1 : 0);
      const r = await api<{ items: SavedMedia[] }>("/api/media", { method: "POST", json: { urls: [m.url], restore: { watched: m.watched, createdAt: m.createdAt } } }).catch(() => null);
      if (r?.items[0]) edit(list, (items) => items.map((x) => (x.id === m.id ? r.items[0] : x)));
    },
    [todo, done],
  );

  return { save, setWatched, remove, restore };
}

/**
 * Title / author / thumbnail, once the row scrolls into view. With link previews off nothing leaves the browser:
 * YouTube thumbnails load straight from YouTube, other links show their platform and host.
 */
export function useMediaMeta(item: SavedMedia, enabled: boolean) {
  const previews = usePreviews();
  return useSWR<MediaMeta>(
    enabled && !item.id.startsWith("tmp-") ? ["media-meta", item.url, previews] : null,
    async ([, url, on]: [string, string, boolean]) => {
      const local: MediaMeta = { title: "", author: "", thumb: parseMedia(url).thumb };
      if (!on) return local;
      const m = await api<MediaMeta>("/api/media/meta", { method: "POST", json: { url } }).catch(() => local);
      if (m.thumb !== "remote") return m;
      const r = await fetch("/api/media/thumb", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }), credentials: "same-origin" });
      return { ...m, thumb: r.ok ? URL.createObjectURL(await r.blob()) : null };
    },
    { revalidateOnFocus: false, revalidateOnReconnect: false, dedupingInterval: 6 * 36e5, shouldRetryOnError: false },
  );
}

export function useInView<T extends Element>(margin = "300px") {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (!("IntersectionObserver" in window)) return setSeen(true);
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setSeen(true), { rootMargin: margin });
    io.observe(el);
    return () => io.disconnect();
  }, [seen, margin]);
  return [ref, seen] as const;
}
