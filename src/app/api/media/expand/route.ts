import { z } from "zod";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { expandShortLink } from "@/lib/server/media-meta";

/** Follow short links (vt.tiktok.com, fb.watch…) to the real video — link previews on only; nothing is stored. */
export const POST = handler(async (req: Request) => {
  const u = await requireUser();
  if (!rateLimit(`media-expand:${u.id}`, 30, 60_000)) throw new HttpError(429, "Too many requests");
  const { urls } = await parse(req, z.object({ urls: z.array(z.string().url().max(2000)).min(1).max(50) }));
  return json({ urls: await Promise.all(urls.map((x) => expandShortLink(x).catch(() => x))) });
});
