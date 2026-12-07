import { db } from "@/lib/server/db";
import { handler, HttpError, json, requireUser } from "@/lib/server/http";

/** One shared task list, read-only — only if it is shared with me. The tasks are in the encrypted copy. */
export const GET = handler(async (_req: Request, { params }: { params: Promise<{ projectId: string }> }) => {
  const u = await requireUser();
  const { projectId } = await params;
  const share = await db.taskListShare.findFirst({
    where: { projectId, userId: u.id, NOT: { data: "" } },
    select: { data: true, wrapped: true, owner: { select: { username: true } } },
  });
  if (!share) throw new HttpError(404, "This task list isn't shared with you (or was unshared)");
  return json({ owner: share.owner.username, $share: { data: share.data, wrapped: share.wrapped } });
});
