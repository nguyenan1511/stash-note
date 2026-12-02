// Quick save: one line (or a few) → an account or a secure note, ready to encrypt and store.
//
//   huynh@gmail.com/Pass@123          → account "Gmail"
//   Jira admin/hunter2                 → account "Jira"
//   Office Wi-Fi: abc12345             → secure note "Office Wi-Fi"
//   anything else (multi-line ok)      → secure note, first line as title

import { parseCredential } from "./credentials";
import type { SecretKind } from "./api";

export type QuickAccount = { kind: "login"; title: string; username: string; password: string; url: string };
export type QuickNote = { kind: "note"; title: string; notes: string };
export type Quick = QuickAccount | QuickNote;

const EMAIL_IN = /[^\s/|:,;]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** "github.com" → "GitHub"-ish name: first label of the host, capitalised. */
function nameFromHost(host: string) {
  const h = host.replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/:?#]/)[0];
  const parts = h.split(".");
  const core = parts.length > 2 && parts.at(-2)!.length <= 3 ? parts.at(-3)! : parts.at(-2) ?? parts[0];
  return cap(core || h);
}

function accountTitle(username: string, url?: string) {
  if (url) return nameFromHost(url);
  const at = username.indexOf("@");
  return at > 0 ? nameFromHost(username.slice(at + 1)) : username;
}

/** Plain "user/pass" style without an email is only an account when it really looks like one. */
function looseAccount(t: string) {
  if (t.includes("\n") || !/[/|\t]/.test(t)) return null;
  const c = parseCredential(t);
  if (!c || !/^[\w.+-]{2,}$/.test(c.username) || /\s/.test(c.password)) return null;
  return c;
}

export function parseQuick(input: string, force?: SecretKind): Quick | null {
  const text = input.trim();
  if (!text) return null;

  if (force !== "note") {
    // 1) the whole thing is a credential (email/pass, labelled, two lines, leading website…)
    let c = parseCredential(text, true) ?? looseAccount(text);
    let title = "";
    // 2) "Some name  user@mail.com/pass" or "Jira admin/hunter2": leading words become the name
    if (!c && !text.includes("\n")) {
      const em = text.match(EMAIL_IN);
      const head = em ? text.slice(0, em.index).trim() : "";
      if (em && head) {
        c = parseCredential(text.slice(em.index), true);
        title = head.replace(/[\s:–—-]+$/, "");
      } else if (!em) {
        const m = text.match(/^(.+?)\s+(\S+[/|]\S+)$/);
        if (m) {
          c = looseAccount(m[2]);
          title = m[1].replace(/[\s:–—-]+$/, "");
        }
      }
    }
    if (c) return { kind: "login", title: title || accountTitle(c.username, c.url), username: c.username, password: c.password, url: c.url ?? "" };
    if (force === "login") return null;
  }

  // Secure note
  const lines = text.split(/\r?\n/);
  if (lines.length > 1) return { kind: "note", title: lines[0].trim().slice(0, 60), notes: lines.slice(1).join("\n").trim() || lines[0].trim() };
  const labelled = text.match(/^([^:\n]{1,40}?)\s*[:=]\s*(\S[\s\S]*)$/);
  if (labelled && !/^https?$/i.test(labelled[1])) return { kind: "note", title: labelled[1].trim(), notes: labelled[2].trim() };
  const words = text.split(/\s+/);
  return { kind: "note", title: words.length > 5 ? words.slice(0, 5).join(" ") + "…" : words.length > 1 ? text : "Secure note", notes: text };
}
