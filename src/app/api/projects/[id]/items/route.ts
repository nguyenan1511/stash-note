import { db } from "@/lib/server/db";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { checkItemContent, itemSealed } from "@/lib/server/sealed";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handler(async (req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  const project = await db.project.findFirst({ where: { id, userId: u.id } });
  if (!project) throw new HttpError(404, "Project not found");
  const data = await parse(req, itemSealed);
  checkItemContent(data.type, data.content);
  if (data.type === "image" && !(await db.fileBlob.findFirst({ where: { id: data.content, userId: u.id } })))
    throw new HttpError(400, "Image not found");
  const last = await db.item.findFirst({ where: { projectId: id }, orderBy: { position: "desc" } });
  const item = await db.item.create({
    data: { ...data, position: data.position ?? (last?.position ?? 0) + 1, projectId: id, userId: u.id },
  });
  await db.project.update({ where: { id }, data: { updatedAt: new Date() } });
  return json(item, 201);
});
