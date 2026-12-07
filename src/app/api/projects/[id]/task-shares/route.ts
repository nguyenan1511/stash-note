import { shareSealed } from "@/lib/server/sealed";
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
    db.taskListShare.findMany({ where: { projectId: id }, orderBy: { createdAt: "asc" }, select: { id: true, createdAt: true, ownerKey: true, user: { select: { username: true } } } }),
    db.itemShare.findMany({ where: { ownerId: u.id }, orderBy: { createdAt: "desc" }, take: 30, select: { user: { select: { username: true } } } }),
  ]);
  return json({
    // ownerKey: the share key encrypted with my content key — my browser uses it to refresh the copy
    shares: shares.map((s) => ({ id: s.id, username: s.user.username, createdAt: s.createdAt, ownerKey: s.ownerKey })),
    recent: [...new Set(recent.map((r) => r.user.username))].slice(0, 8),
  });
});

/** Share the whole task list read-only with a user (by username or email). */
export const POST = handler(async (req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  await ownProject(u.id, id);
  if (!rateLimit(`share:${u.id}`, 30, 60_000)) throw new HttpError(429, "Too many shares, slow down");
  const { username, data, wrapped, ownerKey } = await parse(req, shareSealed);
  const target = await db.user.findFirst({ where: { OR: [{ username }, { email: username }] }, select: { id: true, username: true, publicKey: true } });
  if (!target) throw new HttpError(404, `No user called “${username}”`);
  if (!target.publicKey) throw new HttpError(400, `${target.username} needs to sign in to Stash once more before you can share with them`);
  if (target.id === u.id) throw new HttpError(400, "That's you — you already have these tasks");
  const s = await db.taskListShare.upsert({
    where: { projectId_userId: { projectId: id, userId: target.id } },
    create: { projectId: id, ownerId: u.id, userId: target.id, data, wrapped, ownerKey },
    update: { data, wrapped, ownerKey },
    select: { id: true, createdAt: true },
  });
  return json({ id: s.id, username: target.username, createdAt: s.createdAt }, 201);
});
