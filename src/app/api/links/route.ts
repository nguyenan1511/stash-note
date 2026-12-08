import { db } from "@/lib/server/db";
import { handler, json, requireUser } from "@/lib/server/http";

/** Every link note across the user's projects, newest first, with its project (Links page in the sidebar). */
export const GET = handler(async () => {
  const u = await requireUser();
  const items = await db.item.findMany({
    where: { userId: u.id, type: "link" },
    include: { project: { select: { id: true, name: true, icon: true, color: true } } },
    orderBy: { updatedAt: "desc" },
    take: 5000,
  });
  return json(items);
});
