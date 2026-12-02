"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { mutate } from "swr";
import clsx from "clsx";
import { CornerDownLeft, KeyRound, StickyNote, UserRound, Zap } from "lucide-react";
import { useToast } from "./ui/toast";
import { useVault } from "./vault-context";
import { api, type Secret, type SecretKind } from "@/lib/api";
import { encryptJson } from "@/lib/crypto";
import { parseQuick } from "@/lib/quick";

const EXAMPLES: [string, string][] = [
  ["you@gmail.com/YourPassword", "account"],
  ["Jira admin/hunter2", "named account"],
  ["Office Wi-Fi: abc12345", "secure note"],
];

/**
 * The vault's main input: type one line and press Enter.
 * It decides account vs secure note, names it, encrypts on-device and saves — no form.
 */
export function QuickSave({ onSaved, projectId }: { onSaved?: (id: string) => void; projectId?: string | null }) {
  const { key } = useVault();
  const toast = useToast();
  const [text, setText] = useState("");
  const [force, setForce] = useState<SecretKind | null>(null);
  const [title, setTitle] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  const parsed = useMemo(() => parseQuick(text, force ?? undefined), [text, force]);
  const name = title ?? parsed?.title ?? "";

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = Math.min(el.scrollHeight, 160) + "px";
  }, [text]);

  // "/" focuses the quick box from anywhere on the page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(t.tagName) && !t.isContentEditable) {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const reset = () => {
    setText("");
    setForce(null);
    setTitle(null);
  };

  async function save() {
    if (!parsed || !key || busy) return;
    const payload: Secret =
      parsed.kind === "login"
        ? { kind: "login", title: name.trim() || parsed.title, username: parsed.username, password: parsed.password, url: parsed.url, notes: "" }
        : { kind: "note", title: name.trim() || parsed.title, username: "", password: "", url: "", notes: parsed.notes };
    setBusy(true);
    try {
      const data = await encryptJson(key, payload);
      const rec = await api<{ id: string }>("/api/vault", { method: "POST", json: { data, projectId: projectId ?? null } });
      await mutate("/api/vault");
      mutate("/api/projects");
      toast(`Saved ${payload.kind === "login" ? "account" : "note"} · ${payload.title}`);
      reset();
      onSaved?.(rec.id);
      ref.current?.focus();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  const kindBtn = (k: SecretKind, label: string, Icon: typeof UserRound) => {
    const active = (parsed?.kind ?? force) === k;
    return (
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          setForce(k);
          setTitle(null);
        }}
        className={clsx("flex h-6 items-center gap-1 rounded-full px-2 text-[12px] font-medium", active ? "bg-accent text-on-accent" : "text-muted hover:bg-fg/[0.07] hover:text-fg")}
      >
        <Icon size={12} /> {label}
      </button>
    );
  };

  return (
    <div className="border-b border-line p-2.5">
      <div className="flex items-start gap-2.5 rounded-[14px] border border-line bg-panel px-3 py-2 transition focus-within:border-fg/30 focus-within:ring-4 focus-within:ring-fg/[0.06]">
        <Zap size={17} className="mt-[7px] shrink-0 text-amber-500" />
        <textarea
          ref={ref}
          autoFocus
          rows={1}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setTitle(null);
            if (!e.target.value) setForce(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              save();
            } else if (e.key === "Escape") reset();
          }}
          spellCheck={false}
          autoComplete="off"
          placeholder="Quick save — type you@mail.com/password or “Wi-Fi: secret” and press Enter"
          className="min-h-[30px] flex-1 resize-none bg-transparent py-[5px] font-mono text-[16px] leading-[1.45] outline-none placeholder:font-sans placeholder:text-faint sm:text-[14.5px]"
        />
        <button
          type="button"
          disabled={!parsed || busy}
          onClick={save}
          className="press mt-[1px] flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-accent px-3 text-[13px] font-medium text-on-accent transition disabled:opacity-30"
        >
          Save <CornerDownLeft size={13} />
        </button>
      </div>

      {/* Live preview: what will be saved, with a one-tap type switch and an editable name */}
      <div className="flex min-h-[30px] flex-wrap items-center gap-x-2 gap-y-1 px-1.5 pt-2 text-[12.5px]">
        {text.trim() ? (
          <>
            <span className="text-faint">Save as</span>
            <span className="flex rounded-full bg-fg/[0.06] p-0.5">
              {kindBtn("login", "Account", UserRound)}
              {kindBtn("note", "Secure note", StickyNote)}
            </span>
            {parsed ? (
              <>
                <input
                  value={name}
                  onChange={(e) => setTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      save();
                    }
                  }}
                  aria-label="Name"
                  className="h-6 w-40 rounded-[6px] border border-transparent bg-transparent px-1.5 font-semibold outline-none hover:border-line focus:border-fg/30"
                />
                {parsed.kind === "login" ? (
                  <span className="flex min-w-0 items-center gap-1.5 text-muted">
                    <UserRound size={12} /> <span className="truncate font-mono">{parsed.username}</span>
                    <KeyRound size={12} className="ml-1" /> <span className="font-mono">{"•".repeat(Math.min(parsed.password.length, 12))}</span>
                    {parsed.url && <span className="truncate">· {parsed.url}</span>}
                  </span>
                ) : (
                  <span className="text-muted">
                    {parsed.notes.split("\n").length > 1 ? `${parsed.notes.split("\n").length} lines` : `${parsed.notes.length} characters`} · hidden until you open it
                  </span>
                )}
                <span className="ml-auto hidden text-faint sm:inline">Enter to save · Shift+Enter new line · Esc clear</span>
              </>
            ) : (
              <span className="text-amber-600 dark:text-amber-400">No username/password found — use user@mail.com/password, or save it as a secure note.</span>
            )}
          </>
        ) : (
          <>
            <span className="text-faint">Try</span>
            {EXAMPLES.map(([ex, what]) => (
              <button
                key={ex}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setText(ex);
                  ref.current?.focus();
                }}
                className="rounded-full border border-line px-2 py-0.5 font-mono text-[11.5px] text-muted hover:border-fg/30 hover:text-fg"
                title={`Example ${what}`}
              >
                {ex}
              </button>
            ))}
            <span className="ml-auto hidden text-faint sm:inline">Press / to focus</span>
          </>
        )}
      </div>
    </div>
  );
}
