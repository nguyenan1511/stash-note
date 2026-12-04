"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { Check, Eye, EyeOff, Loader2, X } from "lucide-react";
import { Button, Input } from "@/components/ui/primitives";
import { useVault } from "@/components/vault-context";
import { api, type Me } from "@/lib/api";
import { createVaultKey, deriveKeys, KDF_ITERATIONS, randomSalt, unwrapVaultKey } from "@/lib/crypto";

type Avail = { state: "idle" | "checking" | "ok" | "bad"; msg: string };

/** Minimal auth: sign in (username/email + password) or sign up (username + password + confirm). */
export function AuthForm({ initialMode = "login" }: { initialMode?: "login" | "register" }) {
  const router = useRouter();
  const { setKey } = useVault();
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [avail, setAvail] = useState<Avail>({ state: "idle", msg: "" });
  const isRegister = mode === "register";

  // Live "is this username free?" while signing up (debounced).
  useEffect(() => {
    if (!isRegister || !username.trim()) return setAvail({ state: "idle", msg: "" });
    setAvail({ state: "checking", msg: "" });
    const t = setTimeout(async () => {
      try {
        const r = await api<{ available: boolean; reason: string }>("/api/auth/username", { method: "POST", json: { username } });
        setAvail(r.available ? { state: "ok", msg: "Available" } : { state: "bad", msg: r.reason });
      } catch {
        setAvail({ state: "idle", msg: "" });
      }
    }, 350);
    return () => clearTimeout(t);
  }, [username, isRegister]);

  const switchMode = (m: typeof mode) => {
    setMode(m);
    setError("");
    setPassword("");
    setConfirm("");
  };

  const mismatch = isRegister && confirm.length > 0 && confirm !== password;
  const canSubmit = isRegister
    ? avail.state === "ok" && password.length >= 8 && password === confirm
    : username.trim().length > 0 && password.length > 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (isRegister) {
      if (password.length < 8) return setError("Password needs at least 8 characters");
      if (password !== confirm) return setError("Passwords don't match");
    }
    setBusy(true);
    try {
      if (isRegister) {
        const salt = randomSalt();
        const { authHash, masterKey } = await deriveKeys(password, salt, KDF_ITERATIONS);
        const { vaultKey, encVaultKey } = await createVaultKey(masterKey);
        await api("/api/auth/register", { method: "POST", json: { username, authHash, kdfSalt: salt, kdfIterations: KDF_ITERATIONS, encVaultKey } });
        setKey(vaultKey);
      } else {
        const pre = await api<{ salt: string; iterations: number }>("/api/auth/prelogin", { method: "POST", json: { identifier: username } });
        const { authHash, masterKey } = await deriveKeys(password, pre.salt, pre.iterations);
        await api("/api/auth/login", { method: "POST", json: { identifier: username, authHash } });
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
    <main className="grid min-h-dvh place-items-center px-5 py-10">
      <div className="w-full max-w-[340px]">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <Link href="/" aria-label="Stash home">
            <img src="/icon.svg" alt="" className="h-10 w-10 dark:invert" />
          </Link>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{isRegister ? "Create account" : "Sign in to Stash"}</h1>
        </div>

        <form onSubmit={submit} className="space-y-3">
          <div>
            <div className="relative">
              <Input
                key={mode}
                autoFocus
                required
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder={isRegister ? "Username" : "Username or email"}
                aria-label="Username"
                className={clsx("pr-9", isRegister && avail.state === "bad" && "!border-danger")}
              />
              {isRegister && avail.state !== "idle" && (
                <span className="absolute right-3 top-3.5">
                  {avail.state === "checking" ? (
                    <Loader2 size={16} className="animate-spin text-faint" />
                  ) : avail.state === "ok" ? (
                    <Check size={16} className="text-emerald-500" />
                  ) : (
                    <X size={16} className="text-danger" />
                  )}
                </span>
              )}
            </div>
            {isRegister && avail.state === "bad" && <p className="mt-1 px-1 text-[12px] text-danger">{avail.msg}</p>}
          </div>

          <div className="relative">
            <Input
              required
              type={show ? "text" : "password"}
              autoComplete={isRegister ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              aria-label="Password"
              className="pr-10"
            />
            <button
              type="button"
              onClick={() => setShow((s) => !s)}
              className="absolute right-1.5 top-1.5 grid h-8 w-8 place-items-center rounded-full text-faint hover:text-fg"
              aria-label={show ? "Hide password" : "Show password"}
              tabIndex={-1}
            >
              {show ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>

          {isRegister && (
            <div>
              <Input
                required
                type={show ? "text" : "password"}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Confirm password"
                aria-label="Confirm password"
                className={clsx(mismatch && "!border-danger")}
              />
              {mismatch && <p className="mt-1 px-1 text-[12px] text-danger">Passwords don&apos;t match</p>}
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-[10px] bg-danger/10 px-3 py-2 text-[13px] text-danger">
              {error}
            </p>
          )}

          <Button type="submit" variant="primary" className="h-11 w-full text-[15px]" loading={busy} disabled={!canSubmit && !busy}>
            {isRegister ? "Create account" : "Sign in"}
          </Button>

          {isRegister && <p className="text-center text-[12px] text-faint">Your password encrypts your vault and can&apos;t be reset.</p>}
        </form>

        <p className="mt-6 text-center text-[13.5px] text-muted">
          {isRegister ? "Already have an account? " : "New here? "}
          <button type="button" onClick={() => switchMode(isRegister ? "login" : "register")} className="font-semibold text-fg hover:underline">
            {isRegister ? "Sign in" : "Create an account"}
          </button>
        </p>
      </div>
    </main>
  );
}
