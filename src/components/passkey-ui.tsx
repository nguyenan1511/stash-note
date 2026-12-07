"use client";

import { useCallback, useEffect, useState } from "react";
import useSWR, { mutate } from "swr";
import clsx from "clsx";
import { Fingerprint, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { biometricName, enrollPasskey, passkeySupported, unlockWithPasskey, type StoredPasskey } from "@/lib/passkey";
import { Button, Input } from "./ui/primitives";
import { useToast } from "./ui/toast";
import { lockedByHandRecently, useVault } from "./vault-context";

const KEY = "/api/passkeys";

function useSupported() {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    passkeySupported().then(setOk);
  }, []);
  return ok;
}

/** "Touch ID", "Face ID / Touch ID"… — read after mount (the server can't know the device). */
function useBioName() {
  const [n, setN] = useState("fingerprint");
  useEffect(() => setN(biometricName()), []);
  return n;
}

// One automatic prompt per lock: if the user dismisses it, they get the button, not another prompt.
let autoTried = false;

/**
 * "Unlock with Touch ID" — shown only when this browser can do it and the account has a passkey set up.
 * With `auto`, the Touch ID prompt opens by itself (once per page load, not right after the user pressed Lock). Where
 * the browser insists on a click first (sometimes Safari), that attempt fails quietly and the button stays.
 */
export function PasskeyUnlockButton({ className, onUnlocked, auto }: { className?: string; onUnlocked?: () => void; auto?: boolean }) {
  const supported = useSupported();
  const { data } = useSWR<StoredPasskey[]>(supported ? KEY : null);
  const { setKey } = useVault();
  const bio = useBioName();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ready = !!supported && !!data?.length;

  const run = useCallback(
    async (quiet: boolean) => {
      setBusy(true);
      setError("");
      try {
        setKey(await unlockWithPasskey());
        autoTried = false; // the next time it locks (e.g. after 15 minutes), ask again by itself
        onUnlocked?.();
      } catch (e) {
        const err = e as Error;
        // an automatic attempt that was dismissed or blocked: just leave the button there
        if (!quiet) setError(err.name === "NotAllowedError" ? "Cancelled — try again or use your password" : err.message);
      } finally {
        setBusy(false);
      }
    },
    [setKey, onUnlocked],
  );

  useEffect(() => {
    if (!auto || !ready || autoTried || lockedByHandRecently()) return;
    const go = () => {
      if (autoTried || document.visibilityState !== "visible") return;
      autoTried = true;
      void run(true);
    };
    if (document.visibilityState === "visible" && document.hasFocus()) {
      const t = setTimeout(go, 150);
      return () => clearTimeout(t);
    }
    // in a background tab: wait until the user comes to it
    window.addEventListener("focus", go, { once: true });
    return () => window.removeEventListener("focus", go);
  }, [auto, ready, run]);

  if (!ready) return null;
  return (
    <div className={className}>
      <Button type="button" variant="secondary" loading={busy} className="w-full" onClick={() => run(false)}>
        {!busy && <Fingerprint size={16} />} Unlock with {bio}
      </Button>
      {error && <p className="mt-2 text-center text-[13px] text-danger">{error}</p>}
    </div>
  );
}

/** Settings: turn fingerprint / Face ID unlock on for this device, see and remove devices. */
export function PasskeySettings({ className, h2 }: { className: string; h2: string }) {
  const supported = useSupported();
  const { data: keys } = useSWR<StoredPasskey[]>(KEY);
  const toast = useToast();
  const bio = useBioName();
  const [adding, setAdding] = useState(false);
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await enrollPasskey(pw);
      await mutate(KEY);
      setAdding(false);
      setPw("");
      toast(`${bio} unlock is on for this device`);
    } catch (err) {
      const x = err as Error;
      setError(x.name === "NotAllowedError" ? "Cancelled" : x.name === "InvalidStateError" ? "This device is already set up" : x.message);
    } finally {
      setBusy(false);
    }
  }

  const date = (s: string) => new Date(s).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

  return (
    <section className={className}>
      <h2 className={h2}>
        <Fingerprint size={16} /> Unlock with fingerprint or face
      </h2>
      <p className="mt-2 text-[13px] leading-relaxed text-muted">
        Open the vault (and a new browser) with {supported === false ? "Touch ID, Face ID or Windows Hello" : bio} instead of typing your password. Your keys are
        stored encrypted with a secret only this device&apos;s passkey can release after it checks it&apos;s you — Stash never sees your fingerprint or the
        secret. Your password still works, and is still needed if you lose every device.
      </p>

      {!!keys?.length && (
        <ul className="mt-3 divide-y divide-line rounded-[10px] border border-line">
          {keys.map((k) => (
            <li key={k.id} className="flex items-center gap-3 px-3 py-2.5 text-[13px]">
              <Fingerprint size={15} className="shrink-0 text-faint" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{k.name || "Passkey"}</span>
                <span className="block text-[12px] text-faint">
                  Added {date(k.createdAt)}
                  {k.lastUsedAt ? ` · last used ${date(k.lastUsedAt)}` : ""}
                </span>
              </span>
              <button
                type="button"
                aria-label="Remove"
                onClick={async () => {
                  await api(`${KEY}/${k.id}`, { method: "DELETE" }).catch((e) => toast(e.message, "error"));
                  mutate(KEY);
                }}
                className="grid h-8 w-8 place-items-center rounded-full text-faint hover:bg-fg/[0.06] hover:text-danger"
              >
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {supported === false ? (
        <p className="mt-3 text-[12.5px] text-faint">This browser or device can&apos;t do it. It works in recent Safari and Chrome on Mac, iPhone and Android.</p>
      ) : adding ? (
        <form onSubmit={add} className="mt-3 space-y-2">
          <Input type="password" autoFocus autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Your password, once" aria-label="Password" />
          {error && <p className="text-[13px] text-danger">{error}</p>}
          <div className="flex gap-2">
            <Button type="submit" variant="primary" size="sm" loading={busy} disabled={!pw}>
              Continue
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setAdding(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <Button size="sm" className={clsx("mt-3")} onClick={() => setAdding(true)} disabled={supported === null}>
          <Fingerprint size={14} /> Set up on this device
        </Button>
      )}
    </section>
  );
}
