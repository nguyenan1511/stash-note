// Watch later: everything about a saved link is derived from its URL — only the URL is stored.
// Shared by the client (rendering, embeds) and the server (normalising before save).

export type Platform = "youtube" | "tiktok" | "facebook" | "instagram" | "x" | "web";
export type MediaKind = "video" | "short" | "post";

export type SavedMedia = { id: string; url: string; watched: boolean; createdAt: string };
export type MediaMeta = { title: string; author: string; thumb: string | null };
export type MediaCounts = { todo: number; done: number };

export const PLATFORMS: Platform[] = ["youtube", "tiktok", "facebook", "instagram", "x", "web"];
export const PLATFORM_NAME: Record<Platform, string> = {
  youtube: "YouTube",
  tiktok: "TikTok",
  facebook: "Facebook",
  instagram: "Instagram",
  x: "X",
  web: "Web",
};

export const MEDIA_LIMITS = { perUser: 5000, url: 2000, pageSize: 50, perSave: 50 };

const TRACKING = /^(utm_\w+|si|fbclid|gclid|igsh|igshid|mibextid|feature|pp|ref|ref_src|ref_url|s|t_id|_t|_r|is_from_webapp|sender_device|share_\w+|rdid|__\w+)$/i;

const bareHost = (h: string) => h.toLowerCase().replace(/^(www|m|mobile|web|vm|vt|mbasic)\./, "");

/** Links that only redirect somewhere else; the server opens them before saving. */
export function isShortLink(raw: string) {
  try {
    const u = new URL(raw);
    const h = u.hostname.toLowerCase();
    return (
      /^(vt|vm)\.tiktok\.com$/.test(h) ||
      (/tiktok\.com$/.test(h) && u.pathname.startsWith("/t/")) ||
      h === "fb.watch" ||
      (/facebook\.com$/.test(h) && u.pathname.startsWith("/share/")) ||
      h === "t.co"
    );
  } catch {
    return false;
  }
}

function ytId(u: URL, host: string): { id: string; short: boolean } | null {
  const ok = (id?: string | null) => (id && /^[\w-]{11}$/.test(id) ? id : null);
  if (host === "youtu.be") {
    const id = ok(u.pathname.split("/")[1]);
    return id ? { id, short: false } : null;
  }
  if (!/(^|\.)youtube(-nocookie)?\.com$/.test(host)) return null;
  const [, first, second] = u.pathname.split("/");
  if (first === "watch") return ok(u.searchParams.get("v")) ? { id: u.searchParams.get("v")!, short: false } : null;
  if (first === "shorts") return ok(second) ? { id: second, short: true } : null;
  if (first === "live" || first === "embed" || first === "v") return ok(second) ? { id: second, short: false } : null;
  return null;
}

/**
 * One canonical form per thing, so the same video pasted from different apps is saved once.
 * Returns null when it isn't an http(s) link.
 */
export function normalizeUrl(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw.trim().replace(/^(?!https?:\/\/)(?=[\w-]+(\.[\w-]+)+\/?)/i, "https://"));
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (u.username || u.password) return null;
  const host = bareHost(u.hostname);
  u.hash = "";

  const yt = ytId(u, host);
  if (yt) return yt.short ? `https://www.youtube.com/shorts/${yt.id}` : `https://www.youtube.com/watch?v=${yt.id}`;

  if (host.endsWith("tiktok.com") && !isShortLink(u.href)) {
    const m = u.pathname.match(/^\/(@[\w.-]+)\/(video|photo)\/(\d+)/);
    if (m) return `https://www.tiktok.com/${m[1]}/${m[2]}/${m[3]}`;
    return `https://www.tiktok.com${u.pathname.replace(/\/$/, "")}`;
  }
  if (host.endsWith("instagram.com")) {
    const m = u.pathname.match(/^\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([\w-]+)/);
    if (m) return `https://www.instagram.com/${m[1] === "reels" ? "reel" : m[1]}/${m[2]}/`;
  }
  if (host.endsWith("facebook.com") && !isShortLink(u.href)) {
    const keep = ["v", "story_fbid", "id", "fbid"];
    const q = new URLSearchParams();
    for (const k of keep) if (u.searchParams.get(k)) q.set(k, u.searchParams.get(k)!);
    return `https://www.facebook.com${u.pathname.replace(/\/$/, "") || "/"}${q.size ? "?" + q : ""}`;
  }
  if (host === "x.com" || host === "twitter.com") {
    const m = u.pathname.match(/^\/(\w+)\/status\/(\d+)/);
    if (m) return `https://x.com/${m[1]}/status/${m[2]}`;
  }

  for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
  u.hostname = u.hostname.toLowerCase();
  return u.href.replace(/\?$/, "");
}

export type ParsedMedia = {
  platform: Platform;
  kind: MediaKind;
  /** iframe src for an in-app player, or null when the platform can't be embedded */
  embed: string | null;
  /** a thumbnail we know without asking anyone (YouTube) */
  thumb: string | null;
  host: string;
};

export function parseMedia(url: string): ParsedMedia {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return { platform: "web", kind: "post", embed: null, thumb: null, host: url };
  }
  const host = bareHost(u.hostname);
  const yt = ytId(u, host);
  if (yt)
    return {
      platform: "youtube",
      kind: yt.short ? "short" : "video",
      embed: `https://www.youtube-nocookie.com/embed/${yt.id}?playsinline=1&autoplay=1&rel=0`,
      thumb: `https://i.ytimg.com/vi/${yt.id}/mqdefault.jpg`,
      host,
    };
  if (host.endsWith("tiktok.com")) {
    const id = u.pathname.match(/\/video\/(\d+)/)?.[1];
    return { platform: "tiktok", kind: "short", embed: id ? `https://www.tiktok.com/player/v1/${id}?autoplay=1&music_info=1&description=1&rel=0` : null, thumb: null, host };
  }
  if (host.endsWith("facebook.com") || host === "fb.watch") {
    const reel = /^\/reels?\//.test(u.pathname);
    const video = reel || /\/videos?\//.test(u.pathname) || u.pathname.startsWith("/watch") || host === "fb.watch";
    return {
      platform: "facebook",
      kind: reel ? "short" : video ? "video" : "post",
      embed: video && host !== "fb.watch" ? `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false&autoplay=true` : null,
      thumb: null,
      host,
    };
  }
  if (host.endsWith("instagram.com")) return { platform: "instagram", kind: /\/(reel|tv)\//.test(u.pathname) ? "short" : "post", embed: null, thumb: null, host };
  if (host === "x.com" || host === "twitter.com") return { platform: "x", kind: "post", embed: null, thumb: null, host };
  return { platform: "web", kind: "post", embed: null, thumb: null, host };
}

/** "YouTube video", "TikTok", "Instagram reel" — the title when the platform won't tell us one. */
export function fallbackTitle(p: ParsedMedia) {
  if (p.platform === "web") return p.host;
  if (p.platform === "tiktok") return "TikTok video";
  return `${PLATFORM_NAME[p.platform]} ${p.kind === "short" ? "reel" : p.kind}`;
}

/** Every link in a pasted blob of text (one per line, or mixed with words). */
export function extractUrls(text: string): string[] {
  const found = text.match(/https?:\/\/[^\s<>"'`]+/gi) ?? [];
  const bare = found.length ? [] : text.split(/\s+/).filter((w) => /^[\w-]+(\.[\w-]+)+\/\S*$/.test(w));
  return [...found, ...bare].map((s) => s.replace(/[),.;!?\]]+$/, ""));
}
