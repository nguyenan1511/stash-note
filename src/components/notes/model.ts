// Notes-app style model: one list mixing project items and vault secrets.
import type { Item, VaultEntry, VaultRecord } from "@/lib/api";
import { safeHref } from "@/lib/parse";
import { stripMarkup } from "@/lib/markdown";

export type NoteRef =
  | { kind: "item"; id: string; item: Item; pinned: boolean; updatedAt: string; section: string }
  | { kind: "secret"; id: string; record: VaultRecord; entry?: VaultEntry; pinned: false; updatedAt: string; section: string };

export type GroupBy = "date" | "section";

export const secretRef = (id: string) => "v:" + id;

export function buildNotes(items: Item[], records: VaultRecord[], entries: VaultEntry[] | null, projectId: string): NoteRef[] {
  const byId = new Map((entries ?? []).map((e) => [e.id, e]));
  const out: NoteRef[] = items.map((item) => ({ kind: "item", id: item.id, item, pinned: item.pinned, updatedAt: item.updatedAt, section: item.section }));
  for (const r of records) {
    if (r.projectId !== projectId) continue;
    out.push({ kind: "secret", id: secretRef(r.id), record: r, entry: byId.get(r.id), pinned: false, updatedAt: r.updatedAt, section: "" });
  }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

const firstLine = (s: string) => stripMarkup(s).trim().split("\n")[0]?.trim() ?? "";
const secondLine = (s: string) => stripMarkup(s).trim().split("\n").slice(1).find((l) => l.trim())?.trim() ?? "";

export function noteTitle(n: NoteRef): string {
  if (n.kind === "secret") return n.entry?.title || "Locked Note";
  const i = n.item;
  if (i.label) return i.label;
  if (i.type === "link") {
    const href = safeHref(i.content);
    return href ? new URL(href).host : i.content || "New Link";
  }
  if (i.type === "image") return "Image";
  return firstLine(i.content) || "New Note";
}

export function notePreview(n: NoteRef): string {
  if (n.kind === "secret") return n.entry ? (n.entry.kind === "note" ? "Secure note" : n.entry.username || n.entry.url || "Password") : "Locked";
  const i = n.item;
  if (i.type === "image") return "Image";
  if (i.type === "link") {
    const href = safeHref(i.content);
    if (!href) return i.content;
    const u = new URL(href);
    return i.label ? u.host + (u.pathname === "/" ? "" : u.pathname) : (u.pathname === "/" ? "" : u.pathname) || "Link";
  }
  if (i.type === "code") return firstLine(i.label ? i.content : secondLine(i.content) || i.content);
  return i.label ? firstLine(i.content) : secondLine(i.content) || "No additional text";
}

const DAY = 864e5;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "09:41" today, "Yesterday", weekday this week, else a short date — like Notes. */
export function shortDate(iso: string) {
  const d = new Date(iso);
  const diff = startOfDay(new Date()) - startOfDay(d);
  if (diff <= 0) return d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  if (diff === DAY) return "Yesterday";
  if (diff < 7 * DAY) return d.toLocaleDateString(undefined, { weekday: "long" });
  return d.toLocaleDateString();
}

export function longDate(iso: string) {
  const d = new Date(iso);
  return `${d.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })} at ${d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`;
}

function dateBucket(iso: string) {
  const d = new Date(iso);
  const diff = startOfDay(new Date()) - startOfDay(d);
  if (diff <= 0) return "Today";
  if (diff === DAY) return "Yesterday";
  if (diff < 7 * DAY) return "Previous 7 Days";
  if (diff < 30 * DAY) return "Previous 30 Days";
  return d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
}

export function groupNotes(notes: NoteRef[], by: GroupBy) {
  const groups: { title: string; notes: NoteRef[] }[] = [];
  const push = (title: string, n: NoteRef) => {
    let g = groups.find((x) => x.title === title);
    if (!g) groups.push((g = { title, notes: [] }));
    g.notes.push(n);
  };
  const pinned = notes.filter((n) => n.pinned);
  if (pinned.length) groups.push({ title: "Pinned", notes: pinned });
  for (const n of notes) {
    if (n.pinned) continue;
    if (by === "date") push(dateBucket(n.updatedAt), n);
    else push(n.kind === "secret" ? "Credentials" : n.section || "Notes", n);
  }
  if (by === "section") {
    // Keep "Notes" first and "Credentials" last, others alphabetical.
    const rank = (t: string) => (t === "Pinned" ? 0 : t === "Notes" ? 1 : t === "Credentials" ? 3 : 2);
    groups.sort((a, b) => rank(a.title) - rank(b.title) || a.title.localeCompare(b.title));
  }
  return groups;
}

export function matches(n: NoteRef, q: string) {
  if (!q) return true;
  const t = q.toLowerCase();
  const hay =
    n.kind === "secret"
      ? [n.entry?.title, n.entry?.username, n.entry?.url, n.entry?.notes].join(" ")
      : [n.item.label, n.item.content, n.item.section].join(" ");
  return hay.toLowerCase().includes(t);
}
