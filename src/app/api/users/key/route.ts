import { db } from "@/lib/server/db";
import { handler, HttpError, json, requireUser } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";

/** Someone's public key, so my browser can encrypt a shared copy only they can open. ?u=<username or email> */
export const GET = handler(async (req: Request) => {
  const u = await requireUser();
  if (!rateLimit(`user-key:${u.id}`, 60, 60_000)) throw new HttpError(429, "Too many requests");
  const name = (new URL(req.url).searchParams.get("u") ?? "").trim().toLowerCase().slice(0, 254);
  const target = name ? await db.user.findFirst({ where: { OR: [{ username: name }, { email: name }] }, select: { id: true, username: true, publicKey: true } }) : null;
  if (!target) throw new HttpError(404, `No user called “${name}”`);
  if (target.id === u.id) throw new HttpError(400, "That's you");
  return json({ username: target.username, publicKey: target.publicKey });
});
