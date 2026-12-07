import { db } from "@/lib/server/db";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { checkItemContent, itemSealed } from "@/lib/server/sealed";

type Ctx = { params: Promise<{ id: string }> };

async function own(userId: string, id: string) {
  const item = await db.item.findFirst({ where: { id, userId } });
  if (!item) throw new HttpError(404, "Item not found");
  return item;
}

/** One note with its project's name and icon (the owner's browser builds shared copies from it). */
export const GET = handler(async (_req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  const item = await db.item.findFirst({ where: { id, userId: u.id }, include: { project: { select: { name: true, icon: true } } } });
  if (!item) throw new HttpError(404, "Item not found");
  const { project, ...rest } = item;
  return json({ item: rest, project });
});

export const PATCH = handler(async (req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  const item = await own(u.id, id);
  const data = await parse(req, itemSealed.partial());
  // Notes can switch between text / link / code; images can't change type and their blob is immutable.
  if (data.type && (data.type === "image" || item.type === "image")) delete data.type;
  if (item.type === "image") delete data.content;
  checkItemContent(data.type ?? item.type, data.content);
  const updated = await db.item.update({ where: { id }, data });
  await db.project.update({ where: { id: item.projectId }, data: { updatedAt: new Date() } });
  return json(updated);
});

export const DELETE = handler(async (_req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  const item = await own(u.id, id);
  await db.item.delete({ where: { id } });
  if (item.type === "image") await db.fileBlob.deleteMany({ where: { id: item.content, userId: u.id } });
  return json({ ok: true });
});
