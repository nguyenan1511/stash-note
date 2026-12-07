import { db } from "@/lib/server/db";
import { handler, HttpError, json, requireUser } from "@/lib/server/http";

type Ctx = { params: Promise<{ id: string }> };

/** Remember when a passkey was last used (shown in Settings). */
export const PATCH = handler(async (_req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  const r = await db.passkey.updateMany({ where: { id, userId: u.id }, data: { lastUsedAt: new Date() } });
  if (!r.count) throw new HttpError(404, "Not found");
  return json({ ok: true });
});

export const DELETE = handler(async (_req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  await db.passkey.deleteMany({ where: { id, userId: u.id } });
  return json({ ok: true });
});
