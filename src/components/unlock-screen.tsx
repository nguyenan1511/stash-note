"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LockKeyhole } from "lucide-react";
import { api, type Me } from "@/lib/api";
import { deriveKeys, unwrapVaultKey } from "@/lib/crypto";
import { ensureContentKey, forgetContentKey } from "@/lib/content-key";
import { Button, Input } from "./ui/primitives";
import { useVault } from "./vault-context";
import { PasskeyUnlockButton } from "./passkey-ui";

/**
 * Shown when this device doesn't have the keys to decrypt the account (new browser, cleared storage, or an account
 * from before end-to-end encryption). The password unlocks them here; it is never sent — only a hash of it, as at sign-in.
 */
export function UnlockScreen({ username }: { username: string }) {
  const router = useRouter();
  const { setKey } = useVault();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    setError("");
    try {
      const me = await api<Me>("/api/me");
      const { masterKey } = await deriveKeys(password, me.kdfSalt, me.kdfIterations);
      try {
        setKey(await unwrapVaultKey(masterKey, me.encVaultKey));
      } catch {
        throw new Error("Wrong password");
      }
      await ensureContentKey(masterKey, me);
      setPassword("");
    } catch (err) {
      setError((err as Error).message || "Couldn't unlock — try again");
    } finally {
      setBusy(false);
    }
  }

  async function signOut() {
    await forgetContentKey();
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="grid min-h-dvh place-items-center p-5">
      <form onSubmit={submit} className="glass-strong w-full max-w-[380px] rounded-[22px] p-6">
        <span className="grid h-11 w-11 place-items-center rounded-[12px] bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
          <LockKeyhole size={20} />
        </span>
        <h1 className="mt-4 text-[20px] font-semibold tracking-[-0.02em]">Unlock your notes</h1>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
          Your notes are encrypted, and this device doesn&apos;t have the key yet. Enter the password for <b className="text-fg">{username}</b> to unlock them here.
          This device will remember the key until you sign out.
        </p>
        <Input
          type="password"
          autoFocus
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Password"
          aria-label="Password"
          className="mt-4"
        />
        {error && (
          <p role="alert" className="mt-2 text-[13px] text-danger">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" className="mt-4 w-full" disabled={!password} loading={busy}>
          Unlock
        </Button>
        <PasskeyUnlockButton className="mt-2" auto />
        <button type="button" onClick={signOut} className="mt-3 w-full text-center text-[13px] text-muted hover:text-fg">
          Sign out
        </button>
      </form>
    </div>
  );
}
