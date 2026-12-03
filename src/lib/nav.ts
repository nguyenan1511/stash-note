"use client";

import { mutate } from "swr";
import { fetcher } from "./api";

/**
 * Change only the query string (selected note / task / tab) without a server round trip.
 * Next.js syncs `useSearchParams` with native history calls, so the page re-renders instantly —
 * `router.replace` would re-request the page from the server first (~0.5 s from Asia to the US region).
 */
export function setQuery(url: string) {
  window.history.replaceState(null, "", url); // must be null: Next only syncs useSearchParams for "foreign" history calls
}

const warming = new Set<string>();

/** Put an API response into the SWR cache ahead of time, so the page that needs it renders with data at once. */
export function warm(keys: string[], cache: { get: (k: string) => { data?: unknown } | undefined }) {
  for (const key of keys) {
    if (warming.has(key) || cache.get(key)?.data !== undefined) continue;
    warming.add(key);
    fetcher(key)
      .then((data) => {
        if (cache.get(key)?.data === undefined) mutate(key, data, { revalidate: false });
      })
      .catch(() => {})
      .finally(() => setTimeout(() => warming.delete(key), 30_000));
  }
}

/** The API data a project page needs. */
export const projectKeys = (id: string) => [`/api/projects/${id}`, `/api/projects/${id}/tasks`];
