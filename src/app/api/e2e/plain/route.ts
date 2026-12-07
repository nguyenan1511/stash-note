import { z } from "zod";
import { db } from "@/lib/server/db";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { isSealed, isSealedAny } from "@/lib/server/sealed";

// One-time move of data saved before end-to-end encryption (docs/e2e-encryption-plan.md, "Existing data").
// GET lists what is still stored as plain text; the owner's browser encrypts it and sends it back with POST, which
// only accepts ciphertext. Nothing else changes (not even "last edited").

const plain = (v: string | null | undefined) => !!v && !isSealedAny(v);
const BATCH = 200;
// Requests and responses are limited to ~4.5 MB on Vercel, and encrypting makes text ~35% larger: send at most this
// much plain text per round (one bigger row still goes alone).
const BUDGET = 1_500_000;

export const GET = handler(async () => {
  const u = await requireUser();
  const mine = { userId: u.id };
  const [projects, items, tasks, resources, drawings, commands, media, files, itemShares, listShares] = await Promise.all([
    db.project.findMany({ where: mine, select: { id: true, name: true, description: true } }),
    db.item.findMany({ where: mine, select: { id: true, type: true, section: true, label: true, content: true } }),
    db.task.findMany({ where: mine, select: { id: true, title: true, notes: true, tags: true } }),
    db.taskResource.findMany({ where: { task: mine }, select: { id: true, url: true, label: true } }),
    // sketches can be megabytes: one per round, found in the database rather than loaded
    db.taskDrawing.findMany({
      where: { task: mine, OR: [{ NOT: { data: { startsWith: "e1" } } }, { AND: [{ preview: { not: "" } }, { NOT: { preview: { startsWith: "e1" } } }] }] },
      select: { taskId: true, data: true, preview: true },
      take: 1,
    }),
    db.command.findMany({ where: mine, select: { id: true, name: true, command: true, note: true } }),
    db.savedMedia.findMany({ where: mine, select: { id: true, url: true } }),
    db.fileBlob.findMany({ where: { ...mine, key: null }, select: { id: true } }),
    db.itemShare.findMany({ where: { ownerId: u.id, data: "" }, select: { itemId: true, user: { select: { username: true, publicKey: true } } } }),
    db.taskListShare.findMany({ where: { ownerId: u.id, data: "" }, select: { projectId: true, user: { select: { username: true, publicKey: true } } } }),
  ]);
  let used = 0;
  const size = (r: object) => Object.values(r).reduce<number>((n, v) => n + (typeof v === "string" ? v.length : Array.isArray(v) ? v.join("").length : 0), 0);
  const pick = <T extends object>(rows: T[], test: (r: T) => boolean) => {
    const out: T[] = [];
    for (const r of rows) {
      if (out.length >= BATCH || !test(r)) continue;
      const n = size(r);
      if (used && used + n > BUDGET) break;
      used += n;
      out.push(r);
    }
    return out;
  };
  return json({
    // the sketch first: if it is large it goes alone
    drawings: pick(drawings, (r) => plain(r.data) || plain(r.preview)),
    projects: pick(projects, (r) => plain(r.name) || plain(r.description)),
    items: pick(items, (r) => plain(r.section) || plain(r.label) || (r.type !== "image" && plain(r.content))),
    tasks: pick(tasks, (r) => plain(r.title) || plain(r.notes) || r.tags.some(plain)),
    resources: pick(resources, (r) => plain(r.url) || plain(r.label)),
    commands: pick(commands, (r) => plain(r.name) || plain(r.command) || plain(r.note)),
    media: pick(media, (r) => plain(r.url)),
    files: files.slice(0, 20).map((f) => f.id),
    // shares made before encryption: rebuilt as encrypted copies once the recipient has signed in since (has a key)
    shares: [
      ...itemShares.filter((s) => s.user.publicKey).map((s) => ({ kind: "item" as const, id: s.itemId, username: s.user.username })),
      ...listShares.filter((s) => s.user.publicKey).map((s) => ({ kind: "tasks" as const, id: s.projectId, username: s.user.username })),
    ],
  });
});

const sealedOrEmpty = z.string().max(4_400_000).refine((s) => s === "" || isSealed(s), "Must be encrypted");
const sealedBigOrEmpty = z.string().max(4_400_000).refine((s) => s === "" || isSealedAny(s), "Must be encrypted");
const row = <T extends z.ZodRawShape>(shape: T) => z.array(z.object({ id: z.string().min(1).max(40), ...shape })).max(BATCH);
const body = z.object({
  projects: row({ name: sealedOrEmpty, description: sealedOrEmpty }).optional(),
  items: row({ section: sealedOrEmpty, label: sealedOrEmpty, content: sealedOrEmpty.optional() }).optional(),
  tasks: row({ title: sealedOrEmpty, notes: sealedOrEmpty, tags: z.array(sealedOrEmpty).max(10) }).optional(),
  resources: row({ url: sealedOrEmpty, label: sealedOrEmpty }).optional(),
  drawings: row({ data: sealedBigOrEmpty, preview: sealedOrEmpty }).optional(),
  commands: row({ name: sealedOrEmpty, command: sealedOrEmpty, note: sealedOrEmpty }).optional(),
  media: row({ url: sealedOrEmpty }).optional(),
});

export const POST = handler(async (req: Request) => {
  const u = await requireUser();
  const b = await parse(req, body);
  const mine = { userId: u.id };
  const ids = (rows?: { id: string }[]) => (rows ?? []).map((r) => r.id);

  // only rows of this user; keep updatedAt as it was
  const [projects, items, tasks, resources, drawings, commands, media] = await Promise.all([
    db.project.findMany({ where: { ...mine, id: { in: ids(b.projects) } }, select: { id: true, updatedAt: true } }),
    db.item.findMany({ where: { ...mine, id: { in: ids(b.items) } }, select: { id: true, type: true, updatedAt: true } }),
    db.task.findMany({ where: { ...mine, id: { in: ids(b.tasks) } }, select: { id: true, updatedAt: true } }),
    db.taskResource.findMany({ where: { task: mine, id: { in: ids(b.resources) } }, select: { id: true } }),
    db.taskDrawing.findMany({ where: { task: mine, taskId: { in: ids(b.drawings) } }, select: { taskId: true, updatedAt: true } }),
    db.command.findMany({ where: { ...mine, id: { in: ids(b.commands) } }, select: { id: true } }),
    db.savedMedia.findMany({ where: { ...mine, id: { in: ids(b.media) } }, select: { id: true } }),
  ]);
  const at = new Map([...projects, ...items, ...tasks].map((r) => [r.id, r.updatedAt]));
  const itemType = new Map(items.map((i) => [i.id, i.type]));
  const drawnAt = new Map(drawings.map((d) => [d.taskId, d.updatedAt]));
  const ok = (set: { id?: string; taskId?: string }[]) => new Set(set.map((r) => r.id ?? r.taskId));
  const okP = ok(projects), okI = ok(items), okT = ok(tasks), okR = ok(resources), okD = ok(drawings), okC = ok(commands), okM = ok(media);
  if (
    ids(b.projects).some((x) => !okP.has(x)) || ids(b.items).some((x) => !okI.has(x)) || ids(b.tasks).some((x) => !okT.has(x)) ||
    ids(b.resources).some((x) => !okR.has(x)) || ids(b.drawings).some((x) => !okD.has(x)) || ids(b.commands).some((x) => !okC.has(x)) ||
    ids(b.media).some((x) => !okM.has(x))
  )
    throw new HttpError(404, "Not found");

  await db.$transaction([
    ...(b.projects ?? []).map(({ id, ...d }) => db.project.update({ where: { id }, data: { ...d, updatedAt: at.get(id) } })),
    ...(b.items ?? []).map(({ id, content, ...d }) =>
      db.item.update({ where: { id }, data: { ...d, ...(itemType.get(id) !== "image" && content !== undefined ? { content } : {}), updatedAt: at.get(id) } }),
    ),
    ...(b.tasks ?? []).map(({ id, ...d }) => db.task.update({ where: { id }, data: { ...d, updatedAt: at.get(id) } })),
    ...(b.resources ?? []).map(({ id, ...d }) => db.taskResource.update({ where: { id }, data: d })),
    ...(b.drawings ?? []).map(({ id, ...d }) => db.taskDrawing.update({ where: { taskId: id }, data: { ...d, updatedAt: drawnAt.get(id) } })),
    ...(b.commands ?? []).map(({ id, ...d }) => db.command.update({ where: { id }, data: d })),
    ...(b.media ?? []).map(({ id, ...d }) => db.savedMedia.update({ where: { id }, data: d })),
  ]);
  return json({ ok: true });
});
