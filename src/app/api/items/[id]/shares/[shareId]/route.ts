import { db } from "@/lib/server/db";
import { handler, HttpError, json, requireUser } from "@/lib/server/http";

/** Revoke a share (owner only). */
export const DELETE = handler(async (_req: Request, { params }: { params: Promise<{ id: string; shareId: string }> }) => {
  const u = await requireUser();
  const { id, shareId } = await params;
  const res = await db.itemShare.deleteMany({ where: { id: shareId, itemId: id, ownerId: u.id } });
  if (!res.count) throw new HttpError(404, "Share not found");
  return json({ ok: true });
});
