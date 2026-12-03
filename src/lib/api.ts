import type { Shortcut } from "./shortcuts";
export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function api<T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(url, {
    ...rest,
    headers: json !== undefined ? { "Content-Type": "application/json", ...rest.headers } : rest.headers,
    body: json !== undefined ? JSON.stringify(json) : rest.body,
    credentials: "same-origin",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && typeof window !== "undefined" && !url.startsWith("/api/auth")) {
      window.location.href = "/login";
    }
    throw new ApiError(res.status, (data as { error?: string }).error ?? "Request failed");
  }
  return data as T;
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
