import { db } from "@/lib/server/db";
import { handler, HttpError, json, requireUser } from "@/lib/server/http";
import { ownTask, serializeTask, taskInclude } from "@/lib/server/tasks";

/** Remove a resource. An uploaded file is deleted with it; linked notes are left alone. */
export const DELETE = handler(async (_req: Request, { params }: { params: Promise<{ id: string; rid: string }> }) => {
  const u = await requireUser();
  const { id, rid } = await params;
  await ownTask(u.id, id);
  const r = await db.taskResource.findFirst({ where: { id: rid, taskId: id } });
  if (!r) throw new HttpError(404, "Resource not found");
  if (r.kind === "file" && r.fileId) await db.fileBlob.deleteMany({ where: { id: r.fileId, userId: u.id } }); // cascades the resource
  else await db.taskResource.delete({ where: { id: rid } });
  const t = await db.task.findUniqueOrThrow({ where: { id }, include: taskInclude() });
  return json(serializeTask(t));
});
