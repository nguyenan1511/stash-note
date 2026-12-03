import type { Prisma } from "@prisma/client";
import { db } from "@/lib/server/db";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { ownProject } from "@/lib/server/tasks";
import { importInput, type ImportResult } from "@/lib/task-import";
import { LIMITS, type TaskStatus } from "@/lib/tasks";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Bulk import from a spreadsheet. Rows with a "#" that already exists in this project update that task
 * (title, notes, status, priority; tags are merged); everything else becomes a new task at the bottom of its column.
 */
export const POST = handler(async (req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id: projectId } = await params;
  await ownProject(u.id, projectId);
  if (!rateLimit(`task-import:${u.id}`, 10, 60_000)) throw new HttpError(429, "Too many imports, try again in a minute");
  const { rows } = await parse(req, importInput);

  const ids = [...new Set(rows.map((r) => r.externalId).filter((x): x is string => !!x))];
  const [existing, bottoms] = await Promise.all([
    ids.length
      ? db.task.findMany({
          where: { projectId, externalId: { in: ids } },
          select: { id: true, userId: true, externalId: true, title: true, notes: true, status: true, priority: true, tags: true },
        })
      : [],
    db.task.groupBy({ by: ["status"], where: { projectId }, _max: { position: true } }),
  ]);
  const byExt = new Map(existing.map((t) => [t.externalId!, t]));
  const next: Record<string, number> = {};
  for (const b of bottoms) next[b.status] = (b._max.position ?? 0) + 1;
  const bottom = (s: TaskStatus) => (next[s] = (next[s] ?? 0) + 1);

  const now = new Date();
  const creates: Prisma.TaskCreateManyInput[] = [];
  const updates: ReturnType<typeof db.task.update>[] = [];
  let unchanged = 0;
  const seen = new Set<string>();

  for (const r of rows) {
    if (r.externalId) {
      if (seen.has(r.externalId)) continue;
      seen.add(r.externalId);
    }
    const old = r.externalId ? byExt.get(r.externalId) : undefined;
    if (old && old.userId === u.id) {
      const tags = [...new Set([...old.tags, ...r.tags])].slice(0, LIMITS.tags);
      const data: Record<string, unknown> = {};
      if (r.title !== old.title) data.title = r.title;
      if (r.notes !== old.notes) data.notes = r.notes;
      if (r.priority && r.priority !== old.priority) data.priority = r.priority;
      if (tags.length !== old.tags.length) data.tags = tags;
      if (r.status && r.status !== old.status) {
        data.status = r.status;
        data.position = bottom(r.status);
        data.completedAt = r.status === "done" ? now : null;
      }
      if (Object.keys(data).length) updates.push(db.task.update({ where: { id: old.id }, data }));
      else unchanged++;
      continue;
    }
    const status = r.status ?? "todo";
    creates.push({
      userId: u.id,
      projectId,
      externalId: r.externalId,
      title: r.title,
      notes: r.notes,
      status,
      priority: r.priority ?? "medium",
      tags: [...new Set(r.tags)],
      position: bottom(status),
      completedAt: status === "done" ? now : null,
    });
  }

  await db.$transaction([...(creates.length ? [db.task.createMany({ data: creates, skipDuplicates: true })] : []), ...updates]);
  return json({ created: creates.length, updated: updates.length, unchanged } satisfies ImportResult);
});
