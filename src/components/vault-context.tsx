"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { deriveKeys, unwrapVaultKey } from "@/lib/crypto";
import { ensureContentKey } from "@/lib/content-key";
import { api, type Me } from "@/lib/api";

const AUTO_LOCK_MS = 15 * 60_000;

/** When the user last pressed Lock — so Touch ID doesn't pop up again right after (components/passkey-ui.tsx). */
let lockedByHand = 0;
export const lockedByHandRecently = () => Date.now() - lockedByHand < 60_000;

type VaultCtx = {
  key: CryptoKey | null;
  setKey: (k: CryptoKey | null) => void;
  unlock: (password: string) => Promise<void>;
  lock: () => void;
};

const Ctx = createContext<VaultCtx | null>(null);

/**
 * Holds the decrypted vault key in memory only. It is never written to storage,
 * and is dropped after 15 minutes of inactivity, on lock, or on page reload.
 */
export function VaultProvider({ children }: { children: React.ReactNode }) {
  const [key, setKey] = useState<CryptoKey | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const lock = useCallback(() => {
    lockedByHand = Date.now();
    setKey(null);
  }, []);

  const unlock = useCallback(async (password: string) => {
    const me = await api<Me>("/api/me");
    const { masterKey } = await deriveKeys(password, me.kdfSalt, me.kdfIterations);
    try {
      setKey(await unwrapVaultKey(masterKey, me.encVaultKey));
    } catch {
      throw new Error("Wrong password");
    }
    // the password is at hand: make sure this device also has the content key
    await ensureContentKey(masterKey, me).catch(() => {});
  }, []);

  useEffect(() => {
    if (!key) return;
    const reset = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setKey(null), AUTO_LOCK_MS);
    };
    reset();
    const events = ["pointerdown", "keydown", "scroll"] as const;
    events.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    return () => {
      if (timer.current) clearTimeout(timer.current);
      events.forEach((e) => window.removeEventListener(e, reset));
    };
  }, [key]);

  return <Ctx.Provider value={{ key, setKey, unlock, lock }}>{children}</Ctx.Provider>;
}

export function useVault() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useVault outside provider");
  return c;
}
