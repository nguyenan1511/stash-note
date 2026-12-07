import { db } from "@/lib/server/db";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { ownTask } from "@/lib/server/tasks";
import { drawingSealed } from "@/lib/server/sealed";

type Ctx = { params: Promise<{ id: string }> };

const MAX_SCENE = 4_300_000; // encrypted (and compressed) scene; stays under the ~4.5 MB serverless body limit
const MAX_PREVIEW = 400_000;

// Both are encrypted in the owner's browser; the preview is an SVG thumbnail once decrypted.
const drawingInput = drawingSealed(MAX_SCENE, MAX_PREVIEW);

/** The task's sketch (owner only; people a task list is shared with get the preview in their copy). ?preview=1 skips the scene. */
export const GET = handler(async (req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  const previewOnly = new URL(req.url).searchParams.get("preview") === "1";
  const task = await db.task.findFirst({
    where: { id, userId: u.id },
    select: { drawing: { select: { data: !previewOnly, preview: true, updatedAt: true } } },
  });
  if (!task) throw new HttpError(404, "Task not found");
  return json(task.drawing ?? null);
});

export const PUT = handler(async (req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  await ownTask(u.id, id);
  if (!rateLimit(`drawing:${u.id}`, 120, 60_000)) throw new HttpError(429, "Saving too often, slow down");
  const { data, preview } = await parse(req, drawingInput);
  const d = await db.taskDrawing.upsert({
    where: { taskId: id },
    create: { taskId: id, data, preview, size: data.length },
    update: { data, preview, size: data.length },
    select: { updatedAt: true },
  });
  await db.task.update({ where: { id }, data: { updatedAt: new Date() } });
  return json({ updatedAt: d.updatedAt });
});

export const DELETE = handler(async (_req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  await ownTask(u.id, id);
  await db.taskDrawing.deleteMany({ where: { taskId: id } });
  return json({ ok: true });
});
