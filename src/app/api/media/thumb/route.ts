import { z } from "zod";
import { handler, HttpError, parse, requireUser } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { fetchThumb, mediaMeta } from "@/lib/server/media-meta";

/** A saved link's thumbnail, fetched through the server (link previews on only; the page loads images only from itself and YouTube). */
export const POST = handler(async (req: Request) => {
  const u = await requireUser();
  if (!rateLimit(`media-thumb:${u.id}`, 120, 60_000)) throw new HttpError(429, "Too many requests");
  const { url } = await parse(req, z.object({ url: z.string().url().max(2000) }));
  const src = (await mediaMeta(url)).remoteThumb;
  const img = src ? await fetchThumb(src).catch(() => null) : null;
  if (!img) throw new HttpError(404, "No thumbnail");
  return new Response(new Uint8Array(img.body), {
    headers: { "Content-Type": img.type, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'" },
  });
});
