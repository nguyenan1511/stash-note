import { db } from "@/lib/server/db";
import { handler, HttpError, json, requireUser } from "@/lib/server/http";

/** One shared note, only if it is shared with the current user (an encrypted copy, see /api/shared). */
export const GET = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const { id } = await params;
  const share = await db.itemShare.findFirst({
    where: { itemId: id, userId: u.id, NOT: { data: "" } },
    select: { createdAt: true, data: true, wrapped: true, owner: { select: { username: true } }, item: { select: { id: true, type: true, updatedAt: true } } },
  });
  if (!share) throw new HttpError(404, "This note isn't shared with you (or was unshared)");
  return json({ ...share.item, owner: share.owner.username, sharedAt: share.createdAt, $share: { data: share.data, wrapped: share.wrapped } });
});
