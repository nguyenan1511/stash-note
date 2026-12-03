import { db } from "@/lib/server/db";
import { handler, json, requireUser } from "@/lib/server/http";

/** Task lists other people shared with me. */
export const GET = handler(async () => {
  const u = await requireUser();
  const shares = await db.taskListShare.findMany({
    where: { userId: u.id },
    orderBy: { createdAt: "desc" },
    select: {
      createdAt: true,
      owner: { select: { username: true } },
      project: { select: { id: true, name: true, icon: true, _count: { select: { tasks: { where: { status: { not: "done" } } } } } } },
    },
  });
  return json(shares.map((s) => ({ projectId: s.project.id, name: s.project.name, icon: s.project.icon, owner: s.owner.username, open: s.project._count.tasks, sharedAt: s.createdAt })));
});
