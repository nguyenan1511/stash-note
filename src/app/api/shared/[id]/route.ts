import { db } from "@/lib/server/db";
import { handler, HttpError, json, requireUser } from "@/lib/server/http";

/** One shared note, only if it is shared with the current user. */
export const GET = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const { id } = await params;
  const share = await db.itemShare.findFirst({
    where: { itemId: id, userId: u.id },
    select: {
      createdAt: true,
      owner: { select: { username: true } },
      item: { select: { id: true, type: true, label: true, content: true, section: true, updatedAt: true, project: { select: { name: true, icon: true } } } },
    },
  });
  if (!share) throw new HttpError(404, "This note isn't shared with you (or was unshared)");
  return json({ ...share.item, owner: share.owner.username, sharedAt: share.createdAt });
});
