import { db } from "@/lib/server/db";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { commandSealedPatch } from "@/lib/server/sealed";

type Ctx = { params: Promise<{ id: string }> };

async function own(userId: string, id: string) {
  if (!(await db.command.findFirst({ where: { id, userId }, select: { id: true } }))) throw new HttpError(404, "Not found");
}

export const PATCH = handler(async (req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  await own(u.id, id);
  const { copied, ...data } = await parse(req, commandSealedPatch);
  return json(await db.command.update({ where: { id }, data: { ...data, ...(copied ? { copiedAt: new Date() } : {}) } }));
});

export const DELETE = handler(async (_req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  await own(u.id, id);
  await db.command.delete({ where: { id } });
  return json({ ok: true });
});
