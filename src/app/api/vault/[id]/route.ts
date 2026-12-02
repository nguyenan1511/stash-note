import { db } from "@/lib/server/db";
import { checkProject, handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { vaultInput } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

async function own(userId: string, id: string) {
  if (!(await db.vaultItem.findFirst({ where: { id, userId } }))) throw new HttpError(404, "Not found");
}

export const PATCH = handler(async (req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  await own(u.id, id);
  const body = await parse(req, vaultInput.partial());
  await checkProject(u.id, body.projectId);
  return json(await db.vaultItem.update({ where: { id }, data: body }));
});

export const DELETE = handler(async (_req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  await own(u.id, id);
  await db.vaultItem.delete({ where: { id } });
  return json({ ok: true });
});
