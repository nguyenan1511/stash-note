// Shared copies, kept current by the owner's browser (docs/e2e-encryption-plan.md, phase 5).
//
// A shared note or task list is an encrypted copy made for each recipient (lib/e2e.ts: newShareEnvelope). The server
// can't build or refresh it, so after every change the owner makes, this module rebuilds the copies that depend on it.

import { api, type Item, type Project } from "@/lib/api";
import { myFileKey, newShareEnvelope, projectOf, resealShare, type ShareSnapshot } from "@/lib/e2e";
import type { Task } from "@/lib/tasks";

type OwnerShare = { id: string; username: string; createdAt: string; ownerKey: string };
type Shares = { shares: OwnerShare[]; recent: string[] };

const logoId = (icon: string) => (icon.startsWith("img:") ? icon.slice(4) : null);

async function keysFor(ids: (string | null | undefined)[]) {
  const fileKeys: Record<string, string> = {};
  await Promise.all(
    [...new Set(ids.filter((x): x is string => !!x))].map(async (id) => {
      const k = await myFileKey(id).catch(() => null);
      if (k) fileKeys[id] = k;
    }),
  );
  return fileKeys;
}

const firstLine = (s: string) => s.replace(/^:::[^\n]*\n?/gm, "").replace(/```[\w+#.-]*\n?/g, "").trim().split("\n")[0]?.slice(0, 80) ?? "";

/** What the recipient of a shared note sees. */
export async function noteSnapshot(itemId: string): Promise<ShareSnapshot> {
  const { item, project } = await api<{ item: Item; project: Pick<Project, "name" | "icon"> }>(`/api/items/${itemId}`);
  const image = item.type === "image";
  return {
    label: item.label,
    section: item.section,
    content: item.content,
    preview: image ? "" : item.content.slice(0, 200),
    fileId: image ? item.content : null,
    project: { name: project.name, icon: project.icon },
    fileKeys: await keysFor([image ? item.content : null, logoId(project.icon)]),
  };
}

/** What the recipient of a shared task list sees. Linked notes show only their title. */
export async function taskListSnapshot(projectId: string): Promise<ShareSnapshot> {
  const [project, { tasks }] = await Promise.all([
    api<Project>(`/api/projects/${projectId}`),
    api<{ tasks: Task[] }>(`/api/projects/${projectId}/tasks`),
  ]);
  const previews = await Promise.all(
    tasks.map((t) =>
      t.drawingAt ? api<{ preview: string } | null>(`/api/tasks/${t.id}/drawing?preview=1`).then((d) => d?.preview ?? "").catch(() => "") : Promise.resolve(""),
    ),
  );
  const shown = tasks.map((t, i) => ({
    ...t,
    project: undefined,
    drawing: t.drawingAt ? { data: "", preview: previews[i], updatedAt: t.drawingAt } : undefined,
    resources: t.resources.map((r) =>
      r.kind === "item"
        ? { ...r, item: null, locked: true, itemTitle: r.item ? r.item.label || (r.item.type === "image" ? "Image" : firstLine(r.item.content)) || "Untitled" : "Note" }
        : r,
    ),
  }));
  const head = { id: project.id, name: project.name, icon: project.icon };
  return {
    name: project.name,
    icon: project.icon,
    project: head,
    tasks: shown,
    open: tasks.filter((t) => t.status !== "done").length,
    fileKeys: await keysFor([logoId(project.icon), ...tasks.flatMap((t) => t.resources.map((r) => r.fileId))]),
  };
}

/** Share with someone: their public key encrypts a fresh copy. */
export async function createShare(endpoint: string, username: string, snapshot: () => Promise<ShareSnapshot>) {
  const who = await api<{ username: string; publicKey: string | null }>(`/api/users/key?u=${encodeURIComponent(username.trim())}`);
  if (!who.publicKey) throw new Error(`${who.username} needs to sign in to Stash once more before you can share with them`);
  const envelope = await newShareEnvelope(who.publicKey, await snapshot());
  return api<{ username: string }>(endpoint, { method: "POST", json: { username: who.username, ...envelope } });
}

/** Share via a dialog's endpoint (/api/items/:id/shares or /api/projects/:id/task-shares). */
export function shareVia(endpoint: string, username: string) {
  const note = endpoint.match(/^\/api\/items\/([^/]+)\/shares$/);
  const list = endpoint.match(/^\/api\/projects\/([^/]+)\/task-shares$/);
  if (note) return createShare(endpoint, username, () => noteSnapshot(note[1]));
  if (list) return createShare(endpoint, username, () => taskListSnapshot(list[1]));
  throw new Error("Can't share this");
}

/* ---------- refresh after the owner changes something ---------- */

async function refresh(endpoint: string, snapshot: () => Promise<ShareSnapshot>) {
  const { shares } = await api<Shares>(endpoint);
  if (!shares.length) return;
  const snap = await snapshot();
  await Promise.all(shares.map(async (s) => api(`${endpoint}/${s.id}`, { method: "PATCH", json: { data: await resealShare(s.ownerKey, snap) } })));
}

export const syncNote = (itemId: string) => refresh(`/api/items/${itemId}/shares`, () => noteSnapshot(itemId));
export const syncTaskList = (projectId: string) => refresh(`/api/projects/${projectId}/task-shares`, () => taskListSnapshot(projectId));

async function syncProject(projectId: string) {
  await syncTaskList(projectId);
  const p = await api<Project & { items: Item[] }>(`/api/projects/${projectId}`);
  await Promise.all(p.items.filter((i) => (i._count?.shares ?? 0) > 0).map((i) => syncNote(i.id)));
}

const timers = new Map<string, ReturnType<typeof setTimeout>>();
function later(key: string, run: () => Promise<void>) {
  clearTimeout(timers.get(key));
  timers.set(
    key,
    setTimeout(() => {
      timers.delete(key);
      run().catch(() => {});
    }, 1200),
  );
}

/** Called by api() after every successful write. */
export function afterWrite(method: string, url: string, data: unknown) {
  const path = url.split("?")[0];
  let m: RegExpMatchArray | null;
  if ((m = path.match(/^\/api\/items\/([^/]+)$/)) && method === "PATCH") return later("n" + m[1], () => syncNote(m![1]));
  if ((m = path.match(/^\/api\/projects\/([^/]+)$/)) && method === "PATCH") return later("p" + m[1], () => syncProject(m![1]));
  if ((m = path.match(/^\/api\/projects\/([^/]+)\/tasks(\/import)?$/))) return later("t" + m[1], () => syncTaskList(m![1]));
  if ((m = path.match(/^\/api\/tasks\/([^/]+)(\/.*)?$/))) {
    const pid = (data as { projectId?: string })?.projectId ?? projectOf.get(m[1]);
    if (pid) later("t" + pid, () => syncTaskList(pid));
  }
}
