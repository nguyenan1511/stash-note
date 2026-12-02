"use client";

import { useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import clsx from "clsx";
import { KeyRound, Lock, Plus, StickyNote, UserRound } from "lucide-react";
import { Button, Empty } from "@/components/ui/primitives";
import { SecretDialog, UnlockCard, VaultRow, useVaultEntries } from "@/components/vault";
import { useVault } from "@/components/vault-context";
import { QuickSave } from "@/components/quick-save";
import { FrameSearch, PageFrame } from "@/components/page-frame";
import { secretKind, type Project, type SecretKind, type VaultEntry } from "@/lib/api";

type Filter = "all" | SecretKind;

export default function VaultPage() {
  const { lock } = useVault();
  const { entries, locked, loading } = useVaultEntries();
  const { data: projects } = useSWR<Project[]>("/api/projects");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [dialog, setDialog] = useState<{ entry?: VaultEntry; kind?: SecretKind } | null>(null);
  const [justSaved, setJustSaved] = useState<string | null>(null);
  useEffect(() => {
    if (!justSaved) return;
    const t = setTimeout(() => setJustSaved(null), 2500);
    return () => clearTimeout(t);
  }, [justSaved]);

  const byId = useMemo(() => Object.fromEntries((projects ?? []).map((p) => [p.id, p])), [projects]);
  const counts = useMemo(() => {
    const all = entries ?? [];
    return { all: all.length, login: all.filter((e) => secretKind(e) === "login").length, note: all.filter((e) => secretKind(e) === "note").length };
  }, [entries]);
  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (entries ?? [])
      .filter((e) => filter === "all" || secretKind(e) === filter)
      // Search covers names, usernames, sites and project — never the secret values themselves.
      .filter((e) => !term || [e.title, e.username, e.url, byId[e.projectId ?? ""]?.name].some((v) => v?.toLowerCase().includes(term)))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)); // newest first — what you just saved is on top
  }, [entries, q, filter, byId]);

  const create = (kind: SecretKind) => setDialog({ kind });

  return (
    <PageFrame
      icon={<KeyRound size={16} />}
      title="Password vault"
      subtitle={locked ? "Locked" : `${counts.login} account${counts.login === 1 ? "" : "s"} · ${counts.note} secure note${counts.note === 1 ? "" : "s"} · end-to-end encrypted`}
      toolbar={
        !locked && (
          <>
            <div className="flex shrink-0 rounded-full bg-fg/[0.06] p-0.5 text-[12.5px] font-medium">
              {([
                ["all", "All", counts.all],
                ["login", "Accounts", counts.login],
                ["note", "Secure notes", counts.note],
              ] as const).map(([id, label, n]) => (
                <button
                  key={id}
                  onClick={() => setFilter(id)}
                  className={clsx("press flex h-7 items-center gap-1.5 rounded-full px-2.5", filter === id ? "bg-accent text-on-accent" : "text-muted hover:text-fg")}
                >
                  {label} <span className={clsx("text-[11px]", filter === id ? "opacity-70" : "text-faint")}>{n}</span>
                </button>
              ))}
            </div>
            <FrameSearch value={q} onChange={setQ} placeholder="Search name, username, website" />
          </>
        )
      }
      actions={
        !locked && (
          <>
            <Button size="sm" onClick={lock} title="Lock vault" className="max-sm:!w-8 max-sm:!px-0">
              <Lock size={14} /> <span className="hidden sm:inline">Lock</span>
            </Button>
            {/* Opens the form straight away as an Account; the Account / Secure note switch is inside the form. */}
            <Button size="sm" variant="primary" onClick={() => create("login")}>
              <Plus size={15} /> New
            </Button>
          </>
        )
      }
      panelClassName="p-1.5"
    >
      {locked ? (
        <div className="grid h-full place-items-center p-6">
          <UnlockCard />
        </div>
      ) : (
        <>
          {/* The main way to add things: one line, Enter. */}
          <div className="sticky top-0 z-[5] -mx-1.5 -mt-1.5 bg-[var(--glass-strong)] backdrop-blur-xl">
            <QuickSave onSaved={(id) => { setFilter("all"); setQ(""); setJustSaved(id); }} />
          </div>
          {loading ? (
            <div className="space-y-1 pt-1.5">{[0, 1, 2, 3].map((i) => <div key={i} className="h-14 animate-pulse rounded-[12px] bg-fg/[0.05]" />)}</div>
          ) : entries?.length === 0 ? (
            <div className="grid place-items-center px-6 py-16">
              <Empty icon={<KeyRound size={22} />} title="Nothing saved yet">
                Type an account like <code className="font-mono">you@mail.com/password</code> or any secret above and press Enter.
                <div className="mt-4 flex justify-center gap-2 text-[13px]">
                  <Button size="sm" onClick={() => create("login")}><UserRound size={14} /> Full account form</Button>
                  <Button size="sm" onClick={() => create("note")}><StickyNote size={14} /> Full note form</Button>
                </div>
              </Empty>
            </div>
          ) : (
            <>
              <ul className="divide-y divide-line pt-1">
                {list.map((e) => (
                  <VaultRow key={e.id} entry={e} highlight={e.id === justSaved} project={e.projectId ? byId[e.projectId] : undefined} onOpen={() => setDialog({ entry: e })} />
                ))}
              </ul>
              {list.length === 0 && <p className="py-16 text-center text-sm text-muted">No matches.</p>}
            </>
          )}
        </>
      )}

      <SecretDialog open={!!dialog} onClose={() => setDialog(null)} entry={dialog?.entry} defaultKind={dialog?.kind ?? "login"} />
    </PageFrame>
  );
}
