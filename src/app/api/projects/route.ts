import { db } from "@/lib/server/db";
import { checkLogo, handler, json, parse, requireUser } from "@/lib/server/http";
import { projectInput } from "@/lib/validation";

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
  const data = await parse(req, projectInput);
  await checkLogo(u.id, data.icon);
  const project = await db.project.create({ data: { ...data, userId: u.id } });
  return json(project, 201);
});
