"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import {
  Blocks, ChevronLeft, PanelLeftOpen, Copy, Download, ExternalLink, Eye, EyeOff, Folder, Rows3, Sparkles, SquareDashed, Users, ImagePlus, KeyRound, Lock, LockOpen, Pencil, Pin, PinOff, SquarePen, Trash2, Type,
} from "lucide-react";
import { Button, MenuItem, Popover } from "../ui/primitives";
import { useCopy } from "../ui/toast";
import { useVault } from "../vault-context";
import { ToolButton } from "./note-list";
import { longDate, noteTitle, type NoteRef } from "./model";
import { isUrlLike, safeHref } from "@/lib/parse";
import { Favicon, useLinkMeta } from "../link-meta";
import { LiveEditor, blockCommand, lockCommand } from "./live-editor";
import { useVaultGate } from "./vault-gate";
import { maskLocks, openLock, sealLock } from "@/lib/inline-lock";
import { toggleUiPref } from "@/lib/ui-prefs";
import { stripBlockMarkers } from "@/lib/blocks";
import { api, secretKind, type Item, type Secret, type VaultEntry } from "@/lib/api";
import { encryptJson } from "@/lib/crypto";
import { mutate } from "swr";
import { FileImg, FileLink } from "../file-img";

type Props = {
  note: NoteRef | null;
  projectName: string;
  sections: string[];
  fresh: boolean;
  onBack: () => void;
  onSave: (item: Item, patch: Partial<Item>) => Promise<void>;
  onDelete: (note: NoteRef) => void;
  onNewSecret: () => void;
  onAttach: (files: File[]) => void;
  onEditSecret: (entry: VaultEntry) => void;
  onAutoClean: (item: Item) => void;
  onShare: (item: Item) => void;
  /** Move the whole note into the vault as a locked note (latest title + text, already saved). */
  onLockNote: (item: Item, now: { label: string; content: string }) => void;
  /** Move a locked note back to an ordinary note. */
  onUnlockNote: (entry: VaultEntry) => void;
};

type EditorApi = { flush: () => Promise<void>; current: () => { label: string; content: string } };

export function NoteDetail(p: Props) {
  const { note } = p;
  const copy = useCopy();
  const { lock } = useVault();
  const fileRef = useRef<HTMLInputElement>(null);
  const [formatMenu, setFormatMenu] = useState(false);
  const [blockMenu, setBlockMenu] = useState(false);
  const [lockMenu, setLockMenu] = useState(false);
  const editorApi = useRef<EditorApi | null>(null);
  const item = note?.kind === "item" ? note.item : null;
  // Each note opens at its top (otherwise it inherits the previous note's scroll offset).
  const scrollRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [note?.id]);
  const href = item?.type === "link" ? safeHref(item.content) : null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Toolbar */}
      <div className="flex items-center gap-0.5 border-b border-line px-2 py-2">
        <button onClick={p.onBack} className="press flex h-9 items-center gap-0.5 rounded-[8px] pr-2 text-[16px] font-medium md:hidden">
          <ChevronLeft size={24} /> <span className="max-w-[40vw] truncate">{p.projectName}</span>
        </button>
        <button
          type="button"
          onClick={() => toggleUiPref("nolist", false)}
          title="Show note list (⌘⇧\\)"
          aria-label="Show note list"
          className="press hidden h-8 w-8 shrink-0 place-items-center rounded-[8px] text-muted hover:bg-fg/[0.07] hover:text-fg md:nolist:grid"
        >
          <PanelLeftOpen size={16} />
        </button>
        <div className="flex-1" />
        {note && (
          <>
            <ToolButton label="Delete" onClick={() => p.onDelete(note)}>
              <Trash2 size={17} />
            </ToolButton>
            {item && (
              <ToolButton label={item.pinned ? "Unpin" : "Pin"} active={item.pinned} onClick={() => p.onSave(item, { pinned: !item.pinned })}>
                {item.pinned ? <PinOff size={17} /> : <Pin size={17} />}
              </ToolButton>
            )}
            {item && item.type !== "image" && (
              <div className="relative">
                <ToolButton label="Format" onClick={() => setFormatMenu((m) => !m)} active={item.type === "code"}>
                  <Type size={17} />
                </ToolButton>
                <Popover open={formatMenu} onClose={() => setFormatMenu(false)} className="right-0 top-10 w-44">
                  <MenuItem checked={item.type !== "code"} onClick={() => { setFormatMenu(false); p.onSave(item, { type: isUrlLike(item.content.trim()) ? "link" : "text" }); }}>Body text</MenuItem>
                  <MenuItem checked={item.type === "code"} onClick={() => { setFormatMenu(false); p.onSave(item, { type: "code" }); }}>Monospaced</MenuItem>
                </Popover>
              </div>
            )}
            {item && (item.type === "text" || item.type === "link") && (
              <div className="relative">
                <ToolButton label="Colour blocks" onClick={() => setBlockMenu((m) => !m)} active={/^:::\s*\S/m.test(item.content)}>
                  <Blocks size={17} />
                </ToolButton>
                <Popover open={blockMenu} onClose={() => setBlockMenu(false)} className="right-0 top-10 w-64">
                  <MenuItem icon={SquareDashed} onClick={() => { setBlockMenu(false); blockCommand("wrap"); }}>
                    <span className="flex w-full items-center justify-between">Wrap paragraph in block <kbd className="text-[11px] text-faint">⌘⇧B</kbd></span>
                  </MenuItem>
                  <MenuItem icon={Rows3} onClick={() => { setBlockMenu(false); blockCommand("split"); }}>
                    Split note into colour blocks
                  </MenuItem>
                  <p className="px-2.5 pb-1.5 pt-1 text-[11.5px] leading-snug text-faint">Hover a block to change its background or text colour.</p>
                </Popover>
              </div>
            )}
            {item && (
              <ToolButton label={item._count?.shares ? `Shared with ${item._count.shares}` : "Share with someone"} onClick={() => p.onShare(item)} active={!!item._count?.shares}>
                <span className="relative">
                  <Users size={17} />
                  {!!item._count?.shares && <span className="absolute -right-2 -top-1.5 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-accent px-0.5 text-[9px] font-semibold text-on-accent">{item._count.shares}</span>}
                </span>
              </ToolButton>
            )}
            {item && item.type !== "image" && item.content.trim() && (
              <ToolButton label="Auto clean — split this note into Links, Keys, Accounts…" onClick={() => p.onAutoClean(item)}>
                <Sparkles size={17} />
              </ToolButton>
            )}
            {item && item.type !== "image" && (
              <div className="relative">
                <ToolButton label="Lock" onClick={() => setLockMenu((m) => !m)} active={item.content.includes("[[lock:")}>
                  <Lock size={17} />
                </ToolButton>
                <Popover open={lockMenu} onClose={() => setLockMenu(false)} className="right-0 top-10 w-72">
                  {item.type !== "code" && (
                    <MenuItem icon={Lock} onClick={() => { setLockMenu(false); lockCommand(); }}>
                      <span className="flex w-full items-center justify-between">Lock selected text <kbd className="text-[11px] text-faint">⌘⇧L</kbd></span>
                    </MenuItem>
                  )}
                  <MenuItem
                    icon={KeyRound}
                    onClick={async () => {
                      setLockMenu(false);
                      const api = editorApi.current;
                      await api?.flush();
                      p.onLockNote(item, api?.current() ?? { label: item.label, content: item.content });
                    }}
                  >
                    Lock whole note
                  </MenuItem>
                  <p className="px-2.5 pb-1.5 pt-1 text-[11.5px] leading-snug text-faint">Locked text stays hidden until you unlock with your password or Touch ID. Click it to show, copy or unlock.</p>
                </Popover>
              </div>
            )}
            {item && item.type !== "image" && (
              <ToolButton label="Copy content" onClick={() => copy(maskLocks(stripBlockMarkers(item.content)))}>
                <Copy size={17} />
              </ToolButton>
            )}
            {href && (
              <ToolButton label="Open link" onClick={() => window.open(href, "_blank", "noopener,noreferrer")}>
                <ExternalLink size={17} />
              </ToolButton>
            )}
            {note.kind === "secret" && note.entry && (
              <ToolButton label="Lock now" onClick={lock}>
                <Lock size={17} />
              </ToolButton>
            )}
            <span className="mx-1 h-5 w-px bg-line" />
          </>
        )}
        <ToolButton label="Add image" onClick={() => fileRef.current?.click()}>
          <ImagePlus size={17} />
        </ToolButton>
        <ToolButton label="New secret" onClick={p.onNewSecret}>
          <KeyRound size={17} />
        </ToolButton>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) p.onAttach(Array.from(e.target.files));
            e.target.value = "";
          }}
        />
      </div>

      {/* Body */}
      <div ref={scrollRef} className="scroll-thin min-h-0 flex-1 overflow-y-auto [overflow-anchor:none]">
        {!note ? (
          <div className="grid h-full place-items-center p-10 text-center text-[15px] text-faint">
            <div>
              <SquarePen size={40} strokeWidth={1.2} className="mx-auto mb-3 opacity-60" />
              No note selected
            </div>
          </div>
        ) : note.kind === "secret" ? (
          <SecretView key={note.id} note={note} onEdit={p.onEditSecret} onUnlockNote={p.onUnlockNote} />
        ) : (
          <ItemEditor key={note.id} item={note.item} sections={p.sections} fresh={p.fresh} onSave={p.onSave} onAttach={p.onAttach} apiRef={editorApi} />
        )}
      </div>
    </div>
  );
}

/* ---------------- Item editor (autosave) ---------------- */

function ItemEditor({
  item,
  sections,
  fresh,
  onSave,
  onAttach,
  apiRef,
}: {
  item: Item;
  sections: string[];
  fresh: boolean;
  onSave: (item: Item, patch: Partial<Item>) => Promise<void>;
  onAttach: (files: File[]) => void;
  apiRef: React.MutableRefObject<EditorApi | null>;
}) {
  const [label, setLabel] = useState(item.label);
  const [content, setContent] = useState(item.content);
  const [section, setSection] = useState(item.section);
  const [status, setStatus] = useState<"" | "saving" | "saved">("");
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const pending = useRef<Partial<Item> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const itemRef = useRef(item);
  itemRef.current = item;

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    const patch = pending.current;
    pending.current = null;
    if (!patch) return;
    setStatus("saving");
    await onSave(itemRef.current, patch);
    setStatus("saved");
  }, [onSave]);

  const queue = (patch: Partial<Item>) => {
    pending.current = { ...pending.current, ...patch };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 600);
  };

  // Flush unsaved edits when switching notes or leaving the page.
  useEffect(() => () => void flush(), [flush]);

  const latest = useRef({ label, content });
  latest.current = { label, content };
  useEffect(() => {
    apiRef.current = { flush, current: () => latest.current };
    return () => {
      apiRef.current = null;
    };
  }, [apiRef, flush]);

  // Quick lock: may ask to unlock the vault first.
  const { need, gate, unlocked } = useVaultGate("Unlock to lock text");
  const locks = useMemo(
    () => ({
      seal: async (text: string) => {
        const k = await need();
        return k ? sealLock(k, text) : null;
      },
      // Unlocking once opens every locked part (and locked note) until the page is reloaded or the vault locks.
      open: async (sealed: string) => {
        const k = await need({ title: "Show locked text", text: "Enter your account password to see what's locked here." });
        return k ? openLock(k, sealed) : null;
      },
      ready: unlocked,
    }),
    [need, unlocked],
  );

  const onContent = (v: string) => {
    setContent(v);
    const patch: Partial<Item> = { content: v };
    if (item.type !== "image" && item.type !== "code") {
      const single = v.trim() && !v.trim().includes("\n");
      patch.type = single && isUrlLike(v.trim()) ? "link" : "text";
    }
    queue(patch);
  };

  const href = item.type === "link" ? safeHref(content) : null;
  const sectionList = useMemo(() => sections.filter(Boolean), [sections]);


  return (
    <article className="px-4 pb-10 pt-2.5 md:px-5">
      <div className="mb-2 flex items-center justify-center gap-2 text-[11.5px] text-faint">
        <span>{longDate(item.updatedAt)}</span>
        {status && <span className="transition-opacity">· {status === "saving" ? "Saving…" : "Saved"}</span>}
      </div>

      <div className="mb-1.5 flex items-center gap-2">
        <Folder size={13} className="text-faint" />
        <input
          list="note-sections"
          value={section}
          onChange={(e) => {
            setSection(e.target.value);
            queue({ section: e.target.value });
          }}
          placeholder="No section"
          className="h-6 w-40 rounded-[6px] bg-fg/[0.05] px-2 text-[12px] text-muted outline-none placeholder:text-faint focus:ring-2 focus:ring-fg/15"
        />
        <datalist id="note-sections">{sectionList.map((s) => <option key={s} value={s} />)}</datalist>
      </div>

      <input
        autoFocus={fresh}
        value={label}
        onChange={(e) => {
          setLabel(e.target.value);
          queue({ label: e.target.value });
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            bodyRef.current?.focus();
          }
        }}
        placeholder={item.type === "image" ? "Image title" : "Title"}
        className="w-full bg-transparent text-[22px] font-bold leading-tight tracking-[-0.02em] outline-none placeholder:text-fg/25"
      />

      {item.type === "image" ? (
        <figure className="mt-3">
          <FileImg id={item.content} alt={label} className="max-h-[70vh] min-h-24 w-full rounded-[10px] object-contain ring-1 ring-line" />
          <FileLink id={item.content} name={label || "image"} className="mt-3 inline-flex items-center gap-1.5 text-[14px] font-medium hover:underline">
            <Download size={14} /> Download
          </FileLink>
        </figure>
      ) : (
        <>
          {/* Always-editable: styling (links, `code`, ```blocks```) renders live under the caret. */}
          <LiveEditor
            ref={bodyRef}
            value={content}
            onChange={onContent}
            onKeyDown={codeKeys}
            wholeCode={item.type === "code"}
            locks={locks}
            onPaste={(e) => {
              const files = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
              if (files.length) {
                e.preventDefault();
                onAttach(files);
              }
            }}
            placeholder="Start writing, paste a link, or type ``` for a code block…"
          />
          {href && (
            <div className="mt-3">
              <Bookmark href={href} />
            </div>
          )}
          {gate}
        </>
      )}
    </article>
  );
}

/**
 * Discord/ClickUp-like typing helpers:
 * - Enter after an opening ```lang line inserts the closing fence and puts the caret inside
 * - Tab inside a fenced block indents with two spaces
 * - ⌘/Ctrl+E wraps the selection in `inline code` (or a fenced block when it spans lines)
 */
function codeKeys(e: React.KeyboardEvent<HTMLTextAreaElement>) {
  const el = e.currentTarget;
  const { value, selectionStart: a, selectionEnd: b } = el;
  const before = value.slice(0, a);
  const fencesBefore = (before.match(/```/g) ?? []).length;
  if (e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.ctrlKey && a === b) {
    const line = before.slice(before.lastIndexOf("\n") + 1);
    if (/^\s*```[\w+#.-]*\s*$/.test(line) && fencesBefore % 2 === 1 && !value.slice(a).includes("```")) {
      e.preventDefault();
      insertText(el, "\n\n```", a + 1);
    }
  } else if (e.key === "Tab" && !e.shiftKey && fencesBefore % 2 === 1) {
    e.preventDefault();
    insertText(el, "  ");
  } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "e") {
    e.preventDefault();
    const sel = value.slice(a, b);
    if (sel.includes("\n")) insertText(el, "```\n" + sel + "\n```", a + 4 + sel.length);
    else insertText(el, "`" + sel + "`", sel ? a + sel.length + 2 : a + 1);
  }
}

/**
 * Replace the textarea's selection natively so the caret lands correctly *before* React re-renders
 * (and ⌘Z still works). React picks the change up through the normal input event.
 */
function insertText(el: HTMLTextAreaElement, text: string, caret?: number) {
  const start = el.selectionStart;
  el.focus();
  const ok = typeof document.execCommand === "function" && document.execCommand("insertText", false, text);
  if (!ok) {
    const next = el.value.slice(0, start) + text + el.value.slice(el.selectionEnd);
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(el, next);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }
  const at = caret ?? start + text.length;
  el.setSelectionRange(at, at);
}

/** Notion-style bookmark: favicon, page title, host + path. */
function Bookmark({ href }: { href: string }) {
  const { data } = useLinkMeta(href);
  const u = new URL(href);
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className="press flex items-center gap-3 rounded-[10px] border border-line bg-fg/[0.03] p-2.5 transition hover:bg-fg/[0.06]"
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[9px] border border-line bg-panel">
        <Favicon url={href} size={22} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-semibold">{data?.title || u.hostname}</span>
        <span className="block truncate text-[12.5px] text-faint">
          {data?.site && data.site !== u.hostname.replace(/^www\./, "") ? `${data.site} · ` : ""}
          {u.hostname + (u.pathname === "/" ? "" : u.pathname)}
        </span>
      </span>
      <ExternalLink size={15} className="shrink-0 text-faint" />
    </a>
  );
}

/* ---------------- Secret (locked note) ---------------- */

function SecretView({ note, onEdit, onUnlockNote }: { note: Extract<NoteRef, { kind: "secret" }>; onEdit: (e: VaultEntry) => void; onUnlockNote: (e: VaultEntry) => void }) {
  const { unlock } = useVault();
  const copy = useCopy();
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reveal, setReveal] = useState(false);
  const e = note.entry;

  useEffect(() => {
    if (!reveal) return;
    const t = setTimeout(() => setReveal(false), 20_000);
    return () => clearTimeout(t);
  }, [reveal]);

  if (!e) {
    return (
      <form
        onSubmit={async (ev) => {
          ev.preventDefault();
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
        }}
        className="mx-auto flex h-full max-w-xs flex-col items-center justify-center px-6 py-16 text-center"
      >
        <div className="mb-4 grid h-16 w-16 place-items-center rounded-full bg-fg/[0.07]">
          <Lock size={28} />
        </div>
        <h2 className="text-[19px] font-semibold">This note is locked.</h2>
        <p className="mt-1 text-[14px] text-muted">Enter your account password to view locked notes.</p>
        <input
          type="password"
          autoFocus
          autoComplete="current-password"
          value={pw}
          onChange={(ev) => setPw(ev.target.value)}
          placeholder="Password"
          className="mt-5 h-10 w-full rounded-[9px] border border-line bg-panel px-3 text-center text-[16px] outline-none focus:border-fg/40 focus:ring-4 focus:ring-fg/10"
        />
        {error && <p className="mt-2 text-[13px] text-danger">{error}</p>}
        <Button type="submit" variant="secondary" loading={busy} className="mt-3">
          View Note
        </Button>
      </form>
    );
  }

  const field = (label: string, value: string, opts?: { secret?: boolean; mono?: boolean }) =>
    value ? (
      <div className="flex items-center gap-3 border-b border-line py-3">
        <span className="w-24 shrink-0 text-[13px] text-faint">{label}</span>
        <span className={clsx("min-w-0 flex-1 truncate text-[16px]", opts?.mono && "font-mono text-[14px]", opts?.secret && !reveal && "tracking-[0.2em]")}>
          {opts?.secret && !reveal ? "•".repeat(12) : value}
        </span>
        {opts?.secret && (
          <button onClick={() => setReveal((r) => !r)} className="grid h-8 w-8 place-items-center rounded-full text-faint hover:bg-fg/[0.06] hover:text-fg" aria-label="Reveal">
            {reveal ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        )}
        <button onClick={() => copy(value, `${label} copied`)} className="grid h-8 w-8 place-items-center rounded-full text-faint hover:bg-fg/[0.06] hover:text-fg" aria-label={`Copy ${label}`}>
          <Copy size={15} />
        </button>
      </div>
    ) : null;

  if (secretKind(e) === "note") return <LockedNoteEditor entry={e} onUnlockNote={onUnlockNote} />;

  return (
    <article className="px-4 pb-10 pt-2.5 md:px-5">
      <div className="mb-2 flex items-center justify-center gap-1.5 text-[11.5px] text-faint">
        <LockOpen size={12} /> {longDate(note.updatedAt)} · end-to-end encrypted
      </div>
      <div className="flex items-start gap-3">
        <h1 className="min-w-0 flex-1 text-[22px] font-bold leading-tight tracking-[-0.02em]">{noteTitle(note)}</h1>
        <Button size="sm" onClick={() => onEdit(e)}>
          <Pencil size={14} /> Edit
        </Button>
      </div>
      <div className="mt-4">
        {field("Username", e.username, { mono: true })}
        {field("Password", e.password, { secret: true, mono: true })}
        {field("Website", e.url)}
      </div>
      {e.notes && <p className="mt-4 whitespace-pre-wrap text-[16px] leading-relaxed text-muted">{e.notes}</p>}
    </article>
  );
}

/**
 * A locked note, once the vault is open: edited right here like any note (title + live editor), autosaved — each
 * save encrypts the whole note again with the vault key. Closing the vault (Lock now / 15 min idle) hides it again.
 */
function LockedNoteEditor({ entry, onUnlockNote }: { entry: VaultEntry; onUnlockNote: (e: VaultEntry) => void }) {
  const { key } = useVault();
  const copy = useCopy();
  const [title, setTitle] = useState(entry.title);
  const [content, setContent] = useState(entry.notes);
  const [status, setStatus] = useState<"" | "saving" | "saved" | "error">("");
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<{ title: string; notes: string } | null>(null);
  // the last open vault key: an edit typed just before the vault closes is still saved
  const keyRef = useRef(key);
  if (key) keyRef.current = key;

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    const next = pending.current;
    pending.current = null;
    const k = keyRef.current;
    if (!next || !k) return;
    setStatus("saving");
    try {
      const payload: Secret = { kind: "note", title: next.title.trim() || "Locked note", username: "", password: "", url: "", notes: next.notes };
      await api(`/api/vault/${entry.id}`, { method: "PATCH", json: { data: await encryptJson(k, payload) } });
      setStatus("saved");
      mutate("/api/vault");
    } catch {
      setStatus("error");
    }
  }, [entry.id]);
  useEffect(() => () => void flush(), [flush]);

  const queue = (t: string, n: string) => {
    pending.current = { title: t, notes: n };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 700);
  };

  return (
    <article className="px-4 pb-10 pt-2.5 md:px-5">
      <div className="mb-2 flex items-center justify-center gap-1.5 text-[11.5px] text-faint">
        <span className="flex items-center gap-1 rounded-full bg-accent/[0.1] px-2 py-0.5 font-medium text-accent">
          <Lock size={11} strokeWidth={2.5} /> Locked note
        </span>
        <span>{longDate(entry.updatedAt)} · end-to-end encrypted</span>
        {status && <span className={clsx(status === "error" && "text-danger")}>· {status === "saving" ? "Saving…" : status === "saved" ? "Saved" : "Couldn't save"}</span>}
      </div>
      <div className="flex items-start gap-1">
        <input
          value={title}
          onChange={(ev) => {
            setTitle(ev.target.value);
            queue(ev.target.value, content);
          }}
          onKeyDown={(ev) => {
            if (ev.key === "Enter") {
              ev.preventDefault();
              bodyRef.current?.focus();
            }
          }}
          placeholder="Title"
          className="min-w-0 flex-1 bg-transparent text-[22px] font-bold leading-tight tracking-[-0.02em] outline-none placeholder:text-fg/25"
        />
        <button onClick={() => copy(content, "Note copied")} className="flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] text-muted hover:bg-fg/[0.06] hover:text-fg">
          <Copy size={14} /> Copy
        </button>
        <button
          onClick={async () => {
            await flush();
            onUnlockNote({ ...entry, title: title.trim() || entry.title, notes: content });
          }}
          title="Turn it back into an ordinary note"
          className="flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-[13px] text-muted hover:bg-fg/[0.06] hover:text-fg"
        >
          <LockOpen size={14} /> Remove lock
        </button>
      </div>
      <LiveEditor
        ref={bodyRef}
        value={content}
        onChange={(v) => {
          setContent(v);
          queue(title, v);
        }}
        onKeyDown={codeKeys}
        placeholder="Write something only you can read…"
      />
    </article>
  );
}
