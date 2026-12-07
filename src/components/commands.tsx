"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import useSWR, { mutate } from "swr";
import clsx from "clsx";
import { Check, ClipboardPaste, Copy, MoreHorizontal, Pencil, Pin, PinOff, Plus, Sparkles, SquareTerminal, Terminal, Trash2, X } from "lucide-react";
import { Button, Divider, Field, Input, MenuItem, Modal, Popover, Textarea } from "./ui/primitives";
import { useToast } from "./ui/toast";
import { api } from "@/lib/api";
import {
  KIND_META,
  KINDS,
  parseCommands,
  planImport,
  sessionId,
  type Command,
  type CommandInput,
  type CommandKind,
  type ImportCounts,
  importBody,
} from "@/lib/commands";

export const COMMANDS_KEY = "/api/commands";
export const useCommands = () => useSWR<Command[]>(COMMANDS_KEY);

export const KIND_ICON: Record<CommandKind, typeof Terminal> = { session: SquareTerminal, skill: Sparkles, other: Terminal };
export const KIND_TONE: Record<CommandKind, string> = {
  session: "bg-indigo-500/12 text-indigo-500",
  skill: "bg-amber-500/14 text-amber-600 dark:text-amber-400",
  other: "bg-fg/[0.06] text-muted",
};

/** Copy a saved command and remember when (for "Recent" order). */
export function useCopyCommand() {
  const toast = useToast();
  return useCallback(
    async (c: Command) => {
      try {
        await navigator.clipboard.writeText(c.command);
      } catch {
        toast("Couldn't copy", "error");
        return false;
      }
      toast(`Copied · ${c.name}`);
      const now = new Date().toISOString();
      mutate<Command[]>(COMMANDS_KEY, (list) => list?.map((x) => (x.id === c.id ? { ...x, copiedAt: now } : x)), { revalidate: false });
      api(`/api/commands/${c.id}`, { method: "PATCH", json: { copied: true } }).catch(() => {});
      return true;
    },
    [toast],
  );
}

/** `claude --resume fd50e7d7-…` with the part you recognise (first 8 of the id) emphasised. */
export function CommandText({ command, className }: { command: string; className?: string }) {
  const id = sessionId(command);
  if (!id) return <code className={clsx("font-mono", className)}>{command}</code>;
  const at = command.indexOf(id);
  return (
    <code className={clsx("font-mono", className)}>
      <span className="text-faint">{command.slice(0, at)}</span>
      <span className="font-semibold text-fg">{id.slice(0, 8)}</span>
      <span className="text-faint">{id.slice(8)}</span>
      <span className="text-faint">{command.slice(at + id.length)}</span>
    </code>
  );
}

export function CommandRow({ c, onEdit }: { c: Command; onEdit: () => void }) {
  const copy = useCopyCommand();
  const [copied, setCopied] = useState(false);
  const [menu, setMenu] = useState(false);
  const toast = useToast();
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(t);
  }, [copied]);
  const Icon = KIND_ICON[c.kind];
  const doCopy = async () => setCopied(await copy(c));
  const patch = async (data: Partial<Command>) => {
    mutate<Command[]>(COMMANDS_KEY, (l) => l?.map((x) => (x.id === c.id ? { ...x, ...data } : x)), { revalidate: false });
    await api(`/api/commands/${c.id}`, { method: "PATCH", json: data }).catch(() => toast("Couldn't save", "error"));
    mutate(COMMANDS_KEY);
  };
  const remove = async () => {
    setMenu(false);
    mutate<Command[]>(COMMANDS_KEY, (l) => l?.filter((x) => x.id !== c.id), { revalidate: false });
    await api(`/api/commands/${c.id}`, { method: "DELETE" }).catch(() => toast("Couldn't delete", "error"));
    mutate(COMMANDS_KEY);
  };

  return (
    <li className="group relative flex items-center gap-1 rounded-[12px] pr-1.5 transition hover:bg-fg/[0.035]">
      <button onClick={doCopy} title="Click to copy" className="press flex min-w-0 flex-1 items-start gap-3 px-2.5 py-2.5 text-left">
        <span className={clsx("mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-[9px]", KIND_TONE[c.kind])}>
          <Icon size={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[14.5px] font-semibold tracking-[-0.01em]">{c.name}</span>
            {c.pinned && <Pin size={11} className="shrink-0 text-faint" />}
          </span>
          <CommandText command={c.command} className="mt-0.5 block truncate text-[12.5px]" />
          {c.note && <span className="mt-0.5 block truncate text-[12.5px] text-muted">{c.note}</span>}
        </span>
      </button>
      <button
        onClick={doCopy}
        aria-label={`Copy ${c.name}`}
        className={clsx(
          "press flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium transition",
          copied ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" : "bg-fg/[0.06] text-muted hover:bg-accent hover:text-on-accent",
        )}
      >
        {copied ? <Check size={14} strokeWidth={2.5} /> : <Copy size={14} />}
        <span className="hidden sm:inline">{copied ? "Copied" : "Copy"}</span>
      </button>
      <div className="relative">
        <Button variant="ghost" size="icon" onClick={() => setMenu((v) => !v)} aria-label="More">
          <MoreHorizontal size={16} />
        </Button>
        <Popover open={menu} onClose={() => setMenu(false)} className="right-0 top-9 w-48">
          <MenuItem icon={Pencil} onClick={() => { setMenu(false); onEdit(); }}>Edit</MenuItem>
          <MenuItem icon={c.pinned ? PinOff : Pin} onClick={() => { setMenu(false); patch({ pinned: !c.pinned }); }}>
            {c.pinned ? "Unpin" : "Pin to top"}
          </MenuItem>
          <Divider />
          <MenuItem icon={Trash2} danger onClick={remove}>Delete</MenuItem>
        </Popover>
      </div>
    </li>
  );
}

function KindPicker({ value, onChange }: { value: CommandKind; onChange: (k: CommandKind) => void }) {
  return (
    <div className="flex rounded-full bg-fg/[0.06] p-0.5 text-[13px] font-medium">
      {KINDS.map((k) => {
        const I = KIND_ICON[k];
        return (
          <button
            type="button"
            key={k}
            onClick={() => onChange(k)}
            className={clsx("press flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full", value === k ? "bg-accent text-on-accent" : "text-muted hover:text-fg")}
          >
            <I size={14} /> {KIND_META[k].label}
          </button>
        );
      })}
    </div>
  );
}

export function CommandDialog({ open, onClose, command, defaultKind }: { open: boolean; onClose: () => void; command?: Command; defaultKind?: CommandKind }) {
  const toast = useToast();
  const [form, setForm] = useState<CommandInput>({ kind: "session", name: "", command: "", note: "" });
  const [kindTouched, setKindTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setForm(command ? { kind: command.kind, name: command.name, command: command.command, note: command.note } : { kind: defaultKind ?? "session", name: "", command: "", note: "" });
    setKindTouched(!!command || !!defaultKind);
  }, [open, command, defaultKind]);
  const set = (p: Partial<CommandInput>) => setForm((f) => ({ ...f, ...p }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (command) await api(`/api/commands/${command.id}`, { method: "PATCH", json: form });
      else await api("/api/commands", { method: "POST", json: form });
      await mutate(COMMANDS_KEY);
      toast(command ? "Saved" : "Command added");
      onClose();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={command ? "Edit command" : "New command"}>
      <form onSubmit={save} className="space-y-4">
        <KindPicker value={form.kind} onChange={(kind) => { setKindTouched(true); set({ kind }); }} />
        <Field label="Name">
          <Input autoFocus={!command} value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="project-note" maxLength={120} />
        </Field>
        <Field label="Command" hint="Copied exactly as written.">
          <Textarea
            value={form.command}
            onChange={(e) => {
              const v = e.target.value;
              // Guess the type from what's typed until the user picks one.
              set({ command: v, ...(kindTouched ? {} : { kind: v.trim().startsWith("/") ? "skill" : sessionId(v) || /^claude\s/.test(v.trim()) ? "session" : "other" }) });
            }}
            placeholder="claude --resume 746e94d7-e201-4637-b2e5-36b103562496"
            rows={2}
            spellCheck={false}
            className="font-mono !text-[14px]"
          />
        </Field>
        <Field label="Note (optional)">
          <Textarea value={form.note} onChange={(e) => set({ note: e.target.value })} placeholder="What it's for, where to run it…" rows={2} />
        </Field>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy} disabled={!form.name.trim() || !form.command.trim()}>
            {command ? "Save" : "Add"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

const ACTION_CHIP = {
  new: ["New", "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"],
  update: ["Update", "bg-sky-500/15 text-sky-600 dark:text-sky-400"],
  same: ["Saved", "bg-fg/[0.06] text-faint"],
  dupe: ["Duplicate", "bg-fg/[0.06] text-faint"],
} as const;

const PASTE_EXAMPLE = `**project-note:**
claude --resume 746e94d7-e201-4637-b2e5-36b103562496

/brainstorming — design before code`;

/** Paste a whole list; it is split into commands you can check before saving. */
export function PasteDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const { data: existing } = useCommands();
  const [text, setText] = useState("");
  const [removed, setRemoved] = useState<Set<number>>(new Set());
  const [kinds, setKinds] = useState<Record<number, CommandKind>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setText("");
    setRemoved(new Set());
    setKinds({});
  }, [open]);

  const rows = useMemo(() => parseCommands(text).map((r, i) => ({ ...r, kind: kinds[i] ?? r.kind })), [text, kinds]);
  const plan = useMemo(() => planImport(rows, existing ?? []), [rows, existing]);
  const kept = plan.map((p, i) => ({ ...p, i })).filter((p) => !removed.has(p.i));
  const toSave = kept.filter((p) => p.action === "new" || p.action === "update");
  const n = (a: string) => kept.filter((p) => p.action === a).length;

  const cycle = (i: number, k: CommandKind) => setKinds((m) => ({ ...m, [i]: KINDS[(KINDS.indexOf(k) + 1) % KINDS.length] }));

  const save = async () => {
    setBusy(true);
    try {
      const r = await api<ImportCounts>("/api/commands/import", { method: "POST", json: importBody(kept, existing ?? []) });
      await mutate(COMMANDS_KEY);
      toast([r.created && `${r.created} added`, r.updated && `${r.updated} updated`].filter(Boolean).join(" · ") || "Nothing new");
      onClose();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Paste commands" wide>
      <div className="space-y-3">
        <Textarea
          autoFocus
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setRemoved(new Set());
            setKinds({});
          }}
          rows={rows.length ? 5 : 9}
          spellCheck={false}
          placeholder={"Paste your list — names and commands, one after another:\n\n" + PASTE_EXAMPLE}
          className="font-mono !text-[13px] leading-relaxed"
        />
        {text.trim() && rows.length === 0 && <p className="text-[13px] text-muted">No commands found. Lines like <code className="font-mono">claude --resume …</code>, <code className="font-mono">/skill-name</code> or <code className="font-mono">name: command</code> are picked up.</p>}
        {rows.length > 0 && (
          <>
            <div className="flex flex-wrap items-center gap-1.5 text-[12px] font-medium">
              <span className="mr-1 text-muted">{kept.length} found</span>
              {(["new", "update", "same", "dupe"] as const).map((a) =>
                n(a) ? (
                  <span key={a} className={clsx("rounded-full px-2 py-0.5", ACTION_CHIP[a][1])}>
                    {n(a)} {ACTION_CHIP[a][0].toLowerCase()}
                  </span>
                ) : null,
              )}
            </div>
            <ul className="scroll-thin max-h-[38vh] divide-y divide-line overflow-y-auto rounded-[12px] border border-line bg-panel">
              {plan.map((p, i) => {
                if (removed.has(i)) return null;
                const I = KIND_ICON[p.row.kind];
                return (
                  <li key={i} className={clsx("flex items-center gap-2.5 px-2.5 py-2", (p.action === "same" || p.action === "dupe") && "opacity-55")}>
                    <button
                      type="button"
                      onClick={() => cycle(i, p.row.kind)}
                      title={`${KIND_META[p.row.kind].label} — click to change`}
                      className={clsx("press grid h-7 w-7 shrink-0 place-items-center rounded-[8px]", KIND_TONE[p.row.kind])}
                    >
                      <I size={14} />
                    </button>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-semibold">{p.row.name}</span>
                      <CommandText command={p.row.command} className="block truncate text-[12px]" />
                    </span>
                    <span className={clsx("shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold", ACTION_CHIP[p.action][1])}>{ACTION_CHIP[p.action][0]}</span>
                    <button
                      type="button"
                      onClick={() => setRemoved((s) => new Set(s).add(i))}
                      aria-label="Skip this one"
                      className="press grid h-7 w-7 shrink-0 place-items-center rounded-full text-faint hover:bg-fg/[0.06] hover:text-fg"
                    >
                      <X size={14} />
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="text-[12px] text-faint">A name you already saved gets its command updated — handy when a project has a new session id. Click an icon to change its type.</p>
          </>
        )}
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" loading={busy} disabled={!toSave.length} onClick={save}>
            <ClipboardPaste size={15} /> {toSave.length ? `Save ${toSave.length}` : "Save"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/**
 * One line, Enter: "plugin-claude: claude --resume <id>" (or "name <id>", "/skill — note", a bare command…).
 * What will be saved shows underneath as you type; a name you already have gets its command updated.
 */
export function QuickAddCommand({ onPasteList }: { onPasteList: () => void }) {
  const toast = useToast();
  const { data: existing } = useCommands();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const plan = useMemo(() => planImport(parseCommands(text), existing ?? []), [text, existing]);
  const toSave = plan.filter((p) => p.action === "new" || p.action === "update");

  const save = async () => {
    if (!toSave.length || busy) return;
    setBusy(true);
    try {
      await api<ImportCounts>("/api/commands/import", { method: "POST", json: importBody(plan, existing ?? []) });
      await mutate(COMMANDS_KEY);
      const one = toSave.length === 1 ? toSave[0] : null;
      toast(one ? `${one.action === "update" ? "Updated" : "Saved"} · ${one.row.name}` : `Saved ${toSave.length} commands`);
      setText("");
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  const typed = text.trim();
  return (
    <div className="px-1.5 pb-1.5 pt-1.5">
      <div className="flex items-center gap-2 rounded-[12px] border border-line bg-panel pl-3 pr-1.5 focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/15">
        <Plus size={16} className="shrink-0 text-faint" />
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              save();
            } else if (e.key === "Escape") setText("");
          }}
          onPaste={(e) => {
            // A multi-line paste goes in whole (an <input> would flatten it to one line).
            const t = e.clipboardData.getData("text");
            if (t.includes("\n")) {
              e.preventDefault();
              setText(t);
            }
          }}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          placeholder="name: claude --resume <id>   ·   /skill — note   ·   any command"
          aria-label="Add a command"
          className="h-11 min-w-0 flex-1 bg-transparent font-mono text-[16px] outline-none placeholder:font-sans placeholder:text-faint sm:text-[13.5px]"
        />
        {typed ? (
          <Button size="sm" variant="primary" loading={busy} disabled={!toSave.length} onClick={save} className="shrink-0">
            {toSave.length > 1 ? `Save ${toSave.length}` : toSave[0]?.action === "update" ? "Update" : "Save"}
            <kbd className="hidden rounded bg-white/20 px-1 font-sans text-[10.5px] sm:inline">↵</kbd>
          </Button>
        ) : (
          <button onClick={onPasteList} className="press hidden shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[12px] text-faint hover:bg-fg/[0.06] hover:text-fg sm:flex">
            <ClipboardPaste size={13} /> Paste a list
          </button>
        )}
      </div>
      {typed && (
        <div className="mt-1.5 space-y-1 px-1" aria-live="polite">
          {plan.length === 0 ? (
            <p className="px-1 text-[12.5px] text-muted">
              Add the command after the name, e.g. <code className="font-mono">{typed.slice(0, 30)}: claude --resume …</code>
            </p>
          ) : (
            <>
              {plan.slice(0, 4).map((p, i) => {
                const I = KIND_ICON[p.row.kind];
                return (
                  <div key={i} className={clsx("flex items-center gap-2.5 rounded-[10px] bg-fg/[0.035] px-2 py-1.5", (p.action === "same" || p.action === "dupe") && "opacity-60")}>
                    <span className={clsx("grid h-6 w-6 shrink-0 place-items-center rounded-[7px]", KIND_TONE[p.row.kind])}><I size={13} /></span>
                    <span className="shrink-0 text-[13px] font-semibold">{p.row.name}</span>
                    <CommandText command={p.row.command} className="min-w-0 flex-1 truncate text-[12px]" />
                    <span className={clsx("shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold", ACTION_CHIP[p.action][1])}>
                      {p.action === "same" ? "Already saved" : ACTION_CHIP[p.action][0]}
                    </span>
                  </div>
                );
              })}
              {plan.length > 4 && <p className="px-1 text-[12px] text-faint">+{plan.length - 4} more</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
