"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Lock, X } from "lucide-react";
import { Button } from "../ui/primitives";
import { PasskeyUnlockButton } from "../passkey-ui";
import { useVault } from "../vault-context";

type Ask = { title: string; text: string; fresh: boolean };

/**
 * `need()` resolves with the vault key: right away when the vault is open, otherwise after the user unlocks it in a
 * small dialog (password or Touch ID). `need({ fresh: true })` always asks, even when the vault is open — used before
 * showing locked text. Resolves null if the dialog is closed. Render `gate` once.
 */
export function useVaultGate(defaultTitle = "Unlock to continue") {
  const { key } = useVault();
  const [ask, setAsk] = useState<Ask | null>(null);
  const waiting = useRef<((k: CryptoKey | null) => void)[]>([]);
  const keyRef = useRef(key);
  keyRef.current = key;
  const keyAtAsk = useRef<CryptoKey | null>(null);

  // Unlocking (password or passkey) always sets a new key object, so a fresh ask resolves on the next unlock.
  useEffect(() => {
    if (!key || key === keyAtAsk.current || !waiting.current.length) return;
    const w = waiting.current;
    waiting.current = [];
    setAsk(null);
    w.forEach((done) => done(key));
  }, [key]);

  const need = useCallback(
    (opts?: { fresh?: boolean; title?: string; text?: string }) => {
      if (keyRef.current && !opts?.fresh) return Promise.resolve<CryptoKey | null>(keyRef.current);
      return new Promise<CryptoKey | null>((done) => {
        keyAtAsk.current = keyRef.current;
        waiting.current.push(done);
        setAsk({
          title: opts?.title ?? defaultTitle,
          text: opts?.text ?? "Enter your account password to continue.",
          fresh: !!opts?.fresh,
        });
      });
    },
    [defaultTitle],
  );
  const cancel = useCallback(() => {
    const w = waiting.current;
    waiting.current = [];
    setAsk(null);
    w.forEach((done) => done(null));
  }, []);

  const gate = ask ? <LockPrompt ask={ask} onCancel={cancel} /> : null;
  return { need, gate, unlocked: !!key };
}

function LockPrompt({ ask, onCancel }: { ask: Ask; onCancel: () => void }) {
  const { unlock } = useVault();
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [shake, setShake] = useState(0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal aria-label={ask.title}>
      <div className="animate-fade absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onCancel} />
      <form
        key={shake}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!pw) return;
          setBusy(true);
          setError("");
          try {
            await unlock(pw);
            setPw("");
          } catch {
            setError("Wrong password — try again");
            setShake((n) => n + 1);
          } finally {
            setBusy(false);
          }
        }}
        className={`glass-strong relative w-full rounded-t-[28px] px-7 pb-[max(1.75rem,env(safe-area-inset-bottom))] pt-8 text-center sm:max-w-[360px] sm:rounded-[24px] ${shake ? "animate-[shake_.35s_ease]" : "animate-pop"}`}
      >
        <button type="button" onClick={onCancel} aria-label="Close" className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full text-faint hover:bg-fg/[0.07] hover:text-fg">
          <X size={16} />
        </button>
        <div className="relative mx-auto mb-4 grid h-14 w-14 place-items-center rounded-[18px] bg-accent text-on-accent shadow-[0_8px_24px_-8px_var(--accent)]">
          <Lock size={24} strokeWidth={2.2} />
        </div>
        <h2 className="text-[18px] font-semibold tracking-[-0.02em]">{ask.title}</h2>
        <p className="mx-auto mt-1 max-w-[260px] text-[13.5px] leading-snug text-muted">{ask.text}</p>
        <input
          type="password"
          autoFocus
          autoComplete="current-password"
          value={pw}
          onChange={(e) => setPw(e.target.value)}
          placeholder="Password"
          aria-invalid={!!error}
          className="mt-5 h-11 w-full rounded-[12px] border border-line bg-panel px-3 text-center text-[16px] tracking-wide outline-none transition focus:border-accent/60 focus:ring-4 focus:ring-accent/15 aria-[invalid=true]:border-danger/60"
        />
        <p className="mt-2 min-h-[18px] text-[12.5px] text-danger">{error}</p>
        <Button type="submit" variant="primary" loading={busy} className="mt-1 w-full">
          Unlock
        </Button>
        <PasskeyUnlockButton className="mt-2" />
        {ask.fresh && <p className="mt-3 text-[11.5px] text-faint">Asked every time locked text is opened.</p>}
      </form>
    </div>,
    document.body,
  );
}
