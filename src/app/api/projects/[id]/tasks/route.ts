import { db } from "@/lib/server/db";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { fromYmd, ownProject, serializeTask, taskInclude, taskOrder } from "@/lib/server/tasks";
import { taskSealed } from "@/lib/server/sealed";

type Ctx = { params: Promise<{ id: string }> };

/** All tasks of one of my projects. */
export const GET = handler(async (_req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  await ownProject(u.id, id);
  const [tasks, shares] = await Promise.all([
    db.task.findMany({ where: { projectId: id, userId: u.id }, include: taskInclude(), orderBy: taskOrder }),
    db.taskListShare.count({ where: { projectId: id } }),
  ]);
  return json({ tasks: tasks.map((t) => serializeTask(t)), shareCount: shares });
});

export const POST = handler(async (req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  await ownProject(u.id, id);
  if (!rateLimit(`task:${u.id}`, 120, 60_000)) throw new HttpError(429, "Too many tasks at once, slow down");
  const data = await parse(req, taskSealed);
  // New tasks go to the top of their group.
  const first = await db.task.findFirst({ where: { projectId: id }, orderBy: { position: "asc" }, select: { position: true } });
  const t = await db.task.create({
    data: {
      userId: u.id,
      projectId: id,
      title: data.title,
      status: data.status ?? "todo",
      priority: data.priority ?? "medium",
      dueDate: fromYmd(data.dueDate) ?? null,
      notes: data.notes ?? "",
      tags: [...new Set(data.tags ?? [])],
      position: data.position ?? (first ? first.position - 1 : 0),
      completedAt: data.status === "done" ? new Date() : null,
    },
    include: taskInclude(),
  });
  return json(serializeTask(t), 201);
});
