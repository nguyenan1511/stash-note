import { db } from "@/lib/server/db";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { LIMITS } from "@/lib/commands";
import { commandSealed } from "@/lib/server/sealed";

// Names are encrypted, so the browser sorts the list (lib/e2e.ts).
export const GET = handler(async () => {
  const u = await requireUser();
  return json(await db.command.findMany({ where: { userId: u.id }, orderBy: { createdAt: "asc" } }));
});

export const POST = handler(async (req: Request) => {
  const u = await requireUser();
  const body = await parse(req, commandSealed);
  if ((await db.command.count({ where: { userId: u.id } })) >= LIMITS.perUser) throw new HttpError(400, `You can save up to ${LIMITS.perUser} commands`);
  return json(await db.command.create({ data: { ...body, userId: u.id } }), 201);
});
