import { z } from "zod";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { fetchLinkMeta } from "@/lib/server/link-meta";

// Only called when the user turned link previews on (Settings → Privacy). The link is fetched and the title/icon
// returned; nothing is stored. POST, so links (which can carry tokens) never land in access logs.
export const POST = handler(async (req: Request) => {
  const u = await requireUser();
  const { url } = await parse(req, z.object({ url: z.string().url().max(2000) }));
  const parsed = new URL(url);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new HttpError(400, "Unsupported URL");
  if (!rateLimit(`linkmeta:${u.id}`, 60, 60_000)) return json({ title: "", site: parsed.hostname, icon: "" });
  const meta = await fetchLinkMeta(parsed.href);
  const res = json({ title: meta.title, site: meta.site, icon: meta.icon });
  res.headers.set("Cache-Control", "private, no-store");
  return res;
});
