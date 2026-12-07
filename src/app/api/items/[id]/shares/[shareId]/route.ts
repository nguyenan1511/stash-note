import { db } from "@/lib/server/db";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { shareUpdate } from "@/lib/server/sealed";

/** Revoke a share (owner only). */
export const DELETE = handler(async (_req: Request, { params }: { params: Promise<{ id: string; shareId: string }> }) => {
  const u = await requireUser();
  const { id, shareId } = await params;
  const res = await db.itemShare.deleteMany({ where: { id: shareId, itemId: id, ownerId: u.id } });
  if (!res.count) throw new HttpError(404, "Share not found");
  return json({ ok: true });
});

/** Refresh the encrypted copy after the owner changed what is shared (the owner's browser re-encrypts it). */
export const PATCH = handler(async (req: Request, { params }: { params: Promise<{ id: string; shareId: string }> }) => {
  const u = await requireUser();
  const { id, shareId } = await params;
  const { data } = await parse(req, shareUpdate);
  const res = await db.itemShare.updateMany({ where: { id: shareId, itemId: id, ownerId: u.id }, data: { data } });
  if (!res.count) throw new HttpError(404, "Share not found");
  return json({ ok: true });
});
