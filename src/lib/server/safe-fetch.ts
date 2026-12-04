import "server-only";
import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import zlib from "node:zlib";

/**
 * SSRF-safe fetch for link previews.
 * - http/https only, max 3 redirects (each hop re-validated)
 * - every DNS answer is checked at connect time (blocks private, loopback, link-local, CGNAT, multicast,
 *   ULA and IPv4-mapped forms) so DNS rebinding can't slip through between check and connect
 * - hard timeout and byte limit
 * Set LINK_PREVIEW_ALLOW_PRIVATE=true only when self-hosting on a trusted machine and you want favicons
 * for intranet sites.
 */

const allowPrivate = process.env.LINK_PREVIEW_ALLOW_PRIVATE === "true";

export function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  const v6 = ip.toLowerCase();
  const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIp(mapped[1]);
  return v6 === "::" || v6 === "::1" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe8") || v6.startsWith("fe9") || v6.startsWith("fea") || v6.startsWith("feb") || v6.startsWith("ff");
}

const safeLookup: net.LookupFunction = (hostname, options, callback) => {
  dns.lookup(hostname, { all: true, verbatim: true }, (err, addresses) => {
    if (err) return callback(err, "", 4);
    const list = addresses as dns.LookupAddress[];
    if (!list.length) return callback(new Error("no address"), "", 4);
    if (!allowPrivate && list.some((a) => isPrivateIp(a.address))) return callback(new Error("blocked private address"), "", 4);
    if ((options as dns.LookupOptions).all) return (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, list);
    callback(null, list[0].address, list[0].family);
  });
};

export type SafeResponse = { url: string; status: number; contentType: string; body: Buffer };

type Opts = { maxBytes: number; accept: string; timeoutMs?: number; userAgent?: string };

export async function safeFetch(input: string, opts: Opts): Promise<SafeResponse> {
  let url = new URL(input);
  for (let hop = 0; hop <= 3; hop++) {
    if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("bad protocol");
    if (url.username || url.password) throw new Error("credentials in url");
    if (!allowPrivate && net.isIP(url.hostname.replace(/^\[|\]$/g, "")) && isPrivateIp(url.hostname.replace(/^\[|\]$/g, ""))) throw new Error("blocked private address");
    const res = await request(url, opts);
    if (res.status >= 300 && res.status < 400 && res.location) {
      url = new URL(res.location, url);
      continue;
    }
    return { url: url.href, status: res.status, contentType: res.contentType, body: res.body };
  }
  throw new Error("too many redirects");
}

function request(url: URL, opts: Opts) {
  return new Promise<{ status: number; contentType: string; location?: string; body: Buffer }>((resolve, reject) => {
    const mod = url.protocol === "https:" ? https : http;
    const req = mod.request(
      url,
      {
        method: "GET",
        lookup: safeLookup,
        timeout: opts.timeoutMs ?? 5000,
        headers: {
          "user-agent": opts.userAgent ?? "Mozilla/5.0 (compatible; StashLinkPreview/1.0)",
          accept: opts.accept,
          "accept-encoding": "gzip, deflate, br",
          "accept-language": "en,vi;q=0.8",
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const contentType = String(res.headers["content-type"] ?? "");
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ status, contentType, location: res.headers.location, body: Buffer.alloc(0) });
        }
        const enc = String(res.headers["content-encoding"] ?? "");
        const stream =
          enc === "gzip" ? res.pipe(zlib.createGunzip()) : enc === "deflate" ? res.pipe(zlib.createInflate()) : enc === "br" ? res.pipe(zlib.createBrotliDecompress()) : res;
        const chunks: Buffer[] = [];
        let size = 0;
        stream.on("data", (c: Buffer) => {
          size += c.length;
          if (size > opts.maxBytes) {
            chunks.push(c.subarray(0, Math.max(0, opts.maxBytes - (size - c.length))));
            req.destroy();
            resolve({ status, contentType, body: Buffer.concat(chunks) });
          } else chunks.push(c);
        });
        stream.on("end", () => resolve({ status, contentType, body: Buffer.concat(chunks) }));
        stream.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.end();
  });
}
