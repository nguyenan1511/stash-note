import { db } from "@/lib/server/db";
import { checkLogo, handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { projectSealed } from "@/lib/server/sealed";

type Ctx = { params: Promise<{ id: string }> };

async function own(userId: string, id: string) {
  const p = await db.project.findFirst({ where: { id, userId } });
  if (!p) throw new HttpError(404, "Project not found");
  return p;
}

/** Delete a logo file once nothing points at it (it could also be an image note or attachment if set by hand). */
async function dropUnusedLogo(userId: string, fileId: string) {
  const [projects, items, resources] = await Promise.all([
    db.project.count({ where: { userId, icon: "img:" + fileId } }),
    db.item.count({ where: { userId, type: "image", content: fileId } }),
    db.taskResource.count({ where: { fileId } }),
  ]);
  if (!projects && !items && !resources) await db.fileBlob.deleteMany({ where: { id: fileId, userId } }).catch(() => {});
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
  const before = await own(u.id, id);
  const data = await parse(req, projectSealed.partial());
  await checkLogo(u.id, data.icon);
  const project = await db.project.update({ where: { id }, data });
  // A replaced or removed logo file is no longer used anywhere.
  const oldLogo = before.icon.startsWith("img:") && data.icon !== undefined && data.icon !== before.icon ? before.icon.slice(4) : null;
  if (oldLogo) await dropUnusedLogo(u.id, oldLogo);
  return json(project);
});

export const DELETE = handler(async (_req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  const project = await own(u.id, id);
  const images = await db.item.findMany({ where: { projectId: id, type: "image" }, select: { content: true } });
  const files = images.map((i) => i.content);
  await db.$transaction([
    db.fileBlob.deleteMany({ where: { userId: u.id, id: { in: files } } }),
    db.project.delete({ where: { id } }),
  ]);
  if (project.icon.startsWith("img:")) await dropUnusedLogo(u.id, project.icon.slice(4));
  return json({ ok: true });
});
