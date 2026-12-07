import type { Prisma } from "@prisma/client";
import { db } from "@/lib/server/db";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { importSealed } from "@/lib/server/sealed";
import { ownProject } from "@/lib/server/tasks";
import type { ImportResult } from "@/lib/task-import";
import type { TaskStatus } from "@/lib/tasks";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Bulk import from a spreadsheet. Titles, notes and tags are encrypted, so the browser compares the sheet with the
 * existing tasks (matched by "#") and sends only rows that change: a row with `id` updates that task, the rest are new
 * and go to the bottom of their column. A changed status also moves the task to the bottom of its new column.
 */
export const POST = handler(async (req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id: projectId } = await params;
  await ownProject(u.id, projectId);
  if (!rateLimit(`task-import:${u.id}`, 10, 60_000)) throw new HttpError(429, "Too many imports, try again in a minute");
  const { rows } = await parse(req, importSealed);

  const ids = rows.map((r) => r.id).filter((x): x is string => !!x);
  const [existing, bottoms] = await Promise.all([
    ids.length ? db.task.findMany({ where: { projectId, userId: u.id, id: { in: ids } }, select: { id: true, status: true } }) : [],
    db.task.groupBy({ by: ["status"], where: { projectId }, _max: { position: true } }),
  ]);
  const byId = new Map(existing.map((t) => [t.id, t]));
  const next: Record<string, number> = {};
  for (const b of bottoms) next[b.status] = (b._max.position ?? 0) + 1;
  const bottom = (s: TaskStatus) => (next[s] = (next[s] ?? 0) + 1);

  const now = new Date();
  const creates: Prisma.TaskCreateManyInput[] = [];
  const updates: ReturnType<typeof db.task.update>[] = [];

  for (const r of rows) {
    if (r.id) {
      const old = byId.get(r.id);
      if (!old) throw new HttpError(400, "A task in this import no longer exists — open the import again");
      const data: Prisma.TaskUpdateInput = { title: r.title, notes: r.notes, tags: r.tags };
      if (r.priority) data.priority = r.priority;
      if (r.status && r.status !== old.status) {
        data.status = r.status;
        data.position = bottom(r.status);
        data.completedAt = r.status === "done" ? now : null;
      }
      updates.push(db.task.update({ where: { id: r.id }, data }));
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
      tags: r.tags,
      position: bottom(status),
      completedAt: status === "done" ? now : null,
    });
  }

  await db.$transaction([...(creates.length ? [db.task.createMany({ data: creates, skipDuplicates: true })] : []), ...updates]);
  return json({ created: creates.length, updated: updates.length, unchanged: 0 } satisfies ImportResult);
});
