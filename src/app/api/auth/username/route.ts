import { db } from "@/lib/server/db";
import { clientIp, handler, HttpError, json } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { usernameSchema } from "@/lib/validation";

// Sign-up helper: is this username free? (Rate-limited; mirrors the checks done by /register.)
export const POST = handler(async (req: Request) => {
  if (!rateLimit(`uname:${await clientIp()}`, 60, 60_000)) throw new HttpError(429, "Too many checks, slow down");
  const body = await req.json().catch(() => null);
  const parsed = usernameSchema.safeParse(body?.username);
  if (!parsed.success) return json({ available: false, reason: parsed.error.issues[0]?.message ?? "Invalid username" });
  const username = parsed.data;
  const taken = await db.user.findFirst({ where: { OR: [{ username }, { email: username }] }, select: { id: true } });
  return json({ available: !taken, reason: taken ? "That username is taken" : "" });
});

