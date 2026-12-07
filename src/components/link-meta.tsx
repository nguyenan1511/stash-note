"use client";

import { useState } from "react";
import useSWR from "swr";
import clsx from "clsx";
import { api } from "@/lib/api";
import { usePreviews } from "@/lib/privacy";

export type LinkMeta = { title: string; site: string; icon: string };

const fetchMeta = ([, url]: [string, string]) => api<LinkMeta>("/api/link-meta", { method: "POST", json: { url } });

/**
 * Title + favicon for a URL — only when link previews are on (Settings → Privacy), since the server has to fetch the
 * page. Otherwise nothing is asked and links show their host.
 */
export function useLinkMeta(url?: string | null) {
  const on = usePreviews();
  return useSWR<LinkMeta>(url && on ? ["link-meta", url] : null, fetchMeta, {
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    refreshInterval: 0,
    dedupingInterval: 60 * 60_000,
    shouldRetryOnError: false,
  });
}

export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function shortLink(href: string) {
  try {
    const u = new URL(href);
    const path = u.pathname === "/" ? "" : u.pathname;
    return u.host.replace(/^www\./, "") + (path.length > 28 ? "/…" + path.slice(-20) : path);
  } catch {
    return href;
  }
}

/**
 * The site's own /favicon.ico, loaded by the browser straight from that site — Stash's server never sees the
 * address. Only for public https sites: http would be blocked as mixed content, and asking an intranet / local
 * address from a public page makes browsers prompt for local-network access.
 */
export function directFavicon(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return null;
    const h = u.hostname;
    if (!h.includes(".") || h.startsWith("[") || /^\d+(\.\d+){3}$/.test(h) || /\.(local|localhost|internal|lan|home|corp|test)$/.test(h)) return null;
    return `${u.origin}/favicon.ico`;
  } catch {
    return null;
  }
}

const brokenIcons = new Set<string>();

export function Favicon({ url, size = 16, className }: { url: string; size?: number; className?: string }) {
  const { data } = useLinkMeta(url);
  const src = data?.icon || directFavicon(url);
  const [, rerender] = useState(0);
  if (src && !brokenIcons.has(src)) {
    return (
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => {
          brokenIcons.add(src);
          rerender((n) => n + 1);
        }}
        className={clsx("max-w-none shrink-0 rounded-[3px] object-contain", className)}
        style={{ width: size, height: size }}
      />
    );
  }
  // Monochrome letter tile while loading / when a site has no reachable favicon.
  return (
    <span
      aria-hidden
      className={clsx("grid shrink-0 place-items-center rounded-[4px] bg-fg/[0.12] font-semibold uppercase text-fg/70", className)}
      style={{ width: size, height: size, fontSize: Math.max(8, size * 0.58) }}
    >
      {hostOf(url)[0] ?? "·"}
    </span>
  );
}

/** Inline Notion-style mention: favicon + page title (or host). */
export function LinkMention({ href, raw }: { href: string; raw?: string }) {
  const { data } = useLinkMeta(href);
  // No page title (intranet, localhost, offline): show host:port + a short path instead.
  const title = data?.title || shortLink(href);
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={href}
      onClick={(e) => e.stopPropagation()}
      className="mx-[1px] inline-flex max-w-full items-baseline gap-1.5 rounded-[5px] px-1 align-baseline font-sans text-[14px] font-medium text-fg underline decoration-fg/30 decoration-1 underline-offset-[3px] transition hover:bg-fg/[0.07] hover:decoration-fg"
    >
      <Favicon url={href} size={14} className="relative top-[2px]" />
      <span className="truncate">{title}</span>
      {data?.title && <span className="hidden shrink-0 text-[12px] font-normal text-faint no-underline sm:inline">{hostOf(href)}</span>}
      <span className="sr-only">{raw}</span>
    </a>
  );
}
