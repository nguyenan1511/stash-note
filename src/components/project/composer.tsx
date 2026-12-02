"use client";

import { useRef, useState } from "react";
import clsx from "clsx";
import { Code2, FileText, ImagePlus, Link2, Lock, Sparkles, Upload } from "lucide-react";
import { Button } from "../ui/primitives";
import { parseEntry } from "@/lib/parse";
import { parseCredential } from "@/lib/credentials";
import type { Secret } from "@/lib/api";

export type Draft = { type: "link" | "text" | "code"; label: string; content: string; section: string };
type Mode = "auto" | "link" | "text" | "code";

const MODES: { id: Mode; label: string; icon: typeof Link2 }[] = [
  { id: "auto", label: "Auto", icon: Sparkles },
  { id: "link", label: "Link", icon: Link2 },
  { id: "text", label: "Note", icon: FileText },
  { id: "code", label: "Code", icon: Code2 },
];

/** Quick-add bar: paste anything, it figures out link / note / code; images and bulk import too. */
export function Composer({
  sections,
  onAdd,
  onImages,
  onSecret,
  onImport,
  inModal,
}: {
  sections: string[];
  onAdd: (d: Draft) => Promise<void>;
  onImages: (files: File[], section: string) => void;
  /** Open the vault form prefilled (a "Label: secret" line or an email/password pair). */
  onSecret: (initial: Partial<Secret>) => void;
  onImport: () => void;
  /** Rendered inside the Add modal: always expanded, focused, no own card chrome. */
  inModal?: boolean;
}) {
  const [text, setText] = useState("");
  const [label, setLabel] = useState("");
  const [section, setSection] = useState("");
  const [mode, setMode] = useState<Mode>("auto");
  const [busy, setBusy] = useState(false);
  const [focused, setFocused] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  const parsed = text.trim() ? parseEntry(label ? `${label}: ${text}` : text) : null;
  const finalType = mode === "auto" ? parsed?.type ?? "text" : mode;
  // An email/password pair (or labelled user/pass) typed as one line → offer the vault, prefilled.
  const cred = text.trim() ? parseCredential(label ? `${text}` : text, true) : null;
  const secretHint: Partial<Secret> | null = cred
    ? { kind: "login", title: label, username: cred.username, password: cred.password, url: cred.url ?? "" }
    : parsed?.secret
      ? { kind: "login", title: parsed.label, password: parsed.content }
      : null;
  const expanded = inModal || focused || !!text || !!label;

  async function submit() {
    if (!parsed || !parsed.content) return;
    setBusy(true);
    try {
      await onAdd({ type: finalType, label: parsed.label, content: parsed.content, section });
      setText("");
      setLabel("");
      setMode("auto");
      taRef.current?.focus();
    } finally {
      setBusy(false);
    }
  }

  const keep = (e: React.MouseEvent) => e.preventDefault(); // keep textarea focus when clicking controls

  return (
    <div className={clsx("rounded-[16px] transition", inModal ? "border border-line bg-panel" : clsx("glass", expanded && "ring-2 ring-fg/10"))}>
      {expanded && (
        <div className="flex items-center gap-2 border-b border-line px-3.5 py-1.5">
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Label (optional) e.g. GIT ENV"
            className="h-7 min-w-0 flex-1 bg-transparent text-[13px] font-semibold outline-none placeholder:font-normal placeholder:text-faint"
          />
          <input
            list="composer-sections"
            value={section}
            onChange={(e) => setSection(e.target.value)}
            placeholder="Section"
            className="h-7 w-28 rounded-full bg-fg/[0.06] px-3 text-[12px] outline-none placeholder:text-faint"
          />
          <datalist id="composer-sections">{sections.filter(Boolean).map((s) => <option key={s} value={s} />)}</datalist>
        </div>
      )}
      <div className="flex items-start gap-2 px-1.5">
        <textarea
          ref={taRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onPaste={(e) => {
            const files = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith("image/"));
            if (files.length) {
              e.preventDefault();
              onImages(files, section);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey || (!e.shiftKey && finalType === "link"))) {
              e.preventDefault();
              submit();
            }
          }}
          rows={inModal ? 8 : expanded ? 6 : 3}
          autoFocus={inModal}
          placeholder={"Paste a link, note or image…\nTip: “Label: value” keeps the label, ⌘↵ to add"}
          className={clsx(
            "block min-h-[96px] flex-1 resize-none bg-transparent px-2.5 py-3 text-[15px] leading-relaxed outline-none placeholder:text-faint",
            finalType === "code" && "font-mono text-[13px]",
          )}
        />
        {!expanded && (
          <div className="flex shrink-0 items-center gap-0.5 self-end py-2 pr-1.5">
            <Button size="icon" variant="ghost" title="Add image" onClick={() => fileRef.current?.click()}><ImagePlus size={16} /></Button>
            <Button size="icon" variant="ghost" title="Bulk import" onClick={onImport}><Upload size={16} /></Button>
          </div>
        )}
      </div>
      {expanded && (
        <div className="flex flex-wrap items-center gap-1 px-2 pb-2">
          <div className="flex rounded-full bg-fg/[0.06] p-0.5">
            {MODES.map((m) => {
              const active = mode === m.id;
              const hint = m.id !== "auto" && mode === "auto" && parsed?.type === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onMouseDown={keep}
                  onClick={() => setMode(m.id)}
                  className={clsx(
                    "press flex h-7 items-center gap-1 rounded-full px-2.5 text-[12px] font-medium",
                    active ? "bg-panel text-fg shadow-[0_1px_3px_rgba(0,0,0,0.12)] dark:bg-white/15" : hint ? "text-fg underline underline-offset-4" : "text-faint hover:text-fg",
                  )}
                >
                  <m.icon size={13} /> <span className="hidden sm:inline">{m.label}</span>
                </button>
              );
            })}
          </div>
          <Button size="sm" variant="ghost" onMouseDown={keep} onClick={() => fileRef.current?.click()}><ImagePlus size={15} /> <span className="hidden sm:inline">Image</span></Button>
          <Button size="sm" variant="ghost" onMouseDown={keep} onClick={onImport}><Upload size={15} /> <span className="hidden sm:inline">Bulk import</span></Button>
          <div className="ml-auto flex items-center gap-1">
            {secretHint && (
              <Button size="sm" variant="secondary" onMouseDown={keep} onClick={() => { onSecret(secretHint); setText(""); setLabel(""); }}>
                <Lock size={13} /> Save to vault
              </Button>
            )}
            <Button size="sm" variant="primary" disabled={!parsed?.content} loading={busy} onMouseDown={keep} onClick={submit}>Add</Button>
          </div>
        </div>
      )}
      {secretHint && (
        <p className="flex items-center gap-1.5 border-t border-line px-4 py-2 text-[12px] text-muted">
          <Lock size={12} />
          {cred ? `Looks like a login (${cred.username}) — save it to the encrypted vault instead of a plain note.` : "Looks like a secret — save it to the encrypted vault instead of a plain note."}
        </p>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) onImages(Array.from(e.target.files), section);
          e.target.value = "";
        }}
      />
    </div>
  );
}
