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

const firstLine = (s: string) => s.replace(/^:::[^\n]*\n?/gm, "").replace(/```[\w+#.-]*\n?/g, "").trim().split("\n")[0]?.slice(0, 80) ?? "";

export const toYmd = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
export const fromYmd = (s: string | null | undefined) => (s ? new Date(s + "T00:00:00Z") : s === null ? null : undefined);

/** JSON shape sent to clients. Viewers only see notes that are also shared with them. */
export function serializeTask(t: Row, viewer = false): Task {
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
      const title = r.item.label || (r.item.type === "image" ? "Image" : firstLine(r.item.content)) || "Untitled";
      if (!viewer) return { ...base, item: { id: r.item.id, type: r.item.type, label: r.item.label, content: r.item.content }, itemTitle: title };
      const shared = "shares" in r.item && Array.isArray(r.item.shares) && r.item.shares.length > 0;
      return shared
        ? { ...base, item: { id: r.item.id, type: r.item.type, label: r.item.label, content: r.item.type === "image" ? "" : r.item.content }, itemTitle: title }
        : { ...base, item: null, itemTitle: title, locked: true };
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
