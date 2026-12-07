import { db } from "@/lib/server/db";
import { handler, json, requireUser } from "@/lib/server/http";
import { serializeTask, taskInclude, taskOrder } from "@/lib/server/tasks";

/** My tasks across every project: all open ones + those finished in the last 14 days (the board's Done column). */
export const GET = handler(async () => {
  const u = await requireUser();
  const tasks = await db.task.findMany({
    where: { userId: u.id, OR: [{ status: { not: "done" } }, { completedAt: { gte: new Date(Date.now() - 14 * 86_400_000) } }] },
    include: { ...taskInclude(), project: { select: { id: true, name: true, icon: true, color: true } } },
    orderBy: taskOrder,
  });
  return json(tasks.map((t) => serializeTask(t)));
});
