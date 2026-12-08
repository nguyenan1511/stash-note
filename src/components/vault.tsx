"use client";

import { useEffect, useMemo, useState } from "react";
import useSWR, { mutate } from "swr";
import clsx from "clsx";
import { ChevronRight, Sparkles, Copy, Eye, EyeOff, ExternalLink, KeyRound, Lock, ShieldCheck, StickyNote, Trash2, UserRound, Wand2 } from "lucide-react";
import { Favicon } from "./link-meta";
import { Button, Field, Input, Modal, Textarea } from "./ui/primitives";
import { useCopy, useToast } from "./ui/toast";
import { useVault } from "./vault-context";
import { PasskeyUnlockButton } from "./passkey-ui";
import { api, secretKind, type Project, type Secret, type SecretKind, type VaultEntry, type VaultRecord } from "@/lib/api";
import { decryptJson, encryptJson, generatePassword } from "@/lib/crypto";
import { parseCredential } from "@/lib/credentials";
import { parseQuick } from "@/lib/quick";
import { Select } from "@/components/ui/select";

/** Fetches ciphertext and decrypts it on-device with the in-memory vault key. */
export function useVaultEntries() {
  const { key } = useVault();
  // Ciphertext records are fetched even while locked so locked notes can be listed (titles stay encrypted).
  const { data: records, isLoading } = useSWR<VaultRecord[]>("/api/vault");
  const data = key ? records : undefined;
  const [entries, setEntries] = useState<VaultEntry[] | null>(null);

  useEffect(() => {
    if (!key || !data) return setEntries(null);
    let cancelled = false;
    Promise.all(
      data.map(async (r) => {
        try {
          const s = await decryptJson<Secret>(key, r.data);
          return { ...s, id: r.id, projectId: r.projectId, updatedAt: r.updatedAt };
        } catch {
          return { id: r.id, projectId: r.projectId, updatedAt: r.updatedAt, title: "Unable to decrypt", username: "", password: "", url: "", notes: "" };
        }
      }),
    ).then((list) => !cancelled && setEntries(list));
    return () => {
      cancelled = true;
    };
  }, [data, key]);

  return { entries, records: records ?? [], loading: isLoading || (!!data && !entries), locked: !key };
}

export function UnlockCard({ compact, heading }: { compact?: boolean; heading?: string }) {
  const { unlock } = useVault();
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await unlock(pw);
      setPw("");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className={clsx("text-center", compact ? "p-5" : "glass-strong mx-auto max-w-sm rounded-[28px] p-8")}
    >
      {!compact && (
        <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-full bg-accent-soft text-accent">
          <Lock size={24} />
        </div>
      )}
      <h3 className={compact ? "font-semibold" : "text-[21px] font-semibold tracking-[-0.02em]"}>{heading ?? (compact ? "Secrets are locked" : "Your vault is locked")}</h3>
      <p className="mx-auto mt-1 max-w-xs text-sm text-muted">Enter your account password to decrypt on this device.</p>
      <div className={clsx("mt-4 flex gap-2", !compact && "flex-col")}>
        <Input type="password" autoComplete="current-password" required value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Password" autoFocus={!compact} />
        <Button type="submit" variant="primary" loading={busy} className="shrink-0">
          Unlock
        </Button>
      </div>
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
      <PasskeyUnlockButton className="mt-2" auto={!compact} />
    </form>
  );
}

const EMPTY: Secret = { kind: "login", title: "", username: "", password: "", url: "", notes: "" };

const hostOf = (u: string) => {
  try {
    return new URL(/^https?:\/\//.test(u) ? u : "https://" + u).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

/** Create / edit a vault entry: an account (username + password) or a secure note (any secret text). */
export function SecretDialog({
  open,
  onClose,
  entry,
  initial,
  defaultProjectId,
  defaultKind = "login",
}: {
  open: boolean;
  onClose: () => void;
  entry?: VaultEntry;
  initial?: Partial<Secret>;
  defaultProjectId?: string | null;
  defaultKind?: SecretKind;
}) {
  const { key } = useVault();
  const toast = useToast();
  const { data: projects } = useSWR<Project[]>(open ? "/api/projects" : null);
  const [form, setForm] = useState<Secret>(EMPTY);
  const [projectId, setProjectId] = useState<string>("");
  const [show, setShow] = useState(false);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [quick, setQuick] = useState("");
  const quickParsed = useMemo(() => parseQuick(quick), [quick]);

  useEffect(() => {
    if (!open) return;
    const base: Secret = entry
      ? { kind: secretKind(entry), title: entry.title, username: entry.username, password: entry.password, url: entry.url, notes: entry.notes }
      : { ...EMPTY, kind: initial?.kind ?? defaultKind, ...initial };
    setForm(base);
    setProjectId(entry?.projectId ?? defaultProjectId ?? "");
    setShow(!entry && !!initial?.password);
    setMore(!!(entry && ((base.kind === "login" && base.notes) || entry.projectId)));
    setConfirmDelete(false);
    setQuick("");
  }, [open, entry, initial, defaultProjectId, defaultKind]);

  const kind = form.kind ?? "login";

  /** Fill the form from one quick line: an account (email/password…) or a secure note ("Label: secret"). */
  const applyQuick = (text: string) => {
    const q = parseQuick(text);
    if (!q) return false;
    if (q.kind === "login") setForm((f) => ({ ...f, kind: "login", title: f.title || q.title, username: q.username, password: q.password, url: q.url || f.url }));
    else setForm((f) => ({ ...f, kind: "note", title: f.title || q.title, notes: q.notes }));
    setShow(false);
    setQuick("");
    toast(q.kind === "login" ? "Username & password detected" : "Secure note filled");
    return true;
  };
  /** Username field: split a pasted "email/password" into both fields. */
  const applyCredential = (text: string) => {
    const c = parseCredential(text);
    if (!c) return false;
    setForm((f) => ({ ...f, username: c.username, password: c.password, url: c.url ?? f.url }));
    setShow(false);
    toast("Username & password detected");
    return true;
  };
  const set = (k: keyof Secret) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!key) return toast("Vault is locked", "error");
    const title = form.title.trim() || (kind === "login" ? hostOf(form.url) || form.username.trim() : "") || (kind === "login" ? "Account" : "Secure note");
    const payload: Secret = kind === "login" ? { ...form, kind, title } : { kind, title, username: "", password: "", url: "", notes: form.notes };
    setBusy(true);
    try {
      const data = await encryptJson(key, payload);
      const body = { data, projectId: projectId || null };
      if (entry) await api(`/api/vault/${entry.id}`, { method: "PATCH", json: body });
      else await api("/api/vault", { method: "POST", json: body });
      await mutate("/api/vault");
      mutate("/api/projects");
      toast(entry ? "Saved" : kind === "login" ? "Account saved & encrypted" : "Note saved & encrypted");
      onClose();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!entry) return;
    await api(`/api/vault/${entry.id}`, { method: "DELETE" });
    mutate("/api/vault");
    mutate("/api/projects");
    toast("Deleted");
    onClose();
  }

  const titleText = entry ? (kind === "login" ? "Edit account" : "Edit secure note") : kind === "login" ? "New account" : "New secure note";

  return (
    <Modal open={open} onClose={onClose} title={titleText}>
      {confirmDelete ? (
        <div>
          <p className="text-sm text-muted">“{form.title || "This item"}” will be permanently deleted from your vault on all devices.</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button onClick={() => setConfirmDelete(false)}>Cancel</Button>
            <Button variant="danger" onClick={remove}>Delete</Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3.5">
          {!entry && (
            <>
              <div className="rounded-[12px] border border-dashed border-line bg-fg/[0.025] p-2.5">
                  <div className="mb-1.5 flex items-center gap-1.5 text-[12px] font-semibold text-muted">
                    <Sparkles size={13} /> Quick fill
                  </div>
                  <input
                    value={quick}
                    onChange={(e) => setQuick(e.target.value)}
                    onPaste={(e) => {
                      const text = e.clipboardData.getData("text");
                      if (applyQuick(text)) e.preventDefault();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        applyQuick(quick);
                      }
                    }}
                    onBlur={() => quick && parseQuick(quick)?.kind === "login" && applyQuick(quick)}
                    autoFocus={!entry}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="you@mail.com/password  or  Wi-Fi: secret"
                    className="h-9 w-full rounded-[9px] border border-line bg-panel px-3 font-mono text-[16px] outline-none placeholder:font-sans placeholder:text-faint focus:border-fg/30 sm:text-[14px]"
                  />
                  <p className="mt-1.5 text-[11.5px] text-faint">
                    {quick ? (
                      quickParsed ? (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          {quickParsed.kind === "login" ? (
                            <>✓ Account <b>{quickParsed.title}</b> · <span className="font-mono">{quickParsed.username}</span> · password {"•".repeat(Math.min(quickParsed.password.length, 12))}</>
                          ) : (
                            <>✓ Secure note <b>{quickParsed.title}</b></>
                          )}{" "}
                          — press Enter
                        </span>
                      ) : null
                    ) : (
                      "you@mail.com/password → account · “Wi-Fi: secret” → secure note"
                    )}
                  </p>
                </div>
            </>
          )}
          {!entry && (
            <div className="grid grid-cols-2 rounded-full bg-fg/[0.06] p-1 text-[13px] font-medium">
              {(["login", "note"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, kind: k }))}
                  className={clsx("press flex items-center justify-center gap-1.5 rounded-full py-1.5", kind === k ? "bg-panel text-fg shadow-[0_1px_3px_rgba(0,0,0,0.12)] dark:bg-white/15" : "text-muted hover:text-fg")}
                >
                  {k === "login" ? <UserRound size={14} /> : <StickyNote size={14} />} {k === "login" ? "Account" : "Secure note"}
                </button>
              ))}
            </div>
          )}

          {kind === "login" ? (
            <>
              <Field label="Name">
                <Input value={form.title} onChange={set("title")} placeholder="e.g. Gmail, AWS console, Lumen SSO" />
              </Field>
              <Field label="Username or email">
                <Input
                  value={form.username}
                  onChange={set("username")}
                  onPaste={(e) => {
                    if (applyCredential(e.clipboardData.getData("text"))) e.preventDefault();
                  }}
                  onBlur={() => /[\s/|:]/.test(form.username.trim()) && applyCredential(form.username)}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="you@example.com"
                />
              </Field>
              <Field label="Password">
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Input type={show ? "text" : "password"} value={form.password} onChange={set("password")} autoComplete="new-password" spellCheck={false} className="pr-10 font-mono" />
                    <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-1.5 top-1.5 grid h-8 w-8 place-items-center rounded-full text-faint hover:text-fg" aria-label="Toggle visibility">
                      {show ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  <Button type="button" title="Generate a strong password" onClick={() => { setForm((f) => ({ ...f, password: generatePassword(20) })); setShow(true); }} className="h-11 w-11 !px-0">
                    <Wand2 size={16} />
                  </Button>
                </div>
              </Field>
              <Field label="Website (optional)">
                <Input value={form.url} onChange={set("url")} inputMode="url" placeholder="https://" />
              </Field>
            </>
          ) : (
            <>
              <Field label="Title">
                <Input autoFocus value={form.title} onChange={set("title")} placeholder="e.g. Wi-Fi password, bank PIN, recovery codes" />
              </Field>
              <Field label="Secret note">
                <div className="relative">
                  <Textarea
                    rows={6}
                    value={form.notes}
                    onChange={set("notes")}
                    spellCheck={false}
                    placeholder="Anything you want to keep private…"
                    className="pr-10 font-mono"
                    style={show || !entry ? undefined : ({ WebkitTextSecurity: "disc" } as React.CSSProperties)}
                  />
                  {entry && (
                    <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-1.5 top-1.5 grid h-8 w-8 place-items-center rounded-full text-faint hover:text-fg" aria-label="Toggle visibility">
                      {show ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  )}
                </div>
              </Field>
            </>
          )}

          <button type="button" onClick={() => setMore((m) => !m)} className="flex items-center gap-1 text-[13px] font-medium text-muted hover:text-fg">
            <ChevronRight size={14} className={clsx("transition", more && "rotate-90")} /> More options
          </button>
          {more && (
            <div className="space-y-3.5">
              {kind === "login" && (
                <Field label="Notes">
                  <Textarea rows={3} value={form.notes} onChange={set("notes")} placeholder="Security questions, recovery email, anything else…" />
                </Field>
              )}
              <Field label="Link to a project">
                <Select
                  aria-label="Link to a project"
                  value={projectId}
                  onChange={setProjectId}
                  options={[{ value: "", label: "— None —", text: "none" }, ...(projects ?? []).map((p) => ({ value: p.id, label: p.name }))]}
                />
              </Field>
            </div>
          )}

          <p className="flex items-center gap-1.5 text-xs text-faint">
            <ShieldCheck size={13} className="text-emerald-500" /> Encrypted on this device before it&apos;s saved.
          </p>
          <div className="flex items-center gap-2 pt-1">
            {entry && (
              <Button type="button" variant="ghost" onClick={() => setConfirmDelete(true)} className="text-danger hover:!text-danger">
                <Trash2 size={15} /> Delete
              </Button>
            )}
            <div className="ml-auto flex gap-2">
              <Button type="button" onClick={onClose}>Cancel</Button>
              <Button type="submit" variant="primary" loading={busy}>Save</Button>
            </div>
          </div>
        </form>
      )}
    </Modal>
  );
}

/** One compact vault row: icon · name · username / preview · quick copy buttons. Click to edit. */
export function VaultRow({ entry, project, onOpen, highlight }: { entry: VaultEntry; project?: Project; onOpen: () => void; highlight?: boolean }) {
  const copy = useCopy();
  const [reveal, setReveal] = useState(false);
  const kind = secretKind(entry);
  const secret = kind === "login" ? entry.password : entry.notes;
  const host = entry.url ? hostOf(entry.url) : "";

  useEffect(() => {
    if (!reveal) return;
    const t = setTimeout(() => setReveal(false), 15_000);
    return () => clearTimeout(t);
  }, [reveal]);

  const sub = kind === "login" ? entry.username || host || "No username" : reveal ? entry.notes.split("\n")[0] : `Secure note · ${entry.notes.split("\n").filter(Boolean).length || 0} line${entry.notes.split("\n").filter(Boolean).length === 1 ? "" : "s"}`;

  return (
    <li className={clsx("group flex items-center gap-3 rounded-[12px] px-3 py-2.5 transition-colors duration-700 hover:bg-fg/[0.04]", highlight && "bg-amber-400/15")}>
      <button onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border border-line bg-panel">
          {kind === "login" ? host ? <Favicon url={"https://" + host} size={18} /> : <KeyRound size={16} className="text-muted" /> : <StickyNote size={16} className="text-muted" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className="truncate text-[14.5px] font-semibold">{entry.title}</span>
            {project && <span className="hidden truncate rounded-md bg-fg/[0.06] px-1.5 py-0.5 text-[11px] text-muted sm:inline">{project.name}</span>}
          </span>
          <span className={clsx("block truncate text-[13px] text-muted", kind === "login" && "font-mono text-[12.5px]")}>{sub}</span>
        </span>
        {kind === "login" && entry.password && (
          <span className="hidden min-w-0 max-w-[180px] truncate font-mono text-[13px] text-muted md:block">{reveal ? entry.password : "••••••••••"}</span>
        )}
      </button>
      <div className="flex shrink-0 items-center gap-0.5">
        {secret && (
          <IconBtn label={reveal ? "Hide" : "Show"} onClick={() => setReveal((r) => !r)}>
            {reveal ? <EyeOff size={15} /> : <Eye size={15} />}
          </IconBtn>
        )}
        {kind === "login" && entry.username && (
          <IconBtn label="Copy username" onClick={() => copy(entry.username, "Username copied")}>
            <UserRound size={15} />
          </IconBtn>
        )}
        {secret && (
          <IconBtn label={kind === "login" ? "Copy password" : "Copy note"} onClick={() => copy(secret, kind === "login" ? "Password copied" : "Note copied")}>
            <Copy size={15} />
          </IconBtn>
        )}
        {entry.url && (
          <IconBtn label="Open website" onClick={() => window.open(/^https?:\/\//.test(entry.url) ? entry.url : "https://" + entry.url, "_blank", "noopener,noreferrer")}>
            <ExternalLink size={15} />
          </IconBtn>
        )}
      </div>
    </li>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} title={label} aria-label={label} className="press grid h-8 w-8 place-items-center rounded-full text-muted transition hover:bg-fg/[0.07] hover:text-fg">
      {children}
    </button>
  );
}
