import { z } from "zod";
import { db } from "@/lib/server/db";
import { createSession, verifyAuth } from "@/lib/server/auth";
import { clientIp, handler, HttpError, json, parse } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";

const schema = z.object({
  identifier: z.string().trim().toLowerCase().min(1).max(254),
  authHash: z.string().min(20).max(200),
});

export const POST = handler(async (req: Request) => {
  const { identifier, authHash } = await parse(req, schema);
  const ip = await clientIp();
  if (!rateLimit(`login:ip:${ip}`, 30, 15 * 60_000) || !rateLimit(`login:id:${identifier}`, 10, 15 * 60_000))
    throw new HttpError(429, "Too many attempts. Wait a few minutes and try again.");

  const user = await db.user.findFirst({ where: { OR: [{ username: identifier }, { email: identifier }] } });
  if (!user || !(await verifyAuth(authHash, user.authHash))) throw new HttpError(401, "Wrong username/email or password");

  await createSession(user.id, req.headers.get("user-agent"));
  return json({ ok: true });
});
