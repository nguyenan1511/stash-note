import { db } from "@/lib/server/db";
import { handler, json, requireUser } from "@/lib/server/http";

export const GET = handler(async () => {
  const u = await requireUser();
  const g = await db.savedMedia.groupBy({ by: ["watched"], where: { userId: u.id }, _count: { _all: true } });
  const n = (w: boolean) => g.find((x) => x.watched === w)?._count._all ?? 0;
  return json({ todo: n(false), done: n(true) });
});
