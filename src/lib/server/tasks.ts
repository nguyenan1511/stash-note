import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { HttpError } from "./http";
import type { Task, TaskPriority, TaskResource, TaskStatus } from "@/lib/tasks";

/** Prisma include for a task with its resources. `viewerId` = a shared (read-only) viewer. */
export const taskInclude = (viewerId?: string) =>
  ({
    resources: {
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      include: {
        item: {
          select: {
            id: true,
            type: true,
            label: true,
            content: true,
            ...(viewerId ? { shares: { where: { userId: viewerId }, select: { id: true } } } : {}),
          },
        },
        file: { select: { mime: true, size: true } },
      },
    },
    drawing: { select: { updatedAt: true } },
  }) satisfies Prisma.TaskInclude;

type Row = Prisma.TaskGetPayload<{ include: ReturnType<typeof taskInclude> }> & { project?: { id: string; name: string; icon: string } };

export const toYmd = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
export const fromYmd = (s: string | null | undefined) => (s ? new Date(s + "T00:00:00Z") : s === null ? null : undefined);

/** JSON shape sent to the owner. (People a task list is shared with get an encrypted copy instead.) */
export function serializeTask(t: Row): Task {
  return {
    id: t.id,
    projectId: t.projectId,
    title: t.title,
    status: t.status as TaskStatus,
    priority: t.priority as TaskPriority,
    dueDate: toYmd(t.dueDate),
    notes: t.notes,
    tags: t.tags,
    position: t.position,
    completedAt: t.completedAt?.toISOString() ?? null,
    drawingAt: t.drawing?.updatedAt.toISOString() ?? null,
    externalId: t.externalId,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
    project: t.project,
    resources: t.resources.map((r): TaskResource => {
      const base = { id: r.id, kind: r.kind as TaskResource["kind"], url: r.url, label: r.label, itemId: r.itemId, fileId: r.fileId, file: r.file };
      if (r.kind !== "item" || !r.item) return base;
      // label and content are ciphertext: the browser works out the note's title (see share-sync / task-detail)
      return { ...base, item: { id: r.item.id, type: r.item.type, label: r.item.label, content: r.item.content } };
    }),
  };
}

export async function ownTask(userId: string, id: string) {
  const t = await db.task.findFirst({ where: { id, userId }, select: { id: true, projectId: true, status: true, resources: { select: { id: true } } } });
  if (!t) throw new HttpError(404, "Task not found");
  return t;
}

export async function ownProject(userId: string, id: string) {
  const p = await db.project.findFirst({ where: { id, userId }, select: { id: true, name: true, icon: true } });
  if (!p) throw new HttpError(404, "Project not found");
  return p;
}

/** Order: by position, then oldest first. */
export const taskOrder = [{ position: "asc" }, { createdAt: "asc" }] satisfies Prisma.TaskOrderByWithRelationInput[];
