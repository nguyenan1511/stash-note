import { z } from "zod";

/**
 * User-defined "jump to" shortcuts. Stored on the account so they follow you to every computer.
 *
 * A combo is stored platform-neutrally: `mod` is ⌘ on a Mac and Ctrl elsewhere; `ctrl` is the Mac ⌃ key
 * (on Windows / Linux it is the same key as `mod`). Keys are matched by `KeyboardEvent.code`, so ⌥M still
 * works on a Mac even though it types "µ".
 */
export type Combo = { mod: boolean; ctrl: boolean; alt: boolean; shift: boolean; code: string };

export const PAGES = {
  projects: { label: "All projects", href: "/projects" },
  tasks: { label: "Tasks", href: "/tasks" },
  vault: { label: "Password vault", href: "/vault" },
  commands: { label: "Commands", href: "/commands" },
  watch: { label: "Watch later", href: "/watch" },
  shared: { label: "Shared with me", href: "/shared" },
  settings: { label: "Settings", href: "/settings" },
} as const;
export type PageKey = keyof typeof PAGES;

export type ShortcutTarget =
  | { type: "project"; projectId: string; tab: "notes" | "tasks" }
  | { type: "page"; page: PageKey }
  | { type: "url"; url: string };

export type Shortcut = { id: string; combo: Combo; target: ShortcutTarget; label: string };

export const MAX_SHORTCUTS = 30;

const CODE_RE = /^(Key[A-Z]|Digit[0-9]|F([1-9]|1[0-2])|Comma|Period|Slash|Semicolon|Quote|BracketLeft|BracketRight|Minus|Equal|Backquote)$/;

/** Only http(s) links or an in-app path. */
export const urlSchema = z
  .string()
  .trim()
  .min(1, "Enter a URL")
  .max(2000, "URL is too long")
  .refine((u) => (u.startsWith("/") && !u.startsWith("//")) || /^https?:\/\/[^\s]+$/i.test(u), "Use a link starting with https:// or a path like /tasks");

const comboSchema = z.object({ mod: z.boolean(), ctrl: z.boolean(), alt: z.boolean(), shift: z.boolean(), code: z.string().regex(CODE_RE) });

export const shortcutSchema = z.object({
  id: z.string().min(1).max(40),
  combo: comboSchema,
  label: z.string().trim().max(60),
  target: z.discriminatedUnion("type", [
    z.object({ type: z.literal("project"), projectId: z.string().min(1).max(40), tab: z.enum(["notes", "tasks"]) }),
    z.object({ type: z.literal("page"), page: z.enum(Object.keys(PAGES) as [PageKey, ...PageKey[]]) }),
    z.object({ type: z.literal("url"), url: urlSchema }),
  ]),
});

export const shortcutsSchema = z
  .array(shortcutSchema)
  .max(MAX_SHORTCUTS, `Up to ${MAX_SHORTCUTS} shortcuts`)
  .refine((list) => new Set(list.map((s) => comboId(s.combo))).size === list.length, "Two shortcuts use the same keys");

export const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);

export const comboId = (c: Combo) => `${c.mod ? "M" : ""}${c.ctrl ? "C" : ""}${c.alt ? "A" : ""}${c.shift ? "S" : ""}+${c.code}`;

/** The combo for a key press, or null while only modifiers are held / for keys we don't support. */
export function comboFromEvent(e: KeyboardEvent | React.KeyboardEvent, mac = isMac()): Combo | null {
  if (!CODE_RE.test(e.code)) return null;
  return {
    mod: mac ? e.metaKey : e.ctrlKey,
    ctrl: mac ? e.ctrlKey : false,
    alt: e.altKey,
    shift: e.shiftKey,
    code: e.code,
  };
}

export function matches(c: Combo, e: KeyboardEvent, mac = isMac()) {
  if (e.code !== c.code || e.altKey !== c.alt || e.shiftKey !== c.shift) return false;
  return mac ? e.metaKey === c.mod && e.ctrlKey === c.ctrl : !e.metaKey && e.ctrlKey === (c.mod || c.ctrl);
}

function keyName(code: string) {
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (/^F\d/.test(code)) return code;
  return ({ Comma: ",", Period: ".", Slash: "/", Semicolon: ";", Quote: "'", BracketLeft: "[", BracketRight: "]", Minus: "-", Equal: "=", Backquote: "`" } as Record<string, string>)[code] ?? code;
}

/** "⌘⇧M" on a Mac, "Ctrl+Shift+M" elsewhere. */
export function formatCombo(c: Combo, mac = isMac()) {
  if (mac) return `${c.ctrl ? "⌃" : ""}${c.alt ? "⌥" : ""}${c.shift ? "⇧" : ""}${c.mod ? "⌘" : ""}${keyName(c.code)}`;
  return [c.mod || c.ctrl ? "Ctrl" : "", c.alt ? "Alt" : "", c.shift ? "Shift" : "", keyName(c.code)].filter(Boolean).join("+");
}

export type ComboProblem = { level: "block" | "warn"; message: string };

/**
 * Whether a combo is usable. "block": the browser / OS never hands it to a web page, it's an everyday editing key,
 * or Stash already uses it. "warn": the browser has its own action for it — most browsers let a page take it over,
 * but it's worth testing.
 */
export function comboProblem(c: Combo, mac = isMac()): ComboProblem | null {
  const k = keyName(c.code);
  const name = formatCombo(c, mac);
  const block = (message: string): ComboProblem => ({ level: "block", message });
  const mod = c.mod || (!mac && c.ctrl);
  if (!mod && !c.alt && !c.ctrl && !/^F\d/.test(c.code)) return block("Add ⌘ / Ctrl or ⌥ / Alt so it doesn't fire while you type");
  if (mod && !c.alt && !(mac && c.ctrl)) {
    if (/^[1-9]$/.test(k)) return block(`${name} switches browser tabs — the browser keeps it`);
    const taken: Record<string, string> = c.shift
      ? { T: "reopen closed tab", N: "new private window", W: "close window", Z: "redo", B: "Stash: wrap in a colour block", "\\": "Stash: hide note list" }
      : { W: "close tab", T: "new tab", N: "new window", Q: "quit", A: "select all", C: "copy", V: "paste", X: "cut", Z: "undo", Y: "redo",
          K: "Stash: search", E: "Stash: inline code", "\\": "Stash: collapse sidebar", "`": "switch window" };
    if (k in taken) return block(`${name} is already “${taken[k]}” — pick another, e.g. add ⇧ or ⌥`);
    const browser: Record<string, string> = c.shift
      ? {}
      : { M: "minimise window", H: "hide window", R: "reload", L: "focus address bar", D: "bookmark", F: "find", P: "print", S: "save page",
          O: "open file", "=": "zoom in", "-": "zoom out", "0": "reset zoom" };
    if (k in browser) return { level: "warn", message: `${name} is normally “${browser[k]}”. Stash will take it over in most browsers — try it after saving.` };
  }
  if (mac && c.ctrl && !mod && !c.alt && !c.shift && "AEFBNPKDHO".includes(k)) return block(`⌃${k} moves the cursor in text fields on a Mac — pick another`);
  if (!mac && c.alt && !mod && c.code === "F4") return block("Alt+F4 closes the window");
  return null;
}

export function targetHref(t: ShortcutTarget) {
  if (t.type === "project") return `/projects/${t.projectId}${t.tab === "tasks" ? "?tab=tasks" : ""}`;
  if (t.type === "page") return PAGES[t.page].href;
  return t.url;
}

export const newShortcutId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
