import { db } from "@/lib/server/db";
import { checkLogo, handler, json, parse, requireUser } from "@/lib/server/http";
import { projectSealed } from "@/lib/server/sealed";

export const GET = handler(async () => {
  const u = await requireUser();
  const projects = await db.project.findMany({
    where: { userId: u.id },
    orderBy: [{ pinned: "desc" }, { updatedAt: "desc" }],
    include: { _count: { select: { items: true, vaultItems: true } } },
  });
  return json(projects);
});

export const POST = handler(async (req: Request) => {
  const u = await requireUser();
  const data = await parse(req, projectSealed);
  await checkLogo(u.id, data.icon);
  // no colour given → "default" (no tint), not the column's old "indigo" default
  const project = await db.project.create({ data: { ...data, color: data.color ?? "default", userId: u.id } });
  return json(project, 201);
});
