// End-to-end encryption in the browser (docs/e2e-encryption-plan.md).
//
// Every request goes through api() (lib/api.ts), which uses this module to
//   - encrypt the text fields of what it sends (sealRequest): each becomes "e1:<iv>.<ciphertext>" with the content key;
//   - decrypt every "e1:…" string in what comes back (openDeep), and open shared copies ($share envelopes).
// The server only ever stores and returns ciphertext for these fields, and refuses plain text for them.

import { b64, decryptText, encryptText, openBytes, sealBytes, unb64 } from "@/lib/crypto";
import { getPrivateKey, waitForContentKey } from "@/lib/content-key";

export const SEALED = "e1:";
/** Same, but the text was gzipped before encrypting (sketches: large, and compress well). */
export const SEALED_GZ = "e1z:";
export const isSealed = (v: unknown): v is string => typeof v === "string" && (v.startsWith(SEALED) || v.startsWith(SEALED_GZ));

/** Shown in place of anything this device can't decrypt (it should never happen with the right keys). */
export const UNREADABLE = "🔒 (can't decrypt on this device)";

/* ---------- strings ---------- */

const opened = new Map<string, string>(); // ciphertext -> plain text (ciphertexts are unique: random IV)

export async function sealStr(v: string): Promise<string> {
  if (!v || isSealed(v)) return v;
  return SEALED + (await encryptText(await waitForContentKey(), v));
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  return new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream)).arrayBuffer());
}

/** Compress, then encrypt: for large values (a sketch's scene), so they stay under the upload limit. */
export async function sealBig(v: string): Promise<string> {
  if (!v || isSealed(v)) return v;
  if (typeof CompressionStream === "undefined") return sealStr(v);
  const gz = await pipe(new TextEncoder().encode(v), new CompressionStream("gzip"));
  return SEALED_GZ + (await sealBytes(await waitForContentKey(), gz));
}

export async function openStr(v: string): Promise<string> {
  if (!isSealed(v)) return v;
  const hit = opened.get(v);
  if (hit !== undefined) return hit;
  try {
    const plain = v.startsWith(SEALED_GZ)
      ? new TextDecoder().decode(await pipe(await openBytes(await waitForContentKey(), v.slice(SEALED_GZ.length)), new DecompressionStream("gzip")))
      : await decryptText(await waitForContentKey(), v.slice(SEALED.length));
    if (opened.size > 20_000) opened.clear();
    opened.set(v, plain);
    return plain;
  } catch {
    return UNREADABLE;
  }
}

/* ---------- responses ---------- */

/** Which project a task / note belongs to (for keeping shared copies up to date after a change). */
export const projectOf = new Map<string, string>();

/** Per-file keys (raw, base64) learned from shared copies, for files this device can't unwrap with its own key. */
export const sharedFileKeys = new Map<string, string>();

/** Decrypt every sealed string and open every shared copy inside a response. */
export async function openDeep<T>(v: T): Promise<T> {
  if (typeof v === "string") return (isSealed(v) ? await openStr(v) : v) as T;
  if (Array.isArray(v)) return (await Promise.all(v.map((x) => openDeep(x)))) as T;
  if (!v || typeof v !== "object") return v;
  const { $share, ...rest } = v as Record<string, unknown> & { $share?: { data: string; wrapped: string } };
  const out: Record<string, unknown> = Object.fromEntries(await Promise.all(Object.entries(rest).map(async ([k, x]) => [k, await openDeep(x)] as const)));
  if (typeof out.id === "string" && typeof out.projectId === "string") projectOf.set(out.id, out.projectId);
  if ($share) Object.assign(out, await openShare($share));
  return out as T;
}

/** Lists the server can't sort (the names are ciphertext) are sorted here, after decrypting. */
export const byName = <T,>(list: T[]) => [...list].sort((a, b) => String((a as { name?: string }).name ?? "").localeCompare(String((b as { name?: string }).name ?? ""), undefined, { sensitivity: "base" }));

/* ---------- requests: which fields are encrypted ---------- */

type Body = Record<string, unknown>;
const sealFields = (b: Body, names: string[], lists: string[] = []) =>
  Promise.all([
    ...names.map(async (n) => typeof b[n] === "string" && (b[n] = await sealStr(b[n] as string))),
    ...lists.map(async (n) => Array.isArray(b[n]) && (b[n] = await Promise.all((b[n] as string[]).map(sealStr)))),
  ]);
const each = (key: string, fn: (row: Body) => Promise<unknown>) => (b: Body) => Promise.all(((b[key] as Body[]) ?? []).map(fn));

const PROJECT = (b: Body) => sealFields(b, ["name", "description"]);
const ITEM = (b: Body) => sealFields(b, b.type === "image" ? ["section", "label"] : ["section", "label", "content"]);
const TASK = (b: Body) => sealFields(b, ["title", "notes"], ["tags"]);
const COMMAND = (b: Body) => sealFields(b, ["name", "command", "note"]);

const RULES: [method: string, path: RegExp, seal: (b: Body) => Promise<unknown>][] = [
  ["POST", /^\/api\/projects$/, PROJECT],
  ["PATCH", /^\/api\/projects\/[^/]+$/, PROJECT],
  ["POST", /^\/api\/projects\/[^/]+\/items$/, ITEM],
  ["PATCH", /^\/api\/items\/[^/]+$/, ITEM],
  ["POST", /^\/api\/projects\/[^/]+\/tasks$/, TASK],
  ["PATCH", /^\/api\/tasks\/[^/]+$/, TASK],
  ["POST", /^\/api\/projects\/[^/]+\/tasks\/import$/, each("rows", TASK)],
  ["POST", /^\/api\/tasks\/[^/]+\/resources$/, (b) => sealFields(b, ["url", "label"])],
  ["PUT", /^\/api\/tasks\/[^/]+\/drawing$/, async (b) => {
    if (typeof b.data === "string") b.data = await sealBig(b.data);
    if (typeof b.preview === "string") b.preview = await sealStr(b.preview);
  }],
  ["POST", /^\/api\/commands$/, COMMAND],
  ["PATCH", /^\/api\/commands\/[^/]+$/, COMMAND],
  ["POST", /^\/api\/commands\/import$/, async (b) => Promise.all([each("creates", COMMAND)(b), each("updates", COMMAND)(b)])],
  ["POST", /^\/api\/media$/, (b) => sealFields(b, [], ["urls"])],
];

/** A copy of the JSON body with its private fields encrypted, ready to send. */
export async function sealRequest(method: string, url: string, body: unknown): Promise<unknown> {
  const path = url.split("?")[0];
  const rule = RULES.find(([m, re]) => m === method && re.test(path));
  if (!rule || !body || typeof body !== "object") return body;
  const copy = structuredClone(body) as Body;
  await rule[2](copy);
  return copy;
}

/* ---------- files: each has its own key; the bytes are encrypted before upload ---------- */

const IV = 12;

async function importRaw(raw: Uint8Array, usages: KeyUsage[]) {
  return crypto.subtle.importKey("raw", raw as BufferSource, "AES-GCM", false, usages);
}

/** Replace the "file" of an upload form with its ciphertext, plus the (encrypted) key and the real type and size. */
export async function sealUpload(form: FormData): Promise<{ form: FormData; rawKey: string }> {
  const file = form.get("file");
  if (!(file instanceof File)) return { form, rawKey: "" };
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(IV));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await importRaw(raw, ["encrypt"]), await file.arrayBuffer()));
  const sealed = new Uint8Array(IV + ct.length);
  sealed.set(iv);
  sealed.set(ct, IV);
  const out = new FormData();
  form.forEach((v, k) => k !== "file" && out.append(k, v));
  out.append("file", new File([sealed], "encrypted.bin", { type: "application/octet-stream" }));
  out.append("mime", file.type || "application/octet-stream");
  out.append("size", String(file.size));
  out.append("key", await sealStr(b64(raw)));
  return { form: out, rawKey: b64(raw) };
}

const fileUrls = new Map<string, Promise<string>>();

/** The raw key of one of my files (for putting into a shared copy). */
export async function myFileKey(id: string): Promise<string | null> {
  const r = await fetch(`/api/files/${id}`, { method: "HEAD", credentials: "same-origin" });
  const k = r.headers.get("X-Stash-Key");
  return k ? openStr(k) : null;
}

/** Fetch a file and decrypt it in the browser; resolves to an object URL (cached). */
export function fileObjectUrl(id: string): Promise<string> {
  let p = fileUrls.get(id);
  if (!p) {
    p = (async () => {
      const r = await fetch(`/api/files/${id}`, { credentials: "same-origin" });
      if (!r.ok) throw new Error("File not found");
      const mime = r.headers.get("X-Stash-Mime") || r.headers.get("Content-Type") || "application/octet-stream";
      const keyHeader = r.headers.get("X-Stash-Key");
      const bytes = new Uint8Array(await r.arrayBuffer());
      if (!keyHeader) return URL.createObjectURL(new Blob([bytes], { type: mime })); // a file from before encryption
      const raw = sharedFileKeys.get(id) ?? (await openStr(keyHeader));
      if (raw === UNREADABLE) throw new Error("Can't decrypt this file");
      const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, IV) }, await importRaw(unb64(raw), ["decrypt"]), bytes.slice(IV));
      return URL.createObjectURL(new Blob([plain], { type: mime }));
    })();
    p.catch(() => fileUrls.delete(id));
    fileUrls.set(id, p);
  }
  return p;
}

/** Remember a freshly uploaded file's key, so it shows at once without asking the server. */
export const rememberFileKey = (id: string, rawKey: string) => rawKey && sharedFileKeys.set(id, rawKey);

/* ---------- shared copies: a per-share key, wrapped for the recipient's public key ---------- */

const ECDH = { name: "ECDH", namedCurve: "P-256" } as const;

async function deriveFor(priv: CryptoKey, pub: CryptoKey, usage: KeyUsage) {
  return crypto.subtle.deriveKey({ name: "ECDH", public: pub }, priv, { name: "AES-GCM", length: 256 }, false, [usage]);
}

async function sealWith(key: CryptoKey, plain: Uint8Array) {
  const iv = crypto.getRandomValues(new Uint8Array(IV));
  return `${b64(iv)}.${b64(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain as BufferSource))}`;
}
async function openWith(key: CryptoKey, sealed: string) {
  const [iv, ct] = sealed.split(".");
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) as BufferSource }, key, unb64(ct) as BufferSource));
}

/** Encrypt a share key for someone's public key: a throwaway key pair + ECDH, so only their private key opens it. */
async function wrapFor(publicKeyB64: string, raw: Uint8Array) {
  const theirs = await crypto.subtle.importKey("spki", unb64(publicKeyB64) as BufferSource, ECDH, false, []);
  const eph = await crypto.subtle.generateKey(ECDH, true, ["deriveKey"]);
  const k = await deriveFor(eph.privateKey, theirs, "encrypt");
  return JSON.stringify({ e: b64(await crypto.subtle.exportKey("spki", eph.publicKey)), c: await sealWith(k, raw) });
}

async function unwrapForMe(wrapped: string) {
  const priv = getPrivateKey();
  if (!priv) throw new Error("locked");
  const { e, c } = JSON.parse(wrapped) as { e: string; c: string };
  const eph = await crypto.subtle.importKey("spki", unb64(e) as BufferSource, ECDH, false, []);
  return openWith(await deriveFor(priv, eph, "decrypt"), c);
}

const enc = new TextEncoder();
const dec = new TextDecoder();

/** A shared copy's content: the fields the recipient sees, plus the keys of files in it. */
export type ShareSnapshot = Record<string, unknown> & { fileKeys?: Record<string, string> };

/** For a new share: the encrypted copy, its key wrapped for the recipient, and that key encrypted for me. */
export async function newShareEnvelope(recipientPublicKey: string, snapshot: ShareSnapshot) {
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const data = await sealWith(await importRaw(raw, ["encrypt"]), enc.encode(JSON.stringify(snapshot)));
  return { data, wrapped: await wrapFor(recipientPublicKey, raw), ownerKey: await sealStr(b64(raw)) };
}

/** Re-encrypt an existing shared copy (after the owner changed the note or tasks). `ownerKey` = the decrypted raw key. */
export async function resealShare(ownerKey: string, snapshot: ShareSnapshot) {
  return sealWith(await importRaw(unb64(ownerKey), ["encrypt"]), enc.encode(JSON.stringify(snapshot)));
}

async function openShare(s: { data: string; wrapped: string }): Promise<Record<string, unknown>> {
  await waitForContentKey(); // the private key is unlocked together with the content key
  try {
    const raw = await unwrapForMe(s.wrapped);
    const { fileKeys, ...snap } = JSON.parse(dec.decode(await openWith(await importRaw(raw, ["decrypt"]), s.data))) as ShareSnapshot;
    Object.entries(fileKeys ?? {}).forEach(([id, k]) => sharedFileKeys.set(id, k));
    return snap;
  } catch {
    return { unreadable: true };
  }
}
