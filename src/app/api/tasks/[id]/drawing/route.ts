import { z } from "zod";
import { db } from "@/lib/server/db";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { ownTask } from "@/lib/server/tasks";

type Ctx = { params: Promise<{ id: string }> };

const MAX_SCENE = 3_500_000; // stays under the ~4.5 MB serverless body limit
const MAX_PREVIEW = 400_000;

const drawingInput = z.object({
  data: z
    .string()
    .max(MAX_SCENE, "Drawing is too large (embedded images make it heavy) — try removing some")
    .refine((s) => {
      try {
        const v = JSON.parse(s);
        return Array.isArray(v?.elements);
      } catch {
        return false;
      }
    }, "Not an Excalidraw scene"),
  // Rendered by the owner's browser; only ever displayed through <img src="data:image/svg+xml…"> (scripts can't run there).
  preview: z.string().max(MAX_PREVIEW).refine((s) => s === "" || s.trimStart().startsWith("<svg"), "Preview must be SVG"),
});

/** The task's sketch — for the owner, or for someone the task list is shared with. */
export const GET = handler(async (_req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  const task = await db.task.findFirst({
    where: { id, OR: [{ userId: u.id }, { project: { taskShares: { some: { userId: u.id } } } }] },
    select: { drawing: { select: { data: true, preview: true, updatedAt: true } } },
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
