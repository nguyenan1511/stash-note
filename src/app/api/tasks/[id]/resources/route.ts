import { db } from "@/lib/server/db";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { ownTask, serializeTask, taskInclude } from "@/lib/server/tasks";
import { LIMITS } from "@/lib/tasks";
import { resourceSealed } from "@/lib/server/sealed";

/** Attach a link, a note of the same project, or one of my uploaded files. Returns the updated task. */
export const POST = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const { id } = await params;
  const task = await ownTask(u.id, id);
  if (task.resources.length >= LIMITS.resources) throw new HttpError(400, `At most ${LIMITS.resources} resources per task`);
  const r = await parse(req, resourceSealed);
  const last = await db.taskResource.findFirst({ where: { taskId: id }, orderBy: { position: "desc" }, select: { position: true } });
  const position = (last?.position ?? 0) + 1;
  if (r.kind === "link") {
    await db.taskResource.create({ data: { taskId: id, kind: "link", url: r.url, label: r.label ?? "", position } });
  } else if (r.kind === "item") {
    const item = await db.item.findFirst({ where: { id: r.itemId, userId: u.id, projectId: task.projectId }, select: { id: true } });
    if (!item) throw new HttpError(400, "That note isn't in this project");
    const dup = await db.taskResource.findFirst({ where: { taskId: id, itemId: item.id }, select: { id: true } });
    if (!dup) await db.taskResource.create({ data: { taskId: id, kind: "item", itemId: item.id, position } });
  } else {
    const file = await db.fileBlob.findFirst({ where: { id: r.fileId, userId: u.id }, select: { id: true } });
    if (!file) throw new HttpError(400, "File not found");
    await db.taskResource.create({ data: { taskId: id, kind: "file", fileId: file.id, label: r.label, position } });
  }
  const t = await db.task.findUniqueOrThrow({ where: { id }, include: taskInclude() });
  return json(serializeTask(t), 201);
});
