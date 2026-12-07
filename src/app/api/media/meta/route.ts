import { z } from "zod";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { mediaMeta } from "@/lib/server/media-meta";
import type { MediaMeta } from "@/lib/media";

/**
 * Title / author / thumbnail of a saved link — only when the user turned link previews on. Saved links are encrypted,
 * so the browser sends the link here; it is looked up live and not stored. thumb "remote" = ask /api/media/thumb.
 */
export const POST = handler(async (req: Request) => {
  const u = await requireUser();
  if (!rateLimit(`media-meta:${u.id}`, 120, 60_000)) throw new HttpError(429, "Too many requests");
  const { url } = await parse(req, z.object({ url: z.string().url().max(2000) }));
  const m = await mediaMeta(url);
  return json({ title: m.title, author: m.author, thumb: m.thumb ?? (m.remoteThumb ? "remote" : null) } satisfies MediaMeta);
});
