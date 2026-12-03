import { db } from "@/lib/server/db";
import { handler, HttpError, json, requireUser } from "@/lib/server/http";
import { serializeTask, taskInclude, taskOrder } from "@/lib/server/tasks";

/** One shared task list, read-only — only if it is shared with me. */
export const GET = handler(async (_req: Request, { params }: { params: Promise<{ projectId: string }> }) => {
  const u = await requireUser();
  const { projectId } = await params;
  const share = await db.taskListShare.findFirst({
    where: { projectId, userId: u.id },
    select: { owner: { select: { username: true } }, project: { select: { id: true, name: true, icon: true } } },
  });
  if (!share) throw new HttpError(404, "This task list isn't shared with you (or was unshared)");
  const tasks = await db.task.findMany({ where: { projectId }, include: taskInclude(u.id), orderBy: taskOrder });
  return json({ project: share.project, owner: share.owner.username, tasks: tasks.map((t) => serializeTask(t, true)) });
});
