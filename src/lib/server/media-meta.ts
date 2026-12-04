import "server-only";
import { safeFetch } from "./safe-fetch";
import { decode, metaContent } from "./link-meta";
import { normalizeUrl, parseMedia, type MediaMeta } from "@/lib/media";

/** Open a short link (vt.tiktok.com, fb.watch, facebook.com/share/…) to the page it points at. */
export async function expandShortLink(url: string): Promise<string> {
  try {
    const r = await safeFetch(url, { maxBytes: 4_000, accept: "text/html", timeoutMs: 4000 });
    const final = new URL(r.url);
    // Facebook sends logged-out visitors to a login wall, and dead links land on a home page — keep the short link then.
    if (r.status >= 400 || /\/login|checkpoint/.test(final.pathname) || final.pathname.length <= 1) return url;
    return normalizeUrl(final.href) ?? url;
  } catch {
    return url;
  }
}

type Remote = MediaMeta & { remoteThumb: string | null };
const cache = new Map<string, { at: number; meta: Remote }>();
const TTL = 12 * 36e5;
const GENERIC = /^(facebook|instagram|tiktok|x|log in|login|đăng nhập|watch|reels?)( \| .*)?$/i;

async function json<T>(url: string): Promise<T | null> {
  try {
    const r = await safeFetch(url, { maxBytes: 64_000, accept: "application/json", timeoutMs: 4000 });
    return r.status === 200 ? (JSON.parse(r.body.toString("utf8")) as T) : null;
  } catch {
    return null;
  }
}

type OEmbed = { title?: string; author_name?: string; thumbnail_url?: string };

// TikTok's oEmbed no longer returns titles or covers, and its page only carries them for browsers.
const BROWSER_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

async function tiktok(url: string): Promise<Partial<Remote>> {
  try {
    const page = await safeFetch(url, { maxBytes: 900_000, accept: "text/html", timeoutMs: 6000, userAgent: BROWSER_UA });
    const m = page.body.toString("utf8").match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/);
    if (!m) return {};
    const it = JSON.parse(m[1])?.__DEFAULT_SCOPE__?.["webapp.video-detail"]?.itemInfo?.itemStruct;
    if (!it) return {};
    return {
      title: String(it.desc ?? "").trim(),
      author: it.author?.uniqueId ? "@" + it.author.uniqueId : "",
      remoteThumb: typeof it.video?.cover === "string" ? it.video.cover : null,
    };
  } catch {
    return {};
  }
}

/** Title, author and thumbnail for a saved link. Nothing is stored: results live in memory for a few hours. */
export async function mediaMeta(url: string): Promise<Remote> {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < TTL) return hit.meta;
  const p = parseMedia(url);
  let meta: Remote = { title: "", author: "", thumb: p.thumb, remoteThumb: null };

  if (p.platform === "youtube") {
    // oEmbed doesn't know /shorts/ links; the watch form works for every video.
    const id = url.match(/(?:v=|shorts\/)([\w-]{11})/)?.[1];
    const o = await json<OEmbed>(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(id ? `https://www.youtube.com/watch?v=${id}` : url)}`);
    if (o) meta = { ...meta, title: o.title ?? "", author: o.author_name ?? "" };
  } else if (p.platform === "tiktok") {
    meta = { ...meta, ...(await tiktok(url)) };
  } else {
    try {
      const page = await safeFetch(url, { maxBytes: 400_000, accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5", timeoutMs: 5000 });
      if (page.status < 400 && /html|xml/.test(page.contentType)) {
        const html = page.body.toString("utf8");
        const end = html.search(/<\/head>/i);
        const head = html.slice(0, end > 0 ? end : 200_000);
        const title = metaContent(head, ["og:title", "twitter:title"]) || decode(head.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
        const image = metaContent(head, ["og:image", "og:image:url", "twitter:image"]);
        meta = {
          ...meta,
          // Facebook prefixes video titles with "806K views · 2.3K shares | "
          title: GENERIC.test(title.trim()) ? "" : title.replace(/^[\d.,]+[KMB]?\s+(views|lượt xem)[^|]*\|\s*/i, ""),
          author: p.platform === "web" ? metaContent(head, ["og:site_name"]) || p.host : "",
          remoteThumb: image ? new URL(decode(image), page.url).href : null,
        };
      }
    } catch {}
  }
  meta.title = meta.title.slice(0, 300);
  meta.author = meta.author.slice(0, 120);
  if (cache.size > 3000) cache.delete(cache.keys().next().value!);
  cache.set(url, { at: Date.now(), meta });
  return meta;
}

const IMAGE = /^image\/(jpeg|png|webp|gif)$/;

/** Fetch a thumbnail through the server, so the page loads images only from itself. */
export async function fetchThumb(src: string) {
  const r = await safeFetch(src, { maxBytes: 600_000, accept: "image/webp,image/jpeg,image/png,image/*;q=0.8", timeoutMs: 5000 });
  const type = r.contentType.split(";")[0].trim().toLowerCase();
  if (r.status !== 200 || !IMAGE.test(type) || r.body.length >= 600_000) return null;
  return { type, body: r.body };
}
