import { db } from "@/lib/server/db";
import { handler, json, requireUser } from "@/lib/server/http";

/** Task lists other people shared with me — each an encrypted copy (see /api/shared). */
export const GET = handler(async () => {
  const u = await requireUser();
  const shares = await db.taskListShare.findMany({
    where: { userId: u.id, NOT: { data: "" } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true, data: true, wrapped: true, projectId: true, owner: { select: { username: true } } },
  });
  return json(shares.map((s) => ({ projectId: s.projectId, owner: s.owner.username, sharedAt: s.createdAt, $share: { data: s.data, wrapped: s.wrapped } })));
});
