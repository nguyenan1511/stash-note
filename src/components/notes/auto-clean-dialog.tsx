"use client";

import { useEffect, useMemo, useState } from "react";
import { mutate } from "swr";
import clsx from "clsx";
import { Code2, KeyRound, Link2, Lock, Server, ShieldCheck, Sparkles, StickyNote, UserRound } from "lucide-react";
import { Button, Modal } from "../ui/primitives";
import { useToast } from "../ui/toast";
import { useVault } from "../vault-context";
import { UnlockCard } from "../vault";
import { api, type Item, type Secret } from "@/lib/api";
import { encryptJson } from "@/lib/crypto";
import { autoClean, type CleanGroup, type GroupId } from "@/lib/autoclean";

const ICON: Record<GroupId, typeof Link2> = { links: Link2, servers: Server, code: Code2, keys: KeyRound, accounts: UserRound, notes: StickyNote };

/** Preview of how a note will be split, then creates the new notes / vault items in one go. */
export function AutoCleanDialog({
  open,
  onClose,
  item,
  projectId,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  item: Item | null;
  projectId: string;
  onDone: (firstNewId: string | null, deletedOriginal: boolean) => void;
}) {
  const { key } = useVault();
  const toast = useToast();
  const groups = useMemo(() => (item ? autoClean(item.content, item.label.trim()) : []), [item]);
  const [include, setInclude] = useState<Record<string, boolean>>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const [deleteOriginal, setDeleteOriginal] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setInclude(Object.fromEntries(groups.map((g) => [g.id, true])));
    setNames(Object.fromEntries(groups.map((g) => [g.id, g.name])));
    setDeleteOriginal(false);
  }, [open, groups]);

  const needsVault = (g: CleanGroup) => g.dest !== "note";
  const usable = (g: CleanGroup) => include[g.id] && (!needsVault(g) || !!key);
  const chosen = groups.filter(usable);
  const createdCount = chosen.reduce((n, g) => n + (g.dest === "vault-accounts" ? g.accounts.length : 1), 0);
  const lockedSkips = groups.filter((g) => include[g.id] && needsVault(g) && !key);

  async function apply() {
    if (!item || !chosen.length) return;
    setBusy(true);
    let firstId: string | null = null;
    try {
      for (const g of chosen) {
        const name = (names[g.id] ?? g.name).trim() || g.name;
        if (g.dest === "note") {
          const it = await api<Item>(`/api/projects/${projectId}/items`, {
            method: "POST",
            json: { type: "text", label: name, content: g.lines.join("\n").trim(), section: item.section },
          });
          firstId ??= it.id;
        } else if (g.dest === "vault-note") {
          const secret: Secret = { kind: "note", title: name, username: "", password: "", url: "", notes: g.lines.join("\n").trim() };
          await api("/api/vault", { method: "POST", json: { data: await encryptJson(key!, secret), projectId } });
        } else {
          for (const a of g.accounts) {
            const secret: Secret = { kind: "login", title: a.title, username: a.username, password: a.password, url: a.url, notes: "" };
            await api("/api/vault", { method: "POST", json: { data: await encryptJson(key!, secret), projectId } });
          }
        }
      }
      // Only remove the original when nothing it contained is being dropped (locked vault groups would be lost).
      const canDelete = deleteOriginal && lockedSkips.length === 0 && chosen.length === groups.length;
      if (canDelete) await api(`/api/items/${item.id}`, { method: "DELETE" });
      await Promise.all([mutate(`/api/projects/${projectId}`), mutate("/api/vault"), mutate("/api/projects")]);
      toast(`Sorted into ${createdCount} item${createdCount === 1 ? "" : "s"}${canDelete ? " · original removed" : ""}`);
      onDone(firstId, canDelete);
      onClose();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={<span className="flex items-center gap-2"><Sparkles size={17} className="text-amber-500" /> Auto clean{item?.label ? ` “${item.label}”` : ""}</span>} wide>
      {groups.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">Nothing to sort — this note is empty.</p>
      ) : (
        <>
          <p className="mb-3 text-[13px] text-muted">
            Found {groups.length} kind{groups.length === 1 ? "" : "s"} of content. Each becomes its own note — keys and accounts go to the encrypted vault, never to a plain note.
          </p>

          <div className="scroll-thin max-h-[55vh] space-y-2 overflow-y-auto pr-1">
            {groups.map((g) => {
              const Icon = ICON[g.id];
              const on = !!include[g.id];
              const blocked = needsVault(g) && !key;
              return (
                <div key={g.id} className={clsx("rounded-[12px] border border-line bg-panel p-3 transition", !on && "opacity-50")}>
                  <div className="flex items-center gap-2.5">
                    <input type="checkbox" checked={on} onChange={(e) => setInclude((m) => ({ ...m, [g.id]: e.target.checked }))} className="h-4 w-4 accent-[var(--accent)]" aria-label={`Include ${g.name}`} />
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[8px] bg-fg/[0.06]">
                      <Icon size={14} />
                    </span>
                    <input
                      value={names[g.id] ?? g.name}
                      onChange={(e) => setNames((m) => ({ ...m, [g.id]: e.target.value }))}
                      disabled={g.dest === "vault-accounts"}
                      className="h-7 min-w-0 flex-1 rounded-[7px] border border-transparent bg-transparent px-1.5 text-[14px] font-semibold outline-none hover:border-line focus:border-fg/30 disabled:hover:border-transparent"
                    />
                    <span className="shrink-0 rounded-full bg-fg/[0.06] px-2 py-0.5 text-[11.5px] text-muted">{g.count}</span>
                    <span className={clsx("flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px]", g.dest === "note" ? "bg-fg/[0.06] text-muted" : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400")}>
                      {g.dest === "note" ? "New note" : <><ShieldCheck size={11} /> {g.dest === "vault-accounts" ? `${g.accounts.length} vault account${g.accounts.length === 1 ? "" : "s"}` : "Vault · encrypted"}</>}
                    </span>
                  </div>
                  <Preview g={g} />
                  {on && blocked && (
                    <p className="mt-2 flex items-center gap-1.5 text-[12px] text-amber-600 dark:text-amber-400">
                      <Lock size={12} /> Unlock the vault below to move these securely — otherwise they&apos;re skipped.
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {lockedSkips.length > 0 && (
            <div className="mt-3 rounded-[12px] border border-line">
              <UnlockCard compact />
            </div>
          )}

          <label className="mt-3 flex items-center gap-2 text-[13px] text-muted">
            <input type="checkbox" checked={deleteOriginal} onChange={(e) => setDeleteOriginal(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
            Delete the original note afterwards
            {deleteOriginal && (lockedSkips.length > 0 || chosen.length < groups.length) && <span className="text-amber-600 dark:text-amber-400">— kept, because some groups are unchecked or locked</span>}
          </label>

          <div className="mt-4 flex justify-end gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" disabled={!chosen.length} loading={busy} onClick={apply}>
              <Sparkles size={15} /> Create {createdCount} item{createdCount === 1 ? "" : "s"}
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}

/** First lines of a group; secret values are masked in the preview. */
function Preview({ g }: { g: CleanGroup }) {
  if (g.dest === "vault-accounts") {
    return (
      <ul className="mt-2 space-y-0.5 pl-[66px] font-mono text-[12px] text-muted">
        {g.accounts.slice(0, 4).map((a, i) => (
          <li key={i} className="truncate">
            {a.title} · {a.username} · {"•".repeat(Math.min(a.password.length, 10))}
          </li>
        ))}
        {g.accounts.length > 4 && <li className="text-faint">+ {g.accounts.length - 4} more</li>}
      </ul>
    );
  }
  const lines = g.lines.filter((l) => l.trim());
  // Keys preview never shows values: "label: ••••••", headings as-is, bare values fully masked.
  const mask = (l: string) => (/^[^:]{1,40}:\s*\S/.test(l) ? l.replace(/^([^:]{1,40}):\s*.+$/, (_, k) => `${k}: ••••••`) : /^[^:]{1,40}:$/.test(l) ? l : "••••••");
  const shown = lines.slice(0, 5).map((l) => (g.dest === "vault-note" ? mask(l) : l));
  return (
    <pre className="mt-2 max-h-28 overflow-hidden whitespace-pre-wrap break-all pl-[66px] font-mono text-[12px] leading-relaxed text-muted">
      {shown.join("\n")}
      {lines.length > 5 && `\n+ ${lines.length - 5} more lines`}
    </pre>
  );
}
