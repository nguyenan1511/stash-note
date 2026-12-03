import { db } from "@/lib/server/db";
import { handler, HttpError, json, requireUser } from "@/lib/server/http";

export const DELETE = handler(async (_req: Request, { params }: { params: Promise<{ id: string; shareId: string }> }) => {
  const u = await requireUser();
  const { id, shareId } = await params;
  const res = await db.taskListShare.deleteMany({ where: { id: shareId, projectId: id, ownerId: u.id } });
  if (!res.count) throw new HttpError(404, "Share not found");
  return json({ ok: true });
});
