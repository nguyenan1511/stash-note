import { db } from "@/lib/server/db";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { commandImport, LIMITS, planImport, type ImportCounts } from "@/lib/commands";

/** Bulk save from pasted text: same command → unchanged, same kind + name → updated (new session id), else created. */
export const POST = handler(async (req: Request) => {
  const u = await requireUser();
  if (!rateLimit(`command-import:${u.id}`, 20, 60_000)) throw new HttpError(429, "Too many imports, try again in a minute");
  const { rows } = await parse(req, commandImport);
  const existing = await db.command.findMany({ where: { userId: u.id }, select: { id: true, kind: true, name: true, command: true, note: true } });
  const plan = planImport(rows, existing as Parameters<typeof planImport>[1]);
  const creates = plan.filter((p) => p.action === "new").map((p) => ({ ...p.row, userId: u.id }));
  if (existing.length + creates.length > LIMITS.perUser) throw new HttpError(400, `You can save up to ${LIMITS.perUser} commands`);
  const updates = plan.flatMap((p) =>
    p.action === "update" && p.id
      ? [db.command.update({ where: { id: p.id }, data: { name: p.row.name, command: p.row.command, ...(p.row.note ? { note: p.row.note } : {}) } })]
      : [],
  );
  await db.$transaction([...(creates.length ? [db.command.createMany({ data: creates })] : []), ...updates]);
  const counts: ImportCounts = { created: creates.length, updated: updates.length, unchanged: plan.filter((p) => p.action === "same" || p.action === "dupe").length };
  return json(counts);
});
