"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import useSWR, { mutate as globalMutate } from "swr";
import useSWRInfinite from "swr/infinite";
import { api } from "@/lib/api";
import { normalizeUrl, type MediaCounts, type MediaMeta, type SavedMedia } from "@/lib/media";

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
      const now = Date.now();
      const temp: SavedMedia[] = urls.map((u, i) => ({ id: `tmp-${now}-${i}`, url: normalizeUrl(u) ?? u, watched: false, createdAt: new Date(now - i).toISOString() }));
      const tempIds = new Set(temp.map((t) => t.id));
      edit(todo, (items) => [...temp, ...items.filter((x) => !temp.some((t) => t.url === x.url))]);
      try {
        const r = await api<{ items: SavedMedia[]; duplicates: string[] }>("/api/media", { method: "POST", json: { urls } });
        const ids = new Set(r.items.map((x) => x.id));
        const dupes = new Set(r.duplicates);
        const wasDone = done.items.filter((x) => dupes.has(x.id)).length;
        const wasTodo = r.duplicates.length - wasDone;
        edit(todo, (items) => [...r.items, ...items.filter((x) => !tempIds.has(x.id) && !ids.has(x.id))]);
        if (wasDone) edit(done, (items) => items.filter((x) => !ids.has(x.id)));
        bumpCounts(r.items.length - wasTodo, -wasDone);
        return r;
      } catch (e) {
        edit(todo, (items) => items.filter((x) => !tempIds.has(x.id)));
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

/** Title / author / thumbnail, fetched only once the row scrolls into view. */
export function useMediaMeta(id: string, enabled: boolean) {
  return useSWR<MediaMeta>(enabled && !id.startsWith("tmp-") ? `/api/media/${id}/meta` : null, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    dedupingInterval: 6 * 36e5,
    shouldRetryOnError: false,
  });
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
