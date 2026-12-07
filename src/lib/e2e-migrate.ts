// One-time encryption of data saved before end-to-end encryption (see /api/e2e/plain). Runs in the owner's browser
// once their keys are ready; safe to run again (it only touches what is still plain text) and stops when done.

import { api } from "@/lib/api";
import { sealBig, sealStr, sealUpload } from "@/lib/e2e";
import { createShare, noteSnapshot, taskListSnapshot } from "@/lib/share-sync";

type Plain = {
  projects: { id: string; name: string; description: string }[];
  items: {
    id: string;
    type: string;
    section: string;
    label: string;
    content: string;
  }[];
  tasks: { id: string; title: string; notes: string; tags: string[] }[];
  resources: { id: string; url: string; label: string }[];
  drawings: { taskId: string; data: string; preview: string }[];
  commands: { id: string; name: string; command: string; note: string }[];
  media: { id: string; url: string }[];
  files: string[];
  shares: { kind: "item" | "tasks"; id: string; username: string }[];
};

const s = sealStr;
const all = <T, R>(rows: T[], f: (r: T) => Promise<R>) =>
  Promise.all(rows.map(f));

let running: Promise<void> | null = null;

export function migratePlainData(): Promise<void> {
  return (running ??= run().finally(() => (running = null)));
}

async function run() {
  for (let round = 0; round < 50; round++) {
    // raw: the values are plain text anyway, and nothing here should be decrypted on the way
    const p = await api<Plain>("/api/e2e/plain", { raw: true });
    const rows =
      p.projects.length +
      p.items.length +
      p.tasks.length +
      p.resources.length +
      p.drawings.length +
      p.commands.length +
      p.media.length;
    if (!rows && !p.files.length && !p.shares.length) return;

    if (rows) {
      const batch: Record<string, { id: string }[]> = {
        projects: await all(p.projects, async (r) => ({
          id: r.id,
          name: await s(r.name),
          description: await s(r.description),
        })),
        items: await all(p.items, async (r) => ({
          id: r.id,
          section: await s(r.section),
          label: await s(r.label),
          ...(r.type === "image" ? {} : { content: await s(r.content) }),
        })),
        tasks: await all(p.tasks, async (r) => ({
          id: r.id,
          title: await s(r.title),
          notes: await s(r.notes),
          tags: await all(r.tags, s),
        })),
        resources: await all(p.resources, async (r) => ({
          id: r.id,
          url: await s(r.url),
          label: await s(r.label),
        })),
        drawings: await all(p.drawings, async (r) => ({
          id: r.taskId,
          data: await sealBig(r.data),
          preview: await s(r.preview),
        })),
        commands: await all(p.commands, async (r) => ({
          id: r.id,
          name: await s(r.name),
          command: await s(r.command),
          note: await s(r.note),
        })),
        media: await all(p.media, async (r) => ({
          id: r.id,
          url: await s(r.url),
        })),
      };
      const sent = await api("/api/e2e/plain", {
        method: "POST",
        json: batch,
      }).then(
        () => true,
        () => false,
      );
      if (!sent) {
        // something in the batch was refused: send row by row, so the rest still gets encrypted
        let any = false;
        for (const [table, list] of Object.entries(batch))
          for (const one of list)
            any =
              (await api("/api/e2e/plain", {
                method: "POST",
                json: { [table]: [one] },
              }).then(
                () => true,
                () => false,
              )) || any;
        if (!any) return; // nothing goes through: try again next time the app opens
      }
    }

    for (const id of p.files) {
      const r = await fetch(`/api/files/${id}`, { credentials: "same-origin" });
      if (!r.ok || r.headers.get("X-Stash-Key")) continue;
      const mime = r.headers.get("X-Stash-Mime") || "application/octet-stream";
      const form = new FormData();
      form.append("file", new File([await r.blob()], "file", { type: mime }));
      const { form: sealed } = await sealUpload(form);
      await fetch(`/api/files/${id}`, {
        method: "PUT",
        body: sealed,
        credentials: "same-origin",
      });
    }

    // Notes and task lists shared before encryption get their encrypted copy now (once the shares are done, the
    // server lists them no more). The project's notes and tasks are encrypted first, above.
    if (!rows)
      for (const sh of p.shares)
        await (
          sh.kind === "item"
            ? createShare(`/api/items/${sh.id}/shares`, sh.username, () =>
                noteSnapshot(sh.id),
              )
            : createShare(
                `/api/projects/${sh.id}/task-shares`,
                sh.username,
                () => taskListSnapshot(sh.id),
              )
        ).catch(() => {});
    if (!rows && !p.files.length) return;
  }
}
