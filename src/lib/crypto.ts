// Browser-side cryptography (Web Crypto). The raw password and vault key never leave the device.
//
//   masterKey  = PBKDF2-SHA256(password, kdfSalt, iterations)        -> 256 bits, stays on device
//   authHash   = PBKDF2-SHA256(masterKey, password, 1)               -> sent to server for login
//   vaultKey   = random AES-256-GCM key, stored on server encrypted with masterKey
//   vault item = AES-GCM(vaultKey, JSON)                             -> server stores ciphertext only

export const KDF_ITERATIONS = 600_000;

const enc = new TextEncoder();
const dec = new TextDecoder();

export const b64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};
export const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const randomSalt = () => b64(crypto.getRandomValues(new Uint8Array(16)));

async function pbkdf2(material: Uint8Array, salt: Uint8Array, iterations: number) {
  const base = await crypto.subtle.importKey("raw", material as BufferSource, "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(
    await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, base, 256),
  );
}

export async function deriveKeys(password: string, saltB64: string, iterations: number) {
  const masterBits = await pbkdf2(enc.encode(password), unb64(saltB64), iterations);
  const authHash = b64(await pbkdf2(masterBits, enc.encode(password), 1));
  const masterKey = await crypto.subtle.importKey("raw", masterBits as BufferSource, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
  return { authHash, masterKey };
}

async function seal(key: CryptoKey, plain: Uint8Array) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain as BufferSource);
  return `${b64(iv)}.${b64(ct)}`;
}

async function open(key: CryptoKey, sealed: string) {
  const [iv, ct] = sealed.split(".");
  return new Uint8Array(
    await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) as BufferSource }, key, unb64(ct) as BufferSource),
  );
}

/** Creates a new vault key and returns it plus its encrypted form for the server. */
export async function createVaultKey(masterKey: CryptoKey) {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const encVaultKey = await seal(masterKey, raw);
  const vaultKey = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  return { vaultKey, encVaultKey };
}

export async function unwrapVaultKey(masterKey: CryptoKey, encVaultKey: string) {
  const raw = await open(masterKey, encVaultKey);
  const key = await crypto.subtle.importKey("raw", raw as BufferSource, "AES-GCM", false, ["encrypt", "decrypt"]);
  raw.fill(0);
  return key;
}

/** Re-encrypt the vault key under a new master key (password change). */
export async function rewrapVaultKey(oldMaster: CryptoKey, newMaster: CryptoKey, encVaultKey: string) {
  const raw = await open(oldMaster, encVaultKey);
  const sealed = await seal(newMaster, raw);
  raw.fill(0);
  return sealed;
}

/** Raw bytes in and out of the "iv.ct" format (used for wrapped keys). */
export const sealBytes = (key: CryptoKey, plain: Uint8Array) => seal(key, plain);
export const openBytes = (key: CryptoKey, sealed: string) => open(key, sealed);
export const encryptText = (key: CryptoKey, value: string) => seal(key, enc.encode(value));
export const decryptText = async (key: CryptoKey, sealed: string) => dec.decode(await open(key, sealed));

export const encryptJson = (key: CryptoKey, value: unknown) => seal(key, enc.encode(JSON.stringify(value)));
export const decryptJson = async <T>(key: CryptoKey, sealed: string) => JSON.parse(dec.decode(await open(key, sealed))) as T;

export function generatePassword(length = 20, opts = { symbols: true, numbers: true }) {
  let chars = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  if (opts.numbers) chars += "23456789";
  if (opts.symbols) chars += "!@#$%^&*-_=+?";
  const out: string[] = [];
  const max = 256 - (256 % chars.length); // avoid modulo bias
  while (out.length < length) {
    for (const b of crypto.getRandomValues(new Uint8Array(length * 2))) {
      if (b < max && out.length < length) out.push(chars[b % chars.length]);
    }
  }
  return out.join("");
}
