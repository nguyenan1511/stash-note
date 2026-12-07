"use client";

import { useEffect, useRef, useState } from "react";
import { Check, KeyRound, Lock, LockOpen, ServerCog, X } from "lucide-react";
import { decryptText, deriveKeys, encryptText, KDF_ITERATIONS, randomSalt } from "@/lib/crypto";

export type PlaygroundCopy = {
  title: string;
  sub: string;
  password: string;
  note: string;
  sample: string;
  step1: string;
  step1Busy: string;
  step2: string;
  step3: string;
  openWith: string;
  opened: string;
  wrong: string;
  again: string;
  footer: string;
};

/**
 * Landing page: encrypt a note in this tab with the same code the app uses (lib/crypto.ts) — the password becomes a
 * key (PBKDF2, 600,000 rounds), the note becomes the kind of ciphertext Stash stores, and only the right password
 * opens it again. Nothing is sent anywhere; visitors can confirm in the Network tab.
 */
export function EncryptionPlayground({ c }: { c: PlaygroundCopy }) {
  const salt = useRef("");
  const keys = useRef(new Map<string, Promise<CryptoKey>>());
  const [password, setPassword] = useState("my-secret-password");
  const [note, setNote] = useState(c.sample);
  const [tryPw, setTryPw] = useState("my-secret-password");
  const [sealed, setSealed] = useState("");
  const [ms, setMs] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState<{ ok: boolean; text: string } | null>(null);
  const [nonce, setNonce] = useState(0);

  const keyFor = (pw: string) => {
    if (!salt.current) salt.current = randomSalt();
    let k = keys.current.get(pw);
    if (!k) {
      k = deriveKeys(pw, salt.current, KDF_ITERATIONS).then((x) => x.masterKey);
      keys.current.set(pw, k);
    }
    return k;
  };

  // encrypt (debounced: making the key is deliberately slow)
  useEffect(() => {
    let live = true;
    setBusy(true);
    const t = setTimeout(async () => {
      const t0 = performance.now();
      const key = await keyFor(password);
      const took = Math.round(performance.now() - t0);
      const out = note ? "e1:" + (await encryptText(key, note)) : "";
      if (!live) return;
      if (took > 30) setMs(took);
      setSealed(out);
      setBusy(false);
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [password, note, nonce]);

  // decrypt with whatever password is typed in the third box
  useEffect(() => {
    let live = true;
    if (!sealed) return setOpened(null);
    const t = setTimeout(async () => {
      try {
        const text = await decryptText(await keyFor(tryPw), sealed.slice(3));
        if (live) setOpened({ ok: true, text });
      } catch {
        if (live) setOpened({ ok: false, text: "" });
      }
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [sealed, tryPw]);

  const input = "w-full rounded-[10px] border border-fg/[0.12] bg-bg/60 px-3 py-2 text-[14px] outline-none focus:border-fg/40";
  const label = "text-[12px] font-medium text-fg/55";
  const step = "flex items-center gap-2 text-[13px] font-semibold";

  return (
    <div className="rounded-[18px] border border-fg/[0.09] bg-fg/[0.02] p-5 sm:p-6">
      <h3 className="text-[19px] font-semibold tracking-[-0.02em]">{c.title}</h3>
      <p className="mt-1 text-[13.5px] leading-relaxed text-fg/60">{c.sub}</p>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="space-y-3">
          <label className="block space-y-1">
            <span className={label}>{c.password}</span>
            <input className={input} value={password} onChange={(e) => setPassword(e.target.value)} spellCheck={false} autoComplete="off" />
          </label>
          <label className="block space-y-1">
            <span className={label}>{c.note}</span>
            <textarea className={`${input} min-h-[86px] resize-y`} value={note} onChange={(e) => setNote(e.target.value)} />
          </label>
          <p className={step}>
            <KeyRound size={15} /> {busy ? c.step1Busy : c.step1.replace("{ms}", ms ? String(ms) : "…")}
          </p>
        </div>

        <div className="space-y-3">
          <div>
            <p className={step}>
              <ServerCog size={15} /> {c.step2}
              <button type="button" onClick={() => setNonce((n) => n + 1)} className="ml-auto text-[12px] font-medium text-fg/50 hover:text-fg">
                {c.again}
              </button>
            </p>
            <pre className="mt-1.5 max-h-[120px] overflow-auto whitespace-pre-wrap break-all rounded-[10px] bg-fg/[0.05] p-3 font-mono text-[11.5px] leading-relaxed text-fg/75">
              {sealed || " "}
            </pre>
          </div>
          <label className="block space-y-1">
            <span className={step}>
              <Lock size={15} /> {c.step3}
            </span>
            <span className={label}>{c.openWith}</span>
            <input className={input} value={tryPw} onChange={(e) => setTryPw(e.target.value)} spellCheck={false} autoComplete="off" />
          </label>
          {opened && (
            <p
              className={`flex items-start gap-2 rounded-[10px] px-3 py-2 text-[13px] ${opened.ok ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-red-500/10 text-red-600 dark:text-red-300"}`}
              aria-live="polite"
            >
              {opened.ok ? <LockOpen size={15} className="mt-0.5 shrink-0" /> : <X size={15} className="mt-0.5 shrink-0" />}
              <span className="min-w-0 break-words">{opened.ok ? <>{c.opened} <b>{opened.text}</b></> : c.wrong}</span>
            </p>
          )}
        </div>
      </div>
      <p className="mt-5 flex items-start gap-2 text-[12.5px] leading-relaxed text-fg/50">
        <Check size={14} className="mt-0.5 shrink-0" /> {c.footer}
      </p>
    </div>
  );
}
