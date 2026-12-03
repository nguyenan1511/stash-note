"use client";

import { useEffect, useState } from "react";
import useSWR, { mutate } from "swr";
import { AlertTriangle, Check, Loader2, UserPlus, Users, X } from "lucide-react";
import { Button, Modal } from "../ui/primitives";
import { useToast } from "../ui/toast";
import { api, type Item } from "@/lib/api";

type Shares = { shares: { id: string; username: string; createdAt: string }[]; recent: string[] };

const SECRETISH = /(secret|password|passwd|\bpwd\b|token|api[\s_-]?key|private[\s_-]?key)\s*[:=]|[A-Za-z0-9+/=_-]{32,}/i;

/** Share one note read-only with other users, by username. */
export function ShareDialog({ open, onClose, item, projectUrl }: { open: boolean; onClose: () => void; item: Item | null; projectUrl: string }) {
  return (
    <SharePeopleDialog
      open={open}
      onClose={onClose}
      title={`Share “${item?.label || "Untitled"}”`}
      intro="People you add can open this note from their own account under “Shared with me”. They can view and copy, not edit."
      endpoint={open && item ? `/api/items/${item.id}/shares` : null}
      onChanged={() => mutate(projectUrl)}
      warning={
        !!item && SECRETISH.test(item.content)
          ? "This note seems to contain a password or key in plain text. Anyone you share it with will see it — consider moving it to the vault first (✨ Auto clean)."
          : undefined
      }
    />
  );
}

/** Generic "share read-only with people by username" dialog: `endpoint` lists (GET), adds (POST) and revokes (DELETE /:id). */
export function SharePeopleDialog({
  open,
  onClose,
  title,
  intro,
  endpoint,
  onChanged,
  warning,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  intro: string;
  endpoint: string | null;
  onChanged?: () => void;
  warning?: string;
}) {
  const toast = useToast();
  const key = endpoint;
  const { data } = useSWR<Shares>(key, { refreshInterval: 0 });
  const [name, setName] = useState("");
  const [check, setCheck] = useState<"idle" | "checking" | "found" | "missing">("idle");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setName("");
      setCheck("idle");
    }
  }, [open]);

  // Does this username exist? (re-uses the sign-up availability check: "taken" = exists)
  useEffect(() => {
    const n = name.trim();
    if (!n) return setCheck("idle");
    setCheck("checking");
    const t = setTimeout(async () => {
      try {
        const r = await api<{ available: boolean }>("/api/auth/username", { method: "POST", json: { username: n } });
        setCheck(r.available ? "missing" : "found");
      } catch {
        setCheck("idle");
      }
    }, 300);
    return () => clearTimeout(t);
  }, [name]);

  async function share(username: string) {
    if (!key || !username.trim()) return;
    setBusy(true);
    try {
      const r = await api<{ username: string }>(key, { method: "POST", json: { username: username.trim() } });
      await mutate(key);
      onChanged?.();
      setName("");
      toast(`Shared with ${r.username}`);
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string, username: string) {
    if (!key) return;
    await api(`${key}/${id}`, { method: "DELETE" }).catch((e) => toast(e.message, "error"));
    await mutate(key);
    onChanged?.();
    toast(`${username} no longer has access`);
  }

  const already = new Set(data?.shares.map((s) => s.username) ?? []);
  const suggestions = (data?.recent ?? []).filter((u) => !already.has(u));

  return (
    <Modal open={open} onClose={onClose} title={<span className="flex items-center gap-2"><Users size={17} /> {title}</span>}>
      <p className="mb-3 text-[13px] text-muted">{intro}</p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (check === "found") share(name);
        }}
        className="flex gap-2"
      >
        <div className="relative flex-1">
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Username"
            autoCapitalize="none"
            spellCheck={false}
            className="h-10 w-full rounded-[10px] border border-line bg-panel px-3 pr-9 text-[15px] outline-none focus:border-fg/30"
          />
          <span className="absolute right-3 top-3">
            {check === "checking" ? <Loader2 size={15} className="animate-spin text-faint" /> : check === "found" ? <Check size={15} className="text-emerald-500" /> : check === "missing" ? <X size={15} className="text-danger" /> : null}
          </span>
        </div>
        <Button type="submit" variant="primary" disabled={check !== "found"} loading={busy} className="h-10">
          <UserPlus size={15} /> Share
        </Button>
      </form>
      {check === "missing" && <p className="mt-1 px-1 text-[12px] text-danger">No user with that name.</p>}

      {suggestions.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px] text-faint">
          Recent:
          {suggestions.map((u) => (
            <button key={u} onClick={() => share(u)} className="rounded-full border border-line px-2 py-0.5 text-muted hover:border-fg/30 hover:text-fg">
              + {u}
            </button>
          ))}
        </div>
      )}

      {warning && (
        <p className="mt-3 flex items-start gap-2 rounded-[10px] bg-amber-500/10 px-3 py-2 text-[12.5px] text-amber-700 dark:text-amber-400">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {warning}
        </p>
      )}

      <div className="mt-4">
        <div className="mb-1.5 text-[12px] font-semibold text-faint">Who can view</div>
        <ul className="divide-y divide-line rounded-[12px] border border-line">
          <li className="flex items-center gap-2.5 px-3 py-2 text-[14px]">
            <span className="grid h-7 w-7 place-items-center rounded-full bg-fg text-[12px] font-semibold uppercase text-bg">Y</span>
            You <span className="ml-auto text-[12px] text-faint">Owner</span>
          </li>
          {data?.shares.map((s) => (
            <li key={s.id} className="flex items-center gap-2.5 px-3 py-2 text-[14px]">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-fg/[0.08] text-[12px] font-semibold uppercase">{s.username[0]}</span>
              {s.username}
              <span className="ml-auto text-[12px] text-faint">Can view</span>
              <button onClick={() => revoke(s.id, s.username)} className="rounded-full px-2 py-1 text-[12px] text-muted hover:bg-danger/10 hover:text-danger">
                Remove
              </button>
            </li>
          ))}
          {!data && <li className="px-3 py-3 text-[13px] text-faint">Loading…</li>}
        </ul>
      </div>
    </Modal>
  );
}
