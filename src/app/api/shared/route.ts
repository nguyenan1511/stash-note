import { db } from "@/lib/server/db";
import { handler, json, requireUser } from "@/lib/server/http";

/**
 * Notes other people shared with me (read-only). The note itself is in `$share`: a copy encrypted for me by the
 * owner's browser, which mine opens with my private key (lib/e2e.ts). The server can't read it.
 */
export const GET = handler(async () => {
  const u = await requireUser();
  const shares = await db.itemShare.findMany({
    where: { userId: u.id, NOT: { data: "" } },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true, data: true, wrapped: true, owner: { select: { username: true } }, item: { select: { id: true, type: true, updatedAt: true } } },
  });
  return json(
    shares.map((s) => ({
      id: s.item.id,
      type: s.item.type,
      updatedAt: s.item.updatedAt,
      sharedAt: s.createdAt,
      owner: s.owner.username,
      $share: { data: s.data, wrapped: s.wrapped },
    })),
  );
});
