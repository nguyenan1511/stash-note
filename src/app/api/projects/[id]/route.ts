import { db } from "@/lib/server/db";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { projectInput } from "@/lib/validation";

type Ctx = { params: Promise<{ id: string }> };

async function own(userId: string, id: string) {
  const p = await db.project.findFirst({ where: { id, userId } });
  if (!p) throw new HttpError(404, "Project not found");
  return p;
}

export const GET = handler(async (_req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  await own(u.id, id);
  const project = await db.project.findUnique({ where: { id }, include: { _count: { select: { vaultItems: true } } } });
  const items = await db.item.findMany({
    where: { projectId: id, userId: u.id },
    orderBy: [{ pinned: "desc" }, { position: "asc" }, { createdAt: "asc" }],
    include: { _count: { select: { shares: true } } },
  });
  return json({ ...project, items });
});

export const PATCH = handler(async (req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  await own(u.id, id);
  const data = await parse(req, projectInput.partial());
  return json(await db.project.update({ where: { id }, data }));
});

export const DELETE = handler(async (_req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  await own(u.id, id);
  const images = await db.item.findMany({ where: { projectId: id, type: "image" }, select: { content: true } });
  await db.$transaction([
    db.fileBlob.deleteMany({ where: { userId: u.id, id: { in: images.map((i) => i.content) } } }),
    db.project.delete({ where: { id } }),
  ]);
  return json({ ok: true });
});
