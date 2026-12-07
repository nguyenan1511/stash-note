// Keys for end-to-end encryption (docs/e2e-encryption-plan.md).
//
//  contentKey  AES-256-GCM; encrypts everything the user types (projects, notes, tasks, commands, saved links, file keys)
//  privateKey  ECDH P-256; opens what other people share with this user (their browser encrypts it for our publicKey)
//
// The server keeps both only wrapped with the user's masterKey (User.encContentKey / encPrivateKey), which never
// leaves the device. Between visits they are remembered on this device as NON-EXTRACTABLE CryptoKeys in IndexedDB:
// the page can use them, but no script can read their bytes out. Signing out deletes them.

import { useSyncExternalStore } from "react";
import { api, type Me } from "@/lib/api";
import { b64, createVaultKey as createWrappedKey, sealBytes, openBytes, unwrapVaultKey as unwrapKey } from "@/lib/crypto";

const DB = "stash-keys";
const STORE = "keys";
const ID = "content";
const ECDH = { name: "ECDH", namedCurve: "P-256" } as const;

type Stored = { userId: string; key: CryptoKey; priv?: CryptoKey };

function idb<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(STORE, mode);
      const req = run(tx.objectStore(STORE));
      tx.oncomplete = () => {
        db.close();
        resolve(req.result);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

/* ---------- a tiny store, so components (and api()) can wait for the keys ---------- */

export type ContentKeyState = { status: "loading" | "locked" | "ready"; key: CryptoKey | null; priv: CryptoKey | null; userId: string | null };

let state: ContentKeyState = { status: "loading", key: null, priv: null, userId: null };
const listeners = new Set<() => void>();
let waiters: ((k: CryptoKey) => void)[] = [];
const emit = (next: ContentKeyState) => {
  state = next;
  listeners.forEach((l) => l());
  if (next.key) {
    const w = waiters;
    waiters = [];
    w.forEach((r) => r(next.key!));
  }
};

/** The keys for the signed-in user, if this device has them. */
export function useContentKey() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}

export const getContentKey = () => state.key;
export const getPrivateKey = () => state.priv;

/** Resolves once the content key is available (straight away when it already is). */
export function waitForContentKey(): Promise<CryptoKey> {
  if (state.key) return Promise.resolve(state.key);
  return new Promise((r) => waiters.push(r));
}

/** Load the remembered keys for this user from the device, if any. */
export async function loadContentKey(userId: string) {
  if (state.key && state.userId === userId) return;
  try {
    const stored = await idb<Stored | undefined>("readonly", (s) => s.get(ID));
    if (stored && stored.userId === userId && stored.priv) return emit({ status: "ready", key: stored.key, priv: stored.priv, userId });
  } catch {
    // private mode / storage blocked: fall through to locked; the keys then live for this page only
  }
  emit({ status: "locked", key: null, priv: null, userId });
}

async function remember(userId: string, key: CryptoKey, priv: CryptoKey) {
  emit({ status: "ready", key, priv, userId });
  try {
    await idb("readwrite", (s) => s.put({ userId, key, priv } satisfies Stored, ID));
  } catch {
    // storage unavailable: the keys work until the page is closed
  }
}

/* ---------- creating and unwrapping ---------- */

/** New key pair; the private half leaves this function only encrypted with masterKey (and as a non-extractable key). */
async function newKeyPair(masterKey: CryptoKey) {
  const pair = await crypto.subtle.generateKey(ECDH, true, ["deriveKey"]);
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  const encPrivateKey = await sealBytes(masterKey, pkcs8);
  const priv = await crypto.subtle.importKey("pkcs8", pkcs8, ECDH, false, ["deriveKey"]);
  pkcs8.fill(0);
  const publicKey = b64(await crypto.subtle.exportKey("spki", pair.publicKey));
  return { priv, publicKey, encPrivateKey };
}

async function unwrapPrivateKey(masterKey: CryptoKey, encPrivateKey: string) {
  const pkcs8 = await openBytes(masterKey, encPrivateKey);
  const priv = await crypto.subtle.importKey("pkcs8", pkcs8 as BufferSource, ECDH, false, ["deriveKey"]);
  pkcs8.fill(0);
  return priv;
}

/** Everything a new account needs (sent with sign-up). */
export async function newAccountKeys(masterKey: CryptoKey) {
  const { vaultKey: key, encVaultKey: encContentKey } = await createWrappedKey(masterKey);
  const { priv, publicKey, encPrivateKey } = await newKeyPair(masterKey);
  return { key, priv, encContentKey, publicKey, encPrivateKey };
}

/** After sign-up: keep the keys just created on this device. */
export const rememberAccountKeys = (userId: string, k: { key: CryptoKey; priv: CryptoKey }) => remember(userId, k.key, k.priv);

/**
 * With the password in hand (sign-in, unlock): unwrap the keys and keep them on this device.
 * Accounts made before end-to-end encryption get them now; the server accepts them only while none are set.
 */
export async function ensureContentKey(masterKey: CryptoKey, me: Me) {
  let encContentKey = me.encContentKey;
  let encPrivateKey = me.encPrivateKey;
  const setup: { encContentKey?: string; publicKey?: string; encPrivateKey?: string } = {};
  let key: CryptoKey | null = encContentKey ? await unwrapKey(masterKey, encContentKey) : null;
  let priv: CryptoKey | null = encPrivateKey ? await unwrapPrivateKey(masterKey, encPrivateKey) : null;
  if (!key) {
    const k = await createWrappedKey(masterKey);
    key = k.vaultKey;
    setup.encContentKey = encContentKey = k.encVaultKey;
  }
  if (!priv) {
    const p = await newKeyPair(masterKey);
    priv = p.priv;
    setup.publicKey = p.publicKey;
    setup.encPrivateKey = encPrivateKey = p.encPrivateKey;
  }
  if (Object.keys(setup).length) {
    try {
      await api("/api/me", { method: "PATCH", json: { keys: setup } });
    } catch {
      // another device set them up first: use those
      const fresh = await api<Me>("/api/me");
      if (!fresh.encContentKey || !fresh.encPrivateKey) throw new Error("Couldn't set up encryption — try again");
      key = await unwrapKey(masterKey, fresh.encContentKey);
      priv = await unwrapPrivateKey(masterKey, fresh.encPrivateKey);
    }
  }
  return remember(me.id, key, priv);
}

/** Password change: the same keys, wrapped with the new master key. */
export async function rewrapAccountKeys(oldMaster: CryptoKey, newMaster: CryptoKey, me: Me) {
  const out: { encContentKey?: string; encPrivateKey?: string } = {};
  if (me.encContentKey) out.encContentKey = await sealBytes(newMaster, await openBytes(oldMaster, me.encContentKey));
  if (me.encPrivateKey) out.encPrivateKey = await sealBytes(newMaster, await openBytes(oldMaster, me.encPrivateKey));
  return out;
}

/** Sign-out: forget the keys on this device. */
export async function forgetContentKey() {
  emit({ status: "locked", key: null, priv: null, userId: null });
  try {
    await idb("readwrite", (s) => s.delete(ID));
  } catch {}
}

