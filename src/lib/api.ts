import type { Shortcut } from "./shortcuts";
export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// End-to-end encryption happens here, for every request (lib/e2e.ts): private fields are encrypted before they are
// sent, and everything encrypted in a response is decrypted before it reaches the UI. Pass `raw: true` to skip
// decrypting (the "What the server sees" view).
const PLAIN_ROUTES = /^\/api\/(auth|me|vault|passkeys)(\/|$)/;

export async function api<T = unknown>(url: string, init?: RequestInit & { json?: unknown; raw?: boolean }): Promise<T> {
  const { json, raw, ...rest } = init ?? {};
  const method = (rest.method ?? "GET").toUpperCase();
  const e2e = typeof window !== "undefined" && url.startsWith("/api/") && !PLAIN_ROUTES.test(url) ? await import("./e2e") : null;
  let body: BodyInit | null | undefined = rest.body;
  let fileKey = "";
  if (json !== undefined) body = JSON.stringify(e2e ? await e2e.sealRequest(method, url, json) : json);
  else if (e2e && method === "POST" && url === "/api/files" && body instanceof FormData) {
    const sealed = await e2e.sealUpload(body);
    body = sealed.form;
    fileKey = sealed.rawKey;
  }
  const res = await fetch(url, {
    ...rest,
    headers: json !== undefined ? { "Content-Type": "application/json", ...rest.headers } : rest.headers,
    body,
    credentials: "same-origin",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined" && !url.startsWith("/api/auth")) {
      window.location.href = "/login";
    }
    throw new ApiError(res.status, (data as { error?: string }).error ?? "Request failed");
  }
  if (!e2e) return data as T;
  if (fileKey && typeof (data as { id?: unknown }).id === "string") e2e.rememberFileKey((data as { id: string }).id, fileKey);
  if (method !== "GET") void import("./share-sync").then((s) => s.afterWrite(method, url, data)).catch(() => {});
  if (raw) return data as T;
  const out = await e2e.openDeep(data);
  return (url === "/api/commands" && Array.isArray(out) ? e2e.byName(out) : out) as T;
}

export const fetcher = <T,>(url: string) => api<T>(url);

export type Project = {
  id: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: { items: number; vaultItems: number };
};

export type Item = {
  id: string;
  projectId: string;
  type: "link" | "text" | "image" | "code";
  section: string;
  label: string;
  content: string;
  pinned: boolean;
  position: number;
  createdAt: string;
  updatedAt: string;
  _count?: { shares: number };
};

/** A note someone else shared with me (read-only). */
export type SharedNote = {
  id: string;
  type: Item["type"];
  label: string;
  section: string;
  updatedAt: string;
  sharedAt: string;
  owner: string;
  project: { name: string; icon: string };
  preview?: string;
  fileId?: string | null;
  content?: string;
};

export type Me = {
  id: string;
  username: string;
  email: string | null;
  kdfSalt: string;
  kdfIterations: number;
  encVaultKey: string;
  /** wrapped content key; null for accounts made before end-to-end encryption until their next sign-in */
  encContentKey: string | null;
  /** ECDH key pair for shares: the public half in the clear, the private half wrapped with masterKey */
  publicKey: string | null;
  encPrivateKey: string | null;
  shortcuts: Shortcut[];
};

export type VaultRecord = { id: string; data: string; projectId: string | null; updatedAt: string };
/**
 * Vault entry (always encrypted client-side). Two kinds:
 *  - "login": an account — username + password (+ optional website)
 *  - "note":  a secure note — any secret text kept in `notes` (PINs, recovery codes, API keys…)
 * Entries saved before `kind` existed are logins.
 */
export type SecretKind = "login" | "note";
export type Secret = { kind?: SecretKind; title: string; username: string; password: string; url: string; notes: string };
export const secretKind = (s: Pick<Secret, "kind">): SecretKind => s.kind ?? "login";
export type VaultEntry = Secret & { id: string; projectId: string | null; updatedAt: string };
