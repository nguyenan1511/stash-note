import { db } from "@/lib/server/db";
import { handler, HttpError, json, requireUser } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { mediaMeta } from "@/lib/server/media-meta";
import type { MediaMeta } from "@/lib/media";

/**
 * Title / author / thumbnail of a saved link, looked up live (nothing is stored). Keyed by the item id so the URL never
 * appears in a query string, and cached by the browser for a day.
 */
export const GET = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const { id } = await params;
  if (!rateLimit(`media-meta:${u.id}`, 120, 60_000)) throw new HttpError(429, "Too many requests");
  const row = await db.savedMedia.findFirst({ where: { id, userId: u.id }, select: { url: true } });
  if (!row) throw new HttpError(404, "Not found");
  const m = await mediaMeta(row.url);
  const body: MediaMeta = { title: m.title, author: m.author, thumb: m.thumb ?? (m.remoteThumb ? `/api/media/${id}/thumb` : null) };
  const res = json(body);
  res.headers.set("Cache-Control", m.title || body.thumb ? "private, max-age=86400" : "private, max-age=3600");
  return res;
});
