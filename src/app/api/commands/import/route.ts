import { db } from "@/lib/server/db";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { LIMITS, type ImportCounts } from "@/lib/commands";
import { commandSealedImport } from "@/lib/server/sealed";

/** Bulk save from pasted text. The browser has compared with the saved commands (lib/commands.ts importBody). */
export const POST = handler(async (req: Request) => {
  const u = await requireUser();
  if (!rateLimit(`command-import:${u.id}`, 20, 60_000)) throw new HttpError(429, "Too many imports, try again in a minute");
  const { creates, updates, unchanged } = await parse(req, commandSealedImport);
  const count = await db.command.count({ where: { userId: u.id } });
  if (count + creates.length > LIMITS.perUser) throw new HttpError(400, `You can save up to ${LIMITS.perUser} commands`);
  const mine = updates.length ? await db.command.findMany({ where: { userId: u.id, id: { in: updates.map((x) => x.id) } }, select: { id: true } }) : [];
  if (mine.length !== new Set(updates.map((x) => x.id)).size) throw new HttpError(400, "A command in this import no longer exists — try again");
  await db.$transaction([
    ...(creates.length ? [db.command.createMany({ data: creates.map((c) => ({ ...c, userId: u.id })) })] : []),
    ...updates.map(({ id, ...data }) => db.command.update({ where: { id }, data })),
  ]);
  return json({ created: creates.length, updated: updates.length, unchanged } satisfies ImportCounts);
});
