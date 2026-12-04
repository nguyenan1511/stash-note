import { z } from "zod";
import { db } from "@/lib/server/db";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { expandShortLink } from "@/lib/server/media-meta";
import { isShortLink, MEDIA_LIMITS, normalizeUrl } from "@/lib/media";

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

const saveInput = z.object({
  urls: z.array(z.string().max(MEDIA_LIMITS.url)).min(1).max(MEDIA_LIMITS.perSave),
  // Undo of a delete puts the item back exactly where it was.
  restore: z.object({ watched: z.boolean(), createdAt: z.string().datetime() }).optional(),
});

/**
 * Save links. A link that is already saved is moved back to the top of To watch instead of duplicated.
 * Returns the saved rows (newest first) and which of them were already there.
 */
export const POST = handler(async (req: Request) => {
  const u = await requireUser();
  if (!rateLimit(`media-save:${u.id}`, 20, 10_000)) throw new HttpError(429, "Slow down a little");
  const { urls, restore } = await parse(req, saveInput);

  const normalized = await Promise.all(
    urls.map(async (raw) => {
      const n = normalizeUrl(raw);
      if (!n) return null;
      return isShortLink(n) ? await expandShortLink(n) : n;
    }),
  );
  const valid = [...new Set(normalized.filter((x): x is string => !!x))];
  if (!valid.length) throw new HttpError(400, "That doesn't look like a link");

  const existing = await db.savedMedia.findMany({ where: { userId: u.id, url: { in: valid } }, select: { id: true, url: true } });
  const known = new Set(existing.map((e) => e.url));
  const fresh = valid.filter((v) => !known.has(v));
  if (fresh.length && (await db.savedMedia.count({ where: { userId: u.id } })) + fresh.length > MEDIA_LIMITS.perUser)
    throw new HttpError(400, `You can keep up to ${MEDIA_LIMITS.perUser} links — delete some watched ones first`);

  // Newest = the first link in the paste; give each a distinct time so the order holds.
  const base = restore ? new Date(restore.createdAt).getTime() : Date.now();
  const saved = await db.$transaction(
    valid.map((url, i) =>
      db.savedMedia.upsert({
        where: { userId_url: { userId: u.id, url } },
        create: { userId: u.id, url, watched: restore?.watched ?? false, createdAt: new Date(base - i) },
        update: restore ? {} : { watched: false, createdAt: new Date(base - i) },
        select,
      }),
    ),
  );
  return json({ items: saved, duplicates: saved.filter((s) => known.has(s.url)).map((s) => s.id), invalid: urls.length - normalized.filter(Boolean).length }, 201);
});
