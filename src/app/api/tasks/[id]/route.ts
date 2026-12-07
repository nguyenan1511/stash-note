import { db } from "@/lib/server/db";
import { handler, json, parse, requireUser } from "@/lib/server/http";
import { fromYmd, ownTask, serializeTask, taskInclude } from "@/lib/server/tasks";
import { taskSealed } from "@/lib/server/sealed";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handler(async (req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  const cur = await ownTask(u.id, id);
  const data = await parse(req, taskSealed.partial());
  const t = await db.task.update({
    where: { id },
    data: {
      ...data,
      tags: data.tags ? [...new Set(data.tags)] : undefined,
      dueDate: fromYmd(data.dueDate),
      // completedAt follows status: set when it becomes done, cleared when reopened
      completedAt: data.status === undefined || data.status === cur.status ? undefined : data.status === "done" ? new Date() : null,
    },
    include: taskInclude(),
  });
  return json(serializeTask(t));
});

export const DELETE = handler(async (_req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  await ownTask(u.id, id);
  // Files uploaded for this task go with it (they are only attached here).
  const files = await db.taskResource.findMany({ where: { taskId: id, kind: "file", fileId: { not: null } }, select: { fileId: true } });
  await db.$transaction([
    db.task.delete({ where: { id } }),
    db.fileBlob.deleteMany({ where: { userId: u.id, id: { in: files.map((f) => f.fileId!) } } }),
  ]);
  return json({ ok: true });
});
