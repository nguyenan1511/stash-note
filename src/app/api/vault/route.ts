import { db } from "@/lib/server/db";
import { checkProject, handler, json, parse, requireUser } from "@/lib/server/http";
import { vaultInput } from "@/lib/validation";

export const GET = handler(async () => {
  const u = await requireUser();
  return json(
    await db.vaultItem.findMany({
      where: { userId: u.id },
      orderBy: { updatedAt: "desc" },
      select: { id: true, data: true, projectId: true, updatedAt: true },
    }),
  );
});

export const POST = handler(async (req: Request) => {
  const u = await requireUser();
  const body = await parse(req, vaultInput);
  await checkProject(u.id, body.projectId);
  return json(await db.vaultItem.create({ data: { ...body, userId: u.id } }), 201);
});
