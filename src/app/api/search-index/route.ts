import { db } from "@/lib/server/db";
import { handler, json, requireUser } from "@/lib/server/http";

/**
 * Everything search looks through, encrypted. The server can't search ciphertext, so the browser downloads this,
 * decrypts it and searches locally (components/command-palette.tsx). Image notes have nothing to search.
 */
export const GET = handler(async () => {
  const u = await requireUser();
  const [projects, items, tasks] = await Promise.all([
    db.project.findMany({ where: { userId: u.id }, orderBy: { updatedAt: "desc" } }),
    db.item.findMany({
      where: { userId: u.id, type: { not: "image" } },
      select: { id: true, projectId: true, type: true, label: true, content: true, section: true, pinned: true, position: true, createdAt: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
      take: 5000,
    }),
    db.task.findMany({
      where: { userId: u.id },
      select: { id: true, projectId: true, title: true, tags: true, status: true, dueDate: true },
      orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
      take: 5000,
    }),
  ]);
  return json({ projects, items, tasks: tasks.map((t) => ({ ...t, dueDate: t.dueDate?.toISOString().slice(0, 10) ?? null })) });
});
