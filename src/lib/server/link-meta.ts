import "server-only";
import { safeFetch } from "./safe-fetch";

export type Meta = { title: string; site: string; icon: string; ok: boolean };

export const decode = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

function attr(tag: string, name: string) {
  const m = tag.match(new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? m[2] ?? m[3] ?? m[4] ?? "" : "";
}

export function metaContent(html: string, keys: string[]) {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const k = (attr(tag, "property") || attr(tag, "name")).toLowerCase();
    if (keys.includes(k)) return decode(attr(tag, "content"));
  }
  return "";
}

function iconCandidates(html: string, base: string) {
  const out: { href: string; score: number }[] = [];
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const rel = attr(tag, "rel").toLowerCase();
    if (!/\bicon\b|apple-touch-icon/.test(rel)) continue;
    const href = attr(tag, "href");
    if (!href || href.startsWith("data:")) continue;
    const size = parseInt(attr(tag, "sizes")) || (rel.includes("apple") ? 180 : 32);
    const svg = /\.svg(\?|$)/i.test(href) || attr(tag, "type").includes("svg");
    // prefer ~32–64px raster or svg, avoid huge touch icons
    const score = svg ? 90 : 100 - Math.abs(Math.min(size, 256) - 48);
    try {
      out.push({ href: new URL(decode(href), base).href, score });
    } catch {}
  }
  out.sort((a, b) => b.score - a.score);
  out.push({ href: new URL("/favicon.ico", base).href, score: 0 });
  return out.map((c) => c.href);
}

const IMAGE_TYPES = /^image\/(png|x-icon|vnd\.microsoft\.icon|svg\+xml|jpeg|gif|webp)/;

async function fetchIcon(candidates: string[]) {
  for (const href of candidates.slice(0, 3)) {
    try {
      const r = await safeFetch(href, { maxBytes: 40_000, accept: "image/*", timeoutMs: 4000 });
      if (r.status !== 200 || !r.body.length || r.body.length >= 40_000) continue;
      let type = r.contentType.split(";")[0].trim().toLowerCase();
      if (!IMAGE_TYPES.test(type)) {
        if (/\.ico(\?|$)/i.test(href) && r.body[0] === 0 && r.body[2] === 1) type = "image/x-icon";
        else continue;
      }
      return `data:${type};base64,${r.body.toString("base64")}`;
    } catch {}
  }
  return "";
}

export async function fetchLinkMeta(url: string): Promise<Meta> {
  const host = new URL(url).hostname.replace(/^www\./, "");
  try {
    const page = await safeFetch(url, { maxBytes: 400_000, accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5" });
    if (page.status >= 400) throw new Error("status " + page.status);
    const html = /html|xml/.test(page.contentType) ? page.body.toString("utf8") : "";
    const head = html.slice(0, html.search(/<\/head>/i) > 0 ? html.search(/<\/head>/i) : 200_000);
    const title = (metaContent(head, ["og:title", "twitter:title"]) || decode(head.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "")).slice(0, 200);
    const site = (metaContent(head, ["og:site_name", "application-name"]) || host).slice(0, 80);
    const icon = await fetchIcon(iconCandidates(head, page.url));
    return { title, site, icon, ok: true };
  } catch {
    // Unreachable (intranet, offline, blocked): still try the conventional favicon location.
    const icon = await fetchIcon([new URL("/favicon.ico", url).href]).catch(() => "");
    return { title: "", site: host, icon, ok: false };
  }
}
