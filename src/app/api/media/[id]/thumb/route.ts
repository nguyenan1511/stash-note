import { db } from "@/lib/server/db";
import { handler, HttpError, requireUser } from "@/lib/server/http";
import { fetchThumb, mediaMeta } from "@/lib/server/media-meta";

/** A saved link's thumbnail, fetched through the server (the page only loads images from itself and YouTube). */
export const GET = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const { id } = await params;
  const row = await db.savedMedia.findFirst({ where: { id, userId: u.id }, select: { url: true } });
  if (!row) throw new HttpError(404, "Not found");
  const src = (await mediaMeta(row.url)).remoteThumb;
  const img = src ? await fetchThumb(src).catch(() => null) : null;
  if (!img) throw new HttpError(404, "No thumbnail");
  return new Response(new Uint8Array(img.body), {
    headers: {
      "Content-Type": img.type,
      "Cache-Control": "private, max-age=86400",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
});
