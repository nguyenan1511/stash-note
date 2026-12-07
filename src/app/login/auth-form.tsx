"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { ArrowRight, Check, Eye, EyeOff, Fingerprint, KeyRound, Loader2, X } from "lucide-react";
import { useVault } from "@/components/vault-context";
import { api, type Me } from "@/lib/api";
import { createVaultKey, deriveKeys, KDF_ITERATIONS, randomSalt, unwrapVaultKey } from "@/lib/crypto";
import { ensureContentKey, newAccountKeys, rememberAccountKeys } from "@/lib/content-key";
import { biometricName, enrollPasskey, markPasskeyOffered, shouldOfferPasskey } from "@/lib/passkey";
import type { AuthCopy } from "./auth-copy";

type Mode = "login" | "register";
type Avail = { state: "idle" | "checking" | "ok" | "bad"; msg: string };

/** 0 = under 8 characters, then 1–4 by length and character variety. A hint only; the rule is just 8+. */
function strength(pw: string) {
  if (pw.length < 8) return 0;
  let s = 1;
  if (pw.length >= 12) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
  return Math.min(s, 4);
}

const field =
  "h-11 w-full rounded-[12px] border border-fg/[0.12] bg-bg/60 px-3.5 text-[16px] outline-none transition placeholder:text-fg/35 focus:border-fg/40 focus:ring-4 focus:ring-fg/[0.07] sm:text-[15px]";

function Label({ htmlFor, children, aside }: { htmlFor: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-1.5 flex items-center justify-between px-0.5">
      <label htmlFor={htmlFor} className="text-[13px] font-medium text-fg/75">
        {children}
      </label>
      {aside}
    </div>
  );
}

/** Sign in (username/email + password) or sign up (username + password + confirm). Keys are derived in the browser. */
export function AuthForm({ c, initialMode = "login" }: { c: AuthCopy; initialMode?: Mode }) {
  const router = useRouter();
  const { setKey } = useVault();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [avail, setAvail] = useState<Avail>({ state: "idle", msg: "" });
  // after a successful sign-in / sign-up: offer fingerprint / Face ID unlock for this device (the password is at hand)
  const [offer, setOffer] = useState<string | null>(null);
  const isRegister = mode === "register";

  const enter = () => {
    setPassword("");
    setConfirm("");
    router.replace("/projects");
    router.refresh();
  };

  // Live "is this username free?" while signing up (debounced).
  useEffect(() => {
    if (!isRegister || !username.trim()) return setAvail({ state: "idle", msg: "" });
    setAvail({ state: "checking", msg: "" });
    const t = setTimeout(async () => {
      try {
        const r = await api<{ available: boolean; reason: string }>("/api/auth/username", { method: "POST", json: { username } });
        setAvail(r.available ? { state: "ok", msg: c.available } : { state: "bad", msg: r.reason });
      } catch {
        setAvail({ state: "idle", msg: "" });
      }
    }, 350);
    return () => clearTimeout(t);
  }, [username, isRegister, c.available]);

  const switchMode = (m: Mode) => {
    if (m === mode) return;
    setMode(m);
    setError("");
    setPassword("");
    setConfirm("");
    // keep the address in step, so a refresh or shared link opens the same tab
    const url = new URL(window.location.href);
    if (m === "register") url.searchParams.set("mode", "register");
    else url.searchParams.delete("mode");
    window.history.replaceState(null, "", url);
  };

  const score = strength(password);
  const mismatch = isRegister && confirm.length > 0 && confirm !== password;
  const canSubmit = isRegister
    ? avail.state === "ok" && password.length >= 8 && password === confirm
    : username.trim().length > 0 && password.length > 0;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (isRegister) {
      if (password.length < 8) return setError(c.tooShort);
      if (password !== confirm) return setError(c.mismatch);
    }
    setBusy(true);
    let userId = "";
    try {
      if (isRegister) {
        const salt = randomSalt();
        const { authHash, masterKey } = await deriveKeys(password, salt, KDF_ITERATIONS);
        const { vaultKey, encVaultKey } = await createVaultKey(masterKey);
        const content = await newAccountKeys(masterKey);
        await api("/api/auth/register", {
          method: "POST",
          json: { username, authHash, kdfSalt: salt, kdfIterations: KDF_ITERATIONS, encVaultKey, encContentKey: content.encContentKey, publicKey: content.publicKey, encPrivateKey: content.encPrivateKey },
        });
        setKey(vaultKey);
        userId = (await api<Me>("/api/me")).id;
        await rememberAccountKeys(userId, content);
      } else {
        const pre = await api<{ salt: string; iterations: number }>("/api/auth/prelogin", { method: "POST", json: { identifier: username } });
        const { authHash, masterKey } = await deriveKeys(password, pre.salt, pre.iterations);
        await api("/api/auth/login", { method: "POST", json: { identifier: username, authHash } });
        const me = await api<Me>("/api/me");
        setKey(await unwrapVaultKey(masterKey, me.encVaultKey));
        await ensureContentKey(masterKey, me);
        userId = me.id;
      }
      if (await shouldOfferPasskey(userId)) {
        setOffer(userId);
        setBusy(false);
        return;
      }
      enter();
    } catch (err) {
      setError(err instanceof Error ? err.message : c.failed);
      setBusy(false);
    }
  }

  if (offer) return <TouchIdOffer c={c.touchId} password={password} userId={offer} onDone={enter} />;

  return (
    <section className="mx-auto w-full max-w-[400px] animate-pop lg:mx-0 lg:justify-self-end">
      <div className="rounded-[24px] border border-fg/[0.1] bg-pane-solid/80 p-6 shadow-[0_30px_80px_-40px_rgba(0,0,0,0.35)] backdrop-blur-xl sm:p-7">
        {/* Sign in / Create account */}
        <div role="tablist" className="grid grid-cols-2 rounded-full border border-fg/[0.08] bg-fg/[0.04] p-1 text-[13.5px] font-medium">
          {(["login", "register"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => switchMode(m)}
              className={clsx(
                "press h-8 rounded-full transition-colors",
                mode === m ? "bg-bg text-fg shadow-[0_1px_3px_rgba(0,0,0,0.12)] ring-1 ring-fg/[0.08]" : "text-fg/55 hover:text-fg",
              )}
            >
              {c.tabs[m]}
            </button>
          ))}
        </div>

        <div key={mode} className="animate-fade">
          <h1 className="mt-6 text-[24px] font-semibold tracking-[-0.025em]">{c.title[mode]}</h1>
          <p className="mt-1 text-[14px] leading-relaxed text-fg/55">{c.sub[mode]}</p>

          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <div>
              <Label
                htmlFor="auth-username"
                aside={
                  isRegister && (avail.state === "checking" || avail.state === "ok") ? (
                    <span
                      className={clsx(
                        "flex items-center gap-1 text-[12px]",
                        avail.state === "ok" ? "text-emerald-600 dark:text-emerald-400" : "text-fg/45",
                      )}
                    >
                      {avail.state === "checking" ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                      {avail.state === "checking" ? c.checking : avail.msg}
                    </span>
                  ) : null
                }
              >
                {isRegister ? c.username : c.usernameOrEmail}
              </Label>
              <input
                id="auth-username"
                autoFocus
                required
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                aria-invalid={isRegister && avail.state === "bad"}
                className={clsx(field, isRegister && avail.state === "bad" && "!border-danger")}
              />
              {isRegister && avail.state === "bad" && (
                <p className="mt-1.5 flex items-center gap-1 px-0.5 text-[12px] text-danger">
                  <X size={12} className="shrink-0" /> {avail.msg}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="auth-password">{c.password}</Label>
              <div className="relative">
                <input
                  id="auth-password"
                  required
                  type={show ? "text" : "password"}
                  autoComplete={isRegister ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={clsx(field, "pr-11")}
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  className="absolute right-1.5 top-1.5 grid h-8 w-8 place-items-center rounded-full text-fg/45 hover:bg-fg/[0.06] hover:text-fg"
                  aria-label={show ? c.hide : c.show}
                >
                  {show ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {isRegister && password.length > 0 && (
                <div className="mt-2 flex items-center gap-2 px-0.5" aria-live="polite">
                  <div className="grid flex-1 grid-cols-4 gap-1">
                    {[1, 2, 3, 4].map((i) => (
                      <span
                        key={i}
                        className={clsx(
                          "h-1 rounded-full transition-colors duration-300",
                          score >= i ? (score <= 1 ? "bg-danger" : score === 2 ? "bg-amber-500" : "bg-emerald-500") : "bg-fg/[0.1]",
                        )}
                      />
                    ))}
                  </div>
                  <span className="w-16 text-right text-[11.5px] text-fg/50">{c.strength[score]}</span>
                </div>
              )}
            </div>

            {isRegister && (
              <div>
                <Label htmlFor="auth-confirm">{c.confirm}</Label>
                <input
                  id="auth-confirm"
                  required
                  type={show ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  aria-invalid={mismatch}
                  className={clsx(field, mismatch && "!border-danger")}
                />
                {mismatch && <p className="mt-1.5 px-0.5 text-[12px] text-danger">{c.mismatch}</p>}
              </div>
            )}

            {error && (
              <p role="alert" className="rounded-[10px] bg-danger/10 px-3 py-2 text-[13px] text-danger">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={(!canSubmit && !busy) || busy}
              className="press group flex h-11 w-full items-center justify-center gap-2 rounded-full bg-fg text-[15px] font-semibold text-bg transition hover:bg-fg/90 disabled:opacity-40"
            >
              {busy ? <Loader2 size={16} className="animate-spin" /> : null}
              {c.submit[mode]}
              {!busy && <ArrowRight size={16} className="transition-transform group-enabled:group-hover:translate-x-0.5" />}
            </button>

            {isRegister && (
              <p className="flex gap-2.5 rounded-[12px] border border-fg/[0.08] bg-fg/[0.03] px-3 py-2.5 text-[12.5px] leading-relaxed text-fg/60">
                <KeyRound size={14} className="mt-0.5 shrink-0" />
                {c.warning}
              </p>
            )}
          </form>
        </div>
      </div>

      <p className="mt-5 text-center text-[13.5px] text-fg/55">
        {c.switch[mode][0]}{" "}
        <button type="button" onClick={() => switchMode(isRegister ? "login" : "register")} className="font-semibold text-fg hover:underline">
          {c.switch[mode][1]}
        </button>
      </p>
    </section>
  );
}

/** "Unlock with Touch ID next time?" — right after signing in, so the password doesn't have to be typed again. */
function TouchIdOffer({ c, password, userId, onDone }: { c: AuthCopy["touchId"]; password: string; userId: string; onDone: () => void }) {
  const [bio, setBio] = useState("Touch ID");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => setBio(biometricName()), []);
  const fill = (s: string) => s.replace("{bio}", bio);

  async function turnOn() {
    setBusy(true);
    setError("");
    try {
      await enrollPasskey(password);
      onDone();
    } catch (e) {
      const err = e as Error;
      setError(err.name === "NotAllowedError" ? c.cancelled : err.message);
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto w-full max-w-[400px] animate-pop lg:mx-0 lg:justify-self-end">
      <div className="rounded-[24px] border border-fg/[0.1] bg-pane-solid/80 p-6 text-center shadow-[0_30px_80px_-40px_rgba(0,0,0,0.35)] backdrop-blur-xl sm:p-7">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-fg/[0.06]">
          <Fingerprint size={26} />
        </span>
        <h2 className="mt-4 text-[20px] font-semibold tracking-[-0.02em]">{fill(c.title)}</h2>
        <p className="mt-2 text-[14px] leading-relaxed text-fg/60">{c.sub}</p>
        {error && (
          <p role="alert" className="mt-3 text-[13px] text-danger">
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={turnOn}
          disabled={busy}
          className="press mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-fg text-[15px] font-semibold text-bg hover:bg-fg/90 disabled:opacity-60"
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Fingerprint size={16} />} {fill(c.on)}
        </button>
        <button
          type="button"
          onClick={() => {
            markPasskeyOffered(userId);
            onDone();
          }}
          disabled={busy}
          className="mt-2 h-10 w-full rounded-full text-[14px] font-medium text-fg/60 hover:text-fg"
        >
          {c.later}
        </button>
        <p className="mt-1 text-[12px] text-fg/40">{c.later2}</p>
      </div>
    </section>
  );
}
