import { db } from "@/lib/server/db";
import { handler, json, requireUser } from "@/lib/server/http";

/** Notes other people shared with me (read-only). */
export const GET = handler(async () => {
  const u = await requireUser();
  const shares = await db.itemShare.findMany({
    where: { userId: u.id },
    orderBy: { createdAt: "desc" },
    select: {
      createdAt: true,
      owner: { select: { username: true } },
      item: { select: { id: true, type: true, label: true, content: true, section: true, updatedAt: true, project: { select: { name: true, icon: true } } } },
    },
  });
  return json(
    shares.map((s) => ({
      id: s.item.id,
      type: s.item.type,
      label: s.item.label,
      // list preview only — the full content is fetched when the note is opened
      preview: s.item.type === "image" ? "" : s.item.content.slice(0, 200),
      fileId: s.item.type === "image" ? s.item.content : null,
      section: s.item.section,
      updatedAt: s.item.updatedAt,
      sharedAt: s.createdAt,
      owner: s.owner.username,
      project: s.item.project,
    })),
  );
});
