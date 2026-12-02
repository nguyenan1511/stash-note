import { z } from "zod";
import { db } from "@/lib/server/db";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { fetchLinkMeta } from "@/lib/server/link-meta";

const OK_TTL = 7 * 864e5;
const FAIL_TTL = 864e5;

// POST (not GET) so URLs — which can carry tokens — never land in access logs or query strings.
export const POST = handler(async (req: Request) => {
  const u = await requireUser();
  const { url } = await parse(req, z.object({ url: z.string().url().max(2000) }));
  const parsed = new URL(url);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new HttpError(400, "Unsupported URL");
  const key = parsed.href;

  const cached = await db.linkMeta.findUnique({ where: { userId_url: { userId: u.id, url: key } } });
  if (cached && Date.now() - cached.fetchedAt.getTime() < (cached.ok ? OK_TTL : FAIL_TTL)) {
    return json({ title: cached.title, site: cached.site, icon: cached.icon });
  }
  if (!rateLimit(`linkmeta:${u.id}`, 60, 60_000)) {
    return json({ title: cached?.title ?? "", site: cached?.site ?? parsed.hostname, icon: cached?.icon ?? "" });
  }

  const meta = await fetchLinkMeta(key);
  await db.linkMeta.upsert({
    where: { userId_url: { userId: u.id, url: key } },
    create: { userId: u.id, url: key, ...meta },
    update: { ...meta, fetchedAt: new Date() },
  });
  return json({ title: meta.title, site: meta.site, icon: meta.icon });
});
