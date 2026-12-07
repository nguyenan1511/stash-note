import { db } from "@/lib/server/db";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { mediaSealed } from "@/lib/server/sealed";
import { MEDIA_LIMITS } from "@/lib/media";

const select = { id: true, url: true, watched: true, createdAt: true } as const;

/** One page (newest first) of To watch (?w=0) or Watched (?w=1); ?cursor=<id> continues. */
export const GET = handler(async (req: Request) => {
  const u = await requireUser();
  const q = new URL(req.url).searchParams;
  const watched = q.get("w") === "1";
  const cursor = q.get("cursor");
  const rows = await db.savedMedia.findMany({
    where: { userId: u.id, watched },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: MEDIA_LIMITS.pageSize + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select,
  });
  const more = rows.length > MEDIA_LIMITS.pageSize;
  const items = more ? rows.slice(0, -1) : rows;
  return json({ items, next: more ? items[items.length - 1].id : null });
});

/**
 * Save links. They arrive encrypted, already cleaned up by the browser, which also moves links that are already
 * saved back to the top instead (PATCH /api/media/:id { top: true }).
 */
export const POST = handler(async (req: Request) => {
  const u = await requireUser();
  if (!rateLimit(`media-save:${u.id}`, 20, 10_000)) throw new HttpError(429, "Slow down a little");
  const { urls, restore } = await parse(req, mediaSealed);
  if ((await db.savedMedia.count({ where: { userId: u.id } })) + urls.length > MEDIA_LIMITS.perUser)
    throw new HttpError(400, `You can keep up to ${MEDIA_LIMITS.perUser} links — delete some watched ones first`);
  // Newest = the first link in the paste; give each a distinct time so the order holds.
  const base = restore ? new Date(restore.createdAt).getTime() : Date.now();
  const saved = await db.$transaction(
    urls.map((url, i) => db.savedMedia.create({ data: { userId: u.id, url, watched: restore?.watched ?? false, createdAt: new Date(base - i) }, select })),
  );
  return json({ items: saved, duplicates: [], invalid: 0 }, 201);
});
