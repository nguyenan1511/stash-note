"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Eye, EyeOff, Lock, Link2, Image as ImageIcon, KeyRound, ShieldCheck } from "lucide-react";
import { Button, Field, Input } from "@/components/ui/primitives";
import { useVault } from "@/components/vault-context";
import { api, type Me } from "@/lib/api";
import { createVaultKey, deriveKeys, KDF_ITERATIONS, randomSalt, unwrapVaultKey } from "@/lib/crypto";

export function strength(pw: string) {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  return Math.min(4, s);
}
const STRENGTH = ["Too weak", "Weak", "Okay", "Good", "Strong"];
const STRENGTH_COLOR = ["bg-danger", "bg-danger", "bg-amber-500", "bg-emerald-500", "bg-emerald-500"];

export function AuthForm() {
  const router = useRouter();
  const { setKey } = useVault();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [identifier, setIdentifier] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const isRegister = mode === "register";
  const score = strength(password);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (isRegister) {
      if (password.length < 8) return setError("Password must be at least 8 characters");
      if (password !== confirm) return setError("Passwords don't match");
    }
    setBusy(true);
    try {
      if (isRegister) {
        const salt = randomSalt();
        const { authHash, masterKey } = await deriveKeys(password, salt, KDF_ITERATIONS);
        const { vaultKey, encVaultKey } = await createVaultKey(masterKey);
        await api("/api/auth/register", {
          method: "POST",
          json: { username: identifier, email, authHash, kdfSalt: salt, kdfIterations: KDF_ITERATIONS, encVaultKey },
        });
        setKey(vaultKey);
      } else {
        const pre = await api<{ salt: string; iterations: number }>("/api/auth/prelogin", {
          method: "POST",
          json: { identifier },
        });
        const { authHash, masterKey } = await deriveKeys(password, pre.salt, pre.iterations);
        await api("/api/auth/login", { method: "POST", json: { identifier, authHash } });
        const me = await api<Me>("/api/me");
        setKey(await unwrapVaultKey(masterKey, me.encVaultKey));
      }
      router.replace("/projects");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto grid min-h-dvh max-w-6xl items-center gap-10 px-5 py-10 lg:grid-cols-[1.15fr_1fr] lg:px-10">
      {/* Brand panel */}
      <section className="hidden lg:flex lg:flex-col lg:gap-12">
        <div className="flex items-center gap-2.5 text-[21px] font-semibold tracking-[-0.02em]">
          <img src="/icon.svg" alt="" className="h-8 w-8" /> Stash
        </div>
        <div className="max-w-lg space-y-9">
          <h1 className="text-[56px] font-semibold leading-[1.07] tracking-[-0.03em]">
            Every link, note and secret for your projects — finally in one tidy place.
          </h1>
          <ul className="space-y-3 text-[17px] text-muted">
            {[
              [Link2, "Links, notes, code snippets & screenshots grouped per project"],
              [KeyRound, "A password vault that's end-to-end encrypted on your device"],
              [ShieldCheck, "Zero-knowledge: not even the server can read your secrets"],
              [ImageIcon, "Works on desktop and phone — always in sync"],
            ].map(([Icon, text], i) => {
              const I = Icon as typeof Link2;
              return (
                <li key={i} className="glass flex items-center gap-3 rounded-[18px] px-4 py-3">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
                    <I size={17} />
                  </span>
                  {text as string}
                </li>
              );
            })}
          </ul>
        </div>
        <p className="text-sm text-faint">Your data. Your keys.</p>
      </section>

      {/* Form */}
      <section className="flex items-center justify-center">
        <div className="glass-strong w-full max-w-[420px] rounded-[28px] p-7 sm:p-9">
          <div className="mb-8 flex items-center gap-2.5 text-lg font-semibold lg:hidden">
            <img src="/icon.svg" alt="" className="h-8 w-8" /> Stash
          </div>
          <h2 className="text-[28px] font-semibold tracking-[-0.03em]">{isRegister ? "Create your account" : "Welcome back"}</h2>
          <p className="mt-1 text-[15px] text-muted">
            {isRegister ? "Just a username and password — that's it." : "Sign in with your username or email."}
          </p>

          <div className="mt-6 grid grid-cols-2 rounded-full bg-fg/[0.06] p-1 text-[14px] font-medium">
            {(["login", "register"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setMode(m);
                  setError("");
                }}
                className={clsx("press rounded-full py-2 transition", mode === m ? "bg-white text-[#1d1d1f] shadow-[0_1px_4px_rgba(0,0,0,0.12)] dark:bg-white/15 dark:text-white" : "text-muted hover:text-fg")}
              >
                {m === "login" ? "Sign in" : "Sign up"}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="mt-6 space-y-4">
            <Field label={isRegister ? "Username" : "Username or email"}>
              <Input
                autoFocus
                required
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={isRegister ? "e.g. annguyen" : "username or you@email.com"}
              />
            </Field>

            {isRegister && (
              <Field label="Email (optional)" hint="Lets you sign in with your email too.">
                <Input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@email.com"
                />
              </Field>
            )}

            <Field label="Password">
              <div className="relative">
                <Input
                  required
                  type={show ? "text" : "password"}
                  autoComplete={isRegister ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  className="absolute right-1.5 top-1.5 grid h-8 w-8 place-items-center rounded-full text-faint hover:text-fg"
                  aria-label={show ? "Hide password" : "Show password"}
                >
                  {show ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {isRegister && password && (
                <div className="flex items-center gap-2 pt-1">
                  <div className="flex flex-1 gap-1">
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className={clsx("h-1 flex-1 rounded-full", i < score ? STRENGTH_COLOR[score] : "bg-line")} />
                    ))}
                  </div>
                  <span className="w-16 text-right text-xs text-muted">{STRENGTH[score]}</span>
                </div>
              )}
            </Field>

            {isRegister && (
              <Field label="Confirm password">
                <Input
                  required
                  type={show ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </Field>
            )}

            {isRegister && (
              <div className="flex gap-2.5 rounded-[11px] bg-amber-500/10 p-3 text-[13px] leading-relaxed text-muted">
                <Lock size={16} className="mt-0.5 shrink-0 text-amber-500" />
                <span>
                  Your password encrypts your vault on this device. We never see it, so{" "}
                  <b className="text-fg">it can&apos;t be reset</b> — keep it somewhere safe.
                </span>
              </div>
            )}

            {error && (
              <p role="alert" className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
                {error}
              </p>
            )}

            <Button type="submit" variant="primary" className="h-11 w-full text-[17px]" loading={busy}>
              {busy ? (isRegister ? "Securing your vault…" : "Unlocking…") : isRegister ? "Create account" : "Sign in"}
            </Button>
          </form>
        </div>
      </section>
    </main>
  );
}
