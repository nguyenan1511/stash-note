import { z } from "zod";
import { db } from "@/lib/server/db";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { ownProject } from "@/lib/server/tasks";

type Ctx = { params: Promise<{ id: string }> };

/** Who can view this project's task list. */
export const GET = handler(async (_req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  await ownProject(u.id, id);
  const [shares, recent] = await Promise.all([
    db.taskListShare.findMany({ where: { projectId: id }, orderBy: { createdAt: "asc" }, select: { id: true, createdAt: true, user: { select: { username: true } } } }),
    db.itemShare.findMany({ where: { ownerId: u.id }, orderBy: { createdAt: "desc" }, take: 30, select: { user: { select: { username: true } } } }),
  ]);
  return json({
    shares: shares.map((s) => ({ id: s.id, username: s.user.username, createdAt: s.createdAt })),
    recent: [...new Set(recent.map((r) => r.user.username))].slice(0, 8),
  });
});

/** Share the whole task list read-only with a user (by username or email). */
export const POST = handler(async (req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  await ownProject(u.id, id);
  if (!rateLimit(`share:${u.id}`, 30, 60_000)) throw new HttpError(429, "Too many shares, slow down");
  const { username } = await parse(req, z.object({ username: z.string().trim().toLowerCase().min(1).max(254) }));
  const target = await db.user.findFirst({ where: { OR: [{ username }, { email: username }] }, select: { id: true, username: true } });
  if (!target) throw new HttpError(404, `No user called “${username}”`);
  if (target.id === u.id) throw new HttpError(400, "That's you — you already have these tasks");
  const s = await db.taskListShare.upsert({
    where: { projectId_userId: { projectId: id, userId: target.id } },
    create: { projectId: id, ownerId: u.id, userId: target.id },
    update: {},
    select: { id: true, createdAt: true },
  });
  return json({ id: s.id, username: target.username, createdAt: s.createdAt }, 201);
});
