"use client";

import { useEffect, useState } from "react";
import useSWR, { mutate } from "swr";
import { KeyRound, Link2, Palette, Settings, ShieldCheck, Smartphone, UserRound } from "lucide-react";
import clsx from "clsx";
import { setTheme, THEME_LABEL, THEMES, useTheme, type Theme } from "@/lib/theme";
import { PageFrame } from "@/components/page-frame";
import { ShortcutSettings } from "@/components/shortcut-settings";
import { Button, Field, Input } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { useVault } from "@/components/vault-context";
import { api, type Me } from "@/lib/api";
import { deriveKeys, KDF_ITERATIONS, randomSalt, rewrapVaultKey } from "@/lib/crypto";
import { rewrapAccountKeys } from "@/lib/content-key";
import { setPreviews, usePreviews } from "@/lib/privacy";
import { ServerView } from "@/components/server-view";
import { PasskeySettings } from "@/components/passkey-ui";

export default function SettingsPage() {
  const { data: me } = useSWR<Me>("/api/me", { refreshInterval: 0 });
  const toast = useToast();
  const { unlock } = useVault();
  const [email, setEmail] = useState("");
  const [savingEmail, setSavingEmail] = useState(false);
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [savingPw, setSavingPw] = useState(false);
  const [pwError, setPwError] = useState("");

  useEffect(() => setEmail(me?.email ?? ""), [me?.email]);

  async function saveEmail(e: React.FormEvent) {
    e.preventDefault();
    setSavingEmail(true);
    try {
      await api("/api/me", { method: "PATCH", json: { email } });
      mutate("/api/me");
      toast(email ? "Email saved — you can sign in with it now" : "Email removed");
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setSavingEmail(false);
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError("");
    if (!me) return;
    if (pw.next.length < 8) return setPwError("New password must be at least 8 characters");
    if (pw.next !== pw.confirm) return setPwError("New passwords don't match");
    setSavingPw(true);
    try {
      const old = await deriveKeys(pw.current, me.kdfSalt, me.kdfIterations);
      const salt = randomSalt();
      const fresh = await deriveKeys(pw.next, salt, KDF_ITERATIONS);
      let encVaultKey: string;
      let keys: { encContentKey?: string; encPrivateKey?: string };
      try {
        encVaultKey = await rewrapVaultKey(old.masterKey, fresh.masterKey, me.encVaultKey);
        // the encryption keys are wrapped with the password too: re-wrap them, or everything would be lost
        keys = await rewrapAccountKeys(old.masterKey, fresh.masterKey, me);
      } catch {
        throw new Error("Current password is wrong");
      }
      await api("/api/me", {
        method: "PATCH",
        json: { password: { currentAuthHash: old.authHash, authHash: fresh.authHash, kdfSalt: salt, kdfIterations: KDF_ITERATIONS, encVaultKey, ...keys } },
      });
      await mutate("/api/me");
      await unlock(pw.next);
      setPw({ current: "", next: "", confirm: "" });
      toast("Password changed. Other devices were signed out.");
    } catch (err) {
      setPwError((err as Error).message);
    } finally {
      setSavingPw(false);
    }
  }

  const card = "rounded-[14px] border border-line bg-panel p-5";
  const h2 = "flex items-center gap-2 text-[16px] font-semibold tracking-[-0.01em]";

  return (
    <PageFrame icon={<Settings size={16} />} title="Settings" subtitle={me ? `Signed in as ${me.username}` : "Loading…"} panelClassName="p-3">
      <div className="grid gap-3 lg:grid-cols-2">
        <section className={card}>
          <h2 className={h2}><UserRound size={16} /> Account</h2>
          <p className="mt-1 text-[13px] text-muted">
            Username <b className="text-fg">{me?.username}</b> — sign in with it or with your email.
          </p>
          <form onSubmit={saveEmail} className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1">
              <Field label="Email" hint="Optional. Lets you sign in with your email instead of your username.">
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@email.com" />
              </Field>
            </div>
            <Button type="submit" loading={savingEmail} disabled={email === (me?.email ?? "")} className="sm:mb-5">Save</Button>
          </form>
        </section>

        <section className={card}>
          <h2 className={h2}><KeyRound size={16} /> Change password</h2>
          <p className="mt-1 text-[13px] text-muted">Your vault is re-encrypted with the new password on this device. Other devices are signed out.</p>
          <form onSubmit={changePassword} className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Field label="Current password"><Input type="password" autoComplete="current-password" required value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} /></Field>
            </div>
            <Field label="New password"><Input type="password" autoComplete="new-password" required value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
            <Field label="Confirm new password"><Input type="password" autoComplete="new-password" required value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></Field>
            {pwError && <p className="rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger sm:col-span-2">{pwError}</p>}
            <div className="sm:col-span-2">
              <Button type="submit" variant="primary" loading={savingPw}>Change password</Button>
            </div>
          </form>
        </section>

        <ShortcutSettings className={`${card} lg:col-span-2`} />

        <section className={card}>
          <h2 className={h2}><ShieldCheck size={16} className="text-emerald-500" /> How your data is protected</h2>
          <ul className="mt-3 space-y-2 text-[13px] leading-relaxed text-muted">
            <li>• Your password never leaves this device. It&apos;s stretched with 600,000 rounds of PBKDF2 to create your keys.</li>
            <li>• Projects, notes, tasks, sketches, files, commands and saved links are encrypted in your browser (AES-256-GCM) before they are sent. The server stores only ciphertext and refuses plain text.</li>
            <li>• What you share is encrypted again for each person, with their public key.</li>
            <li>• The vault also auto-locks after 15 minutes of inactivity or when you reload the page.</li>
            <li>• Because we never see your password, it can&apos;t be reset — forgetting it means losing your data. Keep it safe.</li>
          </ul>
          <ServerView />
          <a href="/security" className="mt-3 block text-[13px] font-medium text-fg/80 hover:underline">How it works, and its limits →</a>
        </section>

        <AppearanceSettings className={card} h2={h2} />
        <PasskeySettings className={card} h2={h2} />
        <PrivacySettings className={card} h2={h2} />

        <section className={card}>
          <h2 className={h2}><Smartphone size={16} /> Use it on your phone</h2>
          <p className="mt-3 text-[13px] leading-relaxed text-muted">
            Open this site on your phone and choose <b>Share → Add to Home Screen</b> (iOS) or <b>Install app</b> (Android). Everything stays in sync automatically.
          </p>
        </section>
      </div>
    </PageFrame>
  );
}

/** Link previews make the server fetch the link, so it sees that address: off unless you turn it on (per device). */
function PrivacySettings({ className, h2 }: { className: string; h2: string }) {
  const on = usePreviews();
  return (
    <section className={className}>
      <h2 className={h2}><Link2 size={16} /> Link previews</h2>
      <label className="mt-3 flex cursor-pointer items-start gap-3 text-[13px] leading-relaxed text-muted">
        <input type="checkbox" checked={on} onChange={(e) => setPreviews(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--color-accent,currentColor)]" />
        <span>
          <b className="text-fg">Show titles and thumbnails for links</b> on this device. To get them, Stash&apos;s server opens the link for you — so it sees
          that address while it does (nothing is stored). Off: links show just their site name. Either way, YouTube thumbnails and site icons load straight from that site, never through Stash.
        </span>
      </label>
    </section>
  );
}

/** Light / Warm / Dark, each shown as a tiny window in its own colours. Saved on this device. */
const THEME_PREVIEW: Record<Theme, { bg: string; pane: string; line: string; fg: string; accent: string; hint: string }> = {
  light: { bg: "#ffffff", pane: "#f4f4f5", line: "rgba(0,0,0,0.1)", fg: "#0a0a0a", accent: "#0a0a0a", hint: "White, black accent" },
  warm: { bg: "#e4e0d6", pane: "#f3f1ea", line: "rgba(58,48,30,0.12)", fg: "#2a2722", accent: "#c15f3c", hint: "Soft paper, terracotta accent — easy on the eyes" },
  dark: { bg: "#000000", pane: "#161616", line: "rgba(255,255,255,0.12)", fg: "#fafafa", accent: "#fafafa", hint: "Black" },
};

function AppearanceSettings({ className, h2 }: { className: string; h2: string }) {
  const current = useTheme();
  return (
    <section className={className}>
      <h2 className={h2}><Palette size={16} /> Appearance</h2>
      <p className="mt-1 text-[13px] text-muted">Saved on this device. The button next to your name cycles through them too.</p>
      <div role="radiogroup" aria-label="Theme" className="mt-4 grid grid-cols-3 gap-2.5">
        {THEMES.map((t) => {
          const p = THEME_PREVIEW[t];
          const on = current === t;
          return (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={on}
              title={p.hint}
              onClick={() => setTheme(t)}
              className={clsx("press rounded-[12px] p-1.5 text-left ring-offset-2 ring-offset-bg transition", on ? "ring-2 ring-accent" : "ring-1 ring-line hover:ring-fg/25")}
            >
              <span className="block overflow-hidden rounded-[8px] border" style={{ background: p.bg, borderColor: p.line }}>
                <span className="flex h-[58px] gap-1.5 p-1.5">
                  <span className="w-[30%] rounded-[5px] p-1" style={{ background: p.pane }}>
                    <span className="block h-1.5 w-full rounded-full" style={{ background: p.accent, opacity: 0.9 }} />
                    <span className="mt-1 block h-1 w-3/4 rounded-full" style={{ background: p.fg, opacity: 0.25 }} />
                    <span className="mt-1 block h-1 w-2/3 rounded-full" style={{ background: p.fg, opacity: 0.25 }} />
                  </span>
                  <span className="flex-1 rounded-[5px] p-1.5" style={{ background: p.pane }}>
                    <span className="block h-1.5 w-2/3 rounded-full" style={{ background: p.fg, opacity: 0.8 }} />
                    <span className="mt-1.5 block h-1 w-full rounded-full" style={{ background: p.fg, opacity: 0.2 }} />
                    <span className="mt-1 block h-1 w-5/6 rounded-full" style={{ background: p.fg, opacity: 0.2 }} />
                  </span>
                </span>
              </span>
              <span className="mt-1.5 block px-0.5 text-[13px] font-medium">{THEME_LABEL[t]}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
