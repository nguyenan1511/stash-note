import { z } from "zod";
import { db } from "@/lib/server/db";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";

type Ctx = { params: Promise<{ id: string }> };

async function own(userId: string, id: string) {
  if (!(await db.savedMedia.findFirst({ where: { id, userId }, select: { id: true } }))) throw new HttpError(404, "Not found");
}

export const PATCH = handler(async (req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  await own(u.id, id);
  // top: a link pasted again moves back to the top of To watch
  const { watched, top } = await parse(req, z.object({ watched: z.boolean().optional(), top: z.literal(true).optional() }));
  const data = { ...(watched !== undefined ? { watched } : {}), ...(top ? { watched: false, createdAt: new Date() } : {}) };
  return json(await db.savedMedia.update({ where: { id }, data, select: { id: true, url: true, watched: true, createdAt: true } }));
});

export const DELETE = handler(async (_req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  await own(u.id, id);
  await db.savedMedia.delete({ where: { id } });
  return json({ ok: true });
});
