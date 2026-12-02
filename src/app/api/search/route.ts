import { db } from "@/lib/server/db";
import { handler, json, requireUser } from "@/lib/server/http";

export const GET = handler(async (req: Request) => {
  const u = await requireUser();
  const q = new URL(req.url).searchParams.get("q")?.trim().slice(0, 100) ?? "";
  if (!q) return json({ projects: [], items: [] });
  const [projects, items] = await Promise.all([
    db.project.findMany({
      where: { userId: u.id, OR: [{ name: { contains: q, mode: "insensitive" } }, { description: { contains: q, mode: "insensitive" } }] },
      take: 8,
    }),
    db.item.findMany({
      where: {
        userId: u.id,
        type: { not: "image" },
        OR: [{ label: { contains: q, mode: "insensitive" } }, { content: { contains: q, mode: "insensitive" } }, { section: { contains: q, mode: "insensitive" } }],
      },
      include: { project: { select: { id: true, name: true, icon: true } } },
      take: 20,
      orderBy: { updatedAt: "desc" },
    }),
  ]);
  return json({ projects, items });
});
