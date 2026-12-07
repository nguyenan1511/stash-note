// Unlock with fingerprint / Face ID — WebAuthn passkeys with the PRF extension.
//
// After the user verifies (Touch ID, Face ID, Windows Hello, Android fingerprint), the authenticator returns a secret
// derived from the passkey and a salt we choose. That secret becomes an AES key that wraps the account's keys (vault,
// content, sharing). The server stores only the wrapped copies (/api/passkeys); without the passkey — and the user's
// finger or face — they can't be opened. The password still works, and is still the way back in on any device.

import { api, type Me } from "@/lib/api";
import { b64, deriveKeys, openBytes, sealBytes, unb64 } from "@/lib/crypto";
import { ensureContentKey, rememberAccountKeys } from "@/lib/content-key";

export type StoredPasskey = {
  id: string;
  credentialId: string;
  name: string;
  salt: string;
  wrappedVault: string;
  wrappedContent: string;
  wrappedPrivate: string;
  createdAt: string;
  lastUsedAt: string | null;
};

const ECDH = { name: "ECDH", namedCurve: "P-256" } as const;
const b64url = (buf: ArrayBuffer | Uint8Array) => b64(buf).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s: string) => unb64(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));

type PrfResults = { prf?: { enabled?: boolean; results?: { first?: ArrayBuffer } } };

/** Can this browser + device do it? (a platform authenticator that verifies the user, and the PRF extension) */
export async function passkeySupported(): Promise<boolean> {
  if (typeof window === "undefined" || !window.PublicKeyCredential || !window.isSecureContext) return false;
  try {
    const caps = await (PublicKeyCredential as unknown as { getClientCapabilities?: () => Promise<Record<string, boolean>> }).getClientCapabilities?.();
    if (caps && caps["extension:prf"] === false) return false;
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/** The PRF secret → an AES-GCM key (HKDF, so the raw secret is never used as a key directly). */
async function keyFromPrf(secret: ArrayBuffer) {
  const base = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: new TextEncoder().encode("stash passkey unlock v1") },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

function deviceName() {
  const ua = navigator.userAgent;
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "This device";
  const br = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "";
  return br ? `${os} · ${br}` : os;
}

/** Ask the authenticator for the PRF secret of one of `keys` (the user picks / verifies). */
async function evaluate(keys: { credentialId: string; salt: string }[]) {
  const cred = (await navigator.credentials.get({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rpId: location.hostname,
      allowCredentials: keys.map((k) => ({ type: "public-key" as const, id: unb64url(k.credentialId) as BufferSource })),
      userVerification: "required",
      timeout: 60_000,
      extensions: { prf: { evalByCredential: Object.fromEntries(keys.map((k) => [k.credentialId, { first: unb64(k.salt) as BufferSource }])) } } as AuthenticationExtensionsClientInputs,
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error("Cancelled");
  const secret = (cred.getClientExtensionResults() as PrfResults).prf?.results?.first;
  if (!secret) throw new Error("This device can't unlock with a passkey — use your password");
  return { credentialId: b64url(cred.rawId), secret };
}

/**
 * Turn on fingerprint / Face ID unlock for this device. Needs the password once, to get at the keys to wrap.
 */
export async function enrollPasskey(password: string): Promise<StoredPasskey> {
  let me = await api<Me>("/api/me");
  const { masterKey } = await deriveKeys(password, me.kdfSalt, me.kdfIterations);
  let vaultRaw: Uint8Array;
  try {
    vaultRaw = await openBytes(masterKey, me.encVaultKey);
  } catch {
    throw new Error("Wrong password");
  }
  if (!me.encContentKey || !me.encPrivateKey) {
    await ensureContentKey(masterKey, me);
    me = await api<Me>("/api/me");
  }
  const contentRaw = await openBytes(masterKey, me.encContentKey!);
  const pkcs8 = await openBytes(masterKey, me.encPrivateKey!);

  const salt = crypto.getRandomValues(new Uint8Array(32));
  const created = (await navigator.credentials.create({
    publicKey: {
      rp: { name: "Stash", id: location.hostname },
      user: { id: new TextEncoder().encode(me.id) as BufferSource, name: me.username, displayName: me.username },
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      pubKeyCredParams: [
        { type: "public-key", alg: -7 },
        { type: "public-key", alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: "platform", residentKey: "preferred", userVerification: "required" },
      timeout: 60_000,
      extensions: { prf: { eval: { first: salt } } } as AuthenticationExtensionsClientInputs,
    },
  })) as PublicKeyCredential | null;
  if (!created) throw new Error("Cancelled");
  const ext = created.getClientExtensionResults() as PrfResults;
  if (ext.prf?.enabled === false) throw new Error("This device's passkeys can't unlock encrypted data — keep using your password");
  const credentialId = b64url(created.rawId);
  // some authenticators return the secret right away; others only when the passkey is used
  const secret = ext.prf?.results?.first ?? (await evaluate([{ credentialId, salt: b64(salt) }])).secret;
  const key = await keyFromPrf(secret);
  const stored = await api<StoredPasskey>("/api/passkeys", {
    method: "POST",
    json: {
      credentialId,
      name: deviceName(),
      salt: b64(salt),
      wrappedVault: await sealBytes(key, vaultRaw),
      wrappedContent: await sealBytes(key, contentRaw),
      wrappedPrivate: await sealBytes(key, pkcs8),
    },
  });
  [vaultRaw, contentRaw, pkcs8].forEach((x) => x.fill(0));
  markPasskeyOffered(me.id);
  return stored;
}

/**
 * Unlock with fingerprint / Face ID: returns the vault key, and keeps the content + sharing keys on this device
 * (as at sign-in). Throws if there is no passkey for this account, or the user cancels.
 */
export async function unlockWithPasskey(): Promise<CryptoKey> {
  const [me, keys] = await Promise.all([api<Me>("/api/me"), api<StoredPasskey[]>("/api/passkeys")]);
  if (!keys.length) throw new Error("Fingerprint unlock isn't set up — use your password");
  const { credentialId, secret } = await evaluate(keys);
  const pk = keys.find((k) => k.credentialId === credentialId);
  if (!pk) throw new Error("This passkey isn't set up for this account");
  const key = await keyFromPrf(secret);
  const vaultRaw = await openBytes(key, pk.wrappedVault);
  const vaultKey = await crypto.subtle.importKey("raw", vaultRaw as BufferSource, "AES-GCM", false, ["encrypt", "decrypt"]);
  vaultRaw.fill(0);
  if (pk.wrappedContent && pk.wrappedPrivate) {
    const contentRaw = await openBytes(key, pk.wrappedContent);
    const pkcs8 = await openBytes(key, pk.wrappedPrivate);
    const content = await crypto.subtle.importKey("raw", contentRaw as BufferSource, "AES-GCM", false, ["encrypt", "decrypt"]);
    const priv = await crypto.subtle.importKey("pkcs8", pkcs8 as BufferSource, ECDH, false, ["deriveKey"]);
    contentRaw.fill(0);
    pkcs8.fill(0);
    await rememberAccountKeys(me.id, { key: content, priv });
  }
  api(`/api/passkeys/${pk.id}`, { method: "PATCH" }).catch(() => {});
  return vaultKey;
}

/** Asked once per device and account whether to turn it on (at sign-in) — not again after a yes or a no. */
const OFFER = (userId: string) => `stash:touchid-offered:${userId}`;
export const markPasskeyOffered = (userId: string) => {
  try {
    localStorage.setItem(OFFER(userId), "1");
  } catch {}
};
export async function shouldOfferPasskey(userId: string) {
  try {
    if (localStorage.getItem(OFFER(userId))) return false;
  } catch {
    return false;
  }
  return passkeySupported();
}

/** Short, friendly name for the platform's verification ("Touch ID", "Face ID"…). */
export function biometricName() {
  if (typeof navigator === "undefined") return "fingerprint";
  const ua = navigator.userAgent;
  if (/iPhone|iPad/.test(ua)) return "Face ID / Touch ID";
  if (/Mac/.test(ua)) return "Touch ID";
  if (/Windows/.test(ua)) return "Windows Hello";
  return "fingerprint";
}
