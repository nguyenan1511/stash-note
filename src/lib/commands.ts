import { z } from "zod";

export const KINDS = ["session", "skill", "other"] as const;
export type CommandKind = (typeof KINDS)[number];

export const KIND_META: Record<CommandKind, { label: string; plural: string }> = {
  session: { label: "Session", plural: "Sessions" },
  skill: { label: "Skill", plural: "Skills" },
  other: { label: "Other", plural: "Other" },
};

export type Command = {
  id: string;
  kind: CommandKind;
  name: string;
  command: string;
  note: string;
  pinned: boolean;
  copiedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export const LIMITS = { name: 120, command: 2000, note: 2000, perUser: 1000, importRows: 300 };

const clean = (s: string) => s.replace(/\s+/g, " ").trim();

export const commandInput = z.object({
  kind: z.enum(KINDS),
  name: z.string().transform(clean).pipe(z.string().min(1, "Name is required").max(LIMITS.name)),
  command: z.string().trim().pipe(z.string().min(1, "Command is required").max(LIMITS.command)),
  note: z.string().trim().max(LIMITS.note).default(""),
});
export const commandPatch = commandInput.partial().extend({ pinned: z.boolean().optional(), copied: z.literal(true).optional() });
export const commandImport = z.object({ rows: z.array(commandInput).min(1).max(LIMITS.importRows) });
export type CommandInput = z.infer<typeof commandInput>;
export type ImportCounts = { created: number; updated: number; unchanged: number };

const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;

export function guessKind(command: string): CommandKind {
  const c = command.trim();
  if (/^claude\s+(--resume|-r)\b/.test(c) || UUID.test(c)) return "session";
  if (/^\/[\w:.-]+/.test(c)) return "skill";
  return "other";
}

/** The session id in `claude --resume <id>`, if any. */
export const sessionId = (command: string) => command.match(UUID)?.[0] ?? null;

/** What to call a row that came without a name. */
function fallbackName(command: string) {
  const id = sessionId(command);
  if (id) return "Session " + id.slice(0, 8);
  const skill = command.match(/^\/([\w:.-]+)/);
  if (skill) return skill[1];
  return command.slice(0, 40);
}

/** Strip markdown dressing: **bold**, *italic*, `code`, list bullets, "$ " prompts. */
function strip(line: string) {
  return line
    .replace(/^\s*(?:[-*+•]|\d+[.)])\s+/, "")
    .replace(/[*_`]+/g, "")
    .replace(/^\s*\$\s+/, "")
    .trim();
}

const CMD_WORDS = "claude|npx|npm|pnpm|yarn|bun|git|cd|docker|vercel|gh|ssh|curl|code|open";
const startsLikeCommand = (s: string) => new RegExp(`^(${CMD_WORDS})\\s`).test(s) || /^\/[\w:.-]+(\s|$)/.test(s);
/**
 * "name claude --resume …", "name - claude …", "name → <id>": a name, a separator (needs a space, so
 * "plugin-claude" stays one word), then a command or a bare session id.
 */
const INLINE = new RegExp(`^(.{1,80}?)(?:\\s*[:=>→—–-]+\\s+|\\s*:\\s*|\\s+)((?:${CMD_WORDS})\\s.+|${UUID.source}.*)$`, "i");
const looksLikeCommand = (s: string) => startsLikeCommand(s) || UUID.test(s);

/**
 * Turn pasted notes into commands. Understands:
 *   **name:**            name: claude --resume <id>        name claude --resume <id>        /brainstorming — what it does
 *   claude --resume <id>
 * A label line names the command(s) right below it; a bare command gets a name from its contents.
 */
export function parseCommands(text: string): CommandInput[] {
  const out: CommandInput[] = [];
  let label = "";
  for (const raw of text.split(/\r?\n/)) {
    const line = strip(raw);
    if (!line) continue;
    // "name: command" on one line
    const pair = line.match(/^([^:]{1,80}?)\s*:\s+(.+)$/);
    if (pair && looksLikeCommand(pair[2]) && !startsLikeCommand(line)) {
      push(pair[1], pair[2], "");
      label = "";
      continue;
    }
    const inline = !startsLikeCommand(line) && line.match(INLINE);
    if (inline) {
      push(inline[1], inline[2], "");
      label = "";
      continue;
    }
    if (looksLikeCommand(line)) {
      // "/skill — description" / "/skill: description"
      const skill = line.match(/^(\/[\w:.-]+)\s*(?:[—–-]|:)\s+(.+)$/);
      if (skill) push(label || skill[1].slice(1), skill[1], skill[2]);
      else push(label, line, "");
      label = "";
      continue;
    }
    label = line.replace(/\s*:\s*$/, "").trim();
  }
  return out;

  function push(name: string, command: string, note: string) {
    let cmd = command.replace(/[ \t]+/g, " ").trim();
    // A bare session id is what you'd paste after `claude --resume`.
    if (new RegExp(`^${UUID.source}$`, "i").test(cmd)) cmd = "claude --resume " + cmd;
    if (!cmd) return;
    const nm = clean(name) || fallbackName(cmd);
    out.push({ kind: guessKind(cmd), name: nm.slice(0, LIMITS.name), command: cmd.slice(0, LIMITS.command), note: note.slice(0, LIMITS.note) });
  }
}

/**
 * How an imported row lands: the same command already saved → "same"; a saved command of the same kind and
 * name → "update" (e.g. a project's newer session id); otherwise "new".
 */
/** What to send to /api/commands/import for a plan: the browser decides, as the server can't read the commands. */
export function importBody(plan: ReturnType<typeof planImport>, existing: Pick<Command, "id" | "note">[]) {
  const noteOf = new Map(existing.map((c) => [c.id, c.note]));
  return {
    creates: plan.filter((p) => p.action === "new").map((p) => p.row),
    updates: plan.flatMap((p) => (p.action === "update" && p.id ? [{ ...p.row, id: p.id, note: p.row.note || noteOf.get(p.id) || "" }] : [])),
    unchanged: plan.filter((p) => p.action === "same" || p.action === "dupe").length,
  };
}

export function planImport(rows: CommandInput[], existing: Pick<Command, "id" | "kind" | "name" | "command" | "note">[]) {
  const byCommand = new Map(existing.map((c) => [c.command, c]));
  const byName = new Map(existing.map((c) => [c.kind + "\0" + c.name.toLowerCase(), c]));
  const seen = new Set<string>();
  return rows.map((row) => {
    const key = row.kind + "\0" + row.name.toLowerCase();
    if (seen.has(key) || seen.has("c\0" + row.command)) return { row, action: "dupe" as const };
    seen.add(key).add("c\0" + row.command);
    const same = byCommand.get(row.command);
    if (same) return { row, action: (row.note && row.note !== same.note) || same.name !== row.name ? ("update" as const) : ("same" as const), id: same.id };
    const named = byName.get(key);
    if (named) return { row, action: "update" as const, id: named.id };
    return { row, action: "new" as const };
  });
}
