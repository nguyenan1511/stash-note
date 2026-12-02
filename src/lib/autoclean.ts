// Auto clean: split one messy note into tidy, single-purpose notes by content type.
//
//   Links            every URL / domain line (keeps its label)
//   Servers & hosts  IP addresses, host lists
//   Code             ``` blocks and command / code lines
//   Keys             client ids/secrets, tokens, API keys, long opaque strings  → vault (encrypted secure note)
//   Accounts         email/password and user/pass pairs                          → vault (one account each)
//   Notes            everything else
//
// Pure and deterministic: the UI shows a preview before anything is created.

import { parseBulk } from "./parse";
import { parseCredential } from "./credentials";
import { detectCodeParagraph } from "./shiki";

export type GroupId = "links" | "servers" | "code" | "keys" | "accounts" | "notes";
export type CleanAccount = { title: string; username: string; password: string; url: string };
export type CleanGroup = {
  id: GroupId;
  name: string;
  /** where it goes: a plain note, an encrypted vault secure note, or vault accounts */
  dest: "note" | "vault-note" | "vault-accounts";
  lines: string[];
  accounts: CleanAccount[];
  count: number;
};

const URL_RE = /(https?:\/\/[^\s)]+|www\.[^\s)]+|localhost:\d{2,5}\S*)/i;
const BARE_HOST = /^(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:\/\S*)?$/i;
const IP_RE = /\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/;
const KEY_LABEL = /(secret|token|api[\s_-]?key|private[\s_-]?key|client[\s_-]?id|app[\s_-]?id|key[\s_-]?id|access[\s_-]?key|\bkey\b|passphrase|password|passwd|\bpwd\b|credential)/i;
const KEY_SECTION = /(key|secret|token|credential|\bsso\b|oauth|auth)/i;
const USER_LABEL = /^(user(name)?|email|e-mail|login|account|tài khoản|tk)$/i;
const PASS_LABEL = /^(pass(word)?|pwd|mật khẩu|mk)$/i;
const looksLikeToken = (v: string) => !/\s/.test(v) && v.length >= 24 && /^[A-Za-z0-9+/=_\-.]+$/.test(v) && /\d/.test(v) && /[A-Za-z]/.test(v) && !URL_RE.test(v);

const clean = (s: string) => s.replace(/\*\*|__/g, "").trim();
const FENCE = /```[\w+#.-]*[^\S\n]*\n[\s\S]*?```/g;

type Row = { label: string; content: string; section: string; secret: boolean };

/** "SSO KEY:", "PAMS", "Flow Figma:" — a short line with no value. */
const isHeading = (l: string) => l.length <= 40 && !URL_RE.test(l) && !BARE_HOST.test(l) && (/^[^:]+:$/.test(l) || /^[A-Z0-9][A-Z0-9 _&\-/]{1,40}$/.test(l));

export function autoClean(content: string, sourceTitle = ""): CleanGroup[] {
  const buckets: Record<GroupId, { lines: string[]; sections: string[]; accounts: CleanAccount[] }> = {
    links: { lines: [], sections: [], accounts: [] },
    servers: { lines: [], sections: [], accounts: [] },
    code: { lines: [], sections: [], accounts: [] },
    keys: { lines: [], sections: [], accounts: [] },
    accounts: { lines: [], sections: [], accounts: [] },
    notes: { lines: [], sections: [], accounts: [] },
  };
  // Add a line, inserting the section heading the first time a section appears in that bucket.
  const put = (id: GroupId, line: string, section: string) => {
    const b = buckets[id];
    if (section && !b.sections.includes(section)) {
      b.sections.push(section);
      if (b.lines.length) b.lines.push("");
      b.lines.push(`${section}:`);
    }
    b.lines.push(line);
  };

  // colour-block markers (::: yellow … :::) are layout only
  content = content.replace(/^:::[^\n]*\n?/gm, "");

  // 1) fenced code blocks go to Code as-is
  const fences = content.match(FENCE) ?? [];
  for (const f of fences) {
    if (buckets.code.lines.length) buckets.code.lines.push("");
    buckets.code.lines.push(f.trim());
  }
  const rest = content.replace(FENCE, "\n");

  // 2) auto-detected code paragraphs (JSON, commands, SQL…) go to Code too
  const paras = rest.split(/\n\s*\n/);
  const textParas: string[] = [];
  for (const p of paras) {
    const lang = detectCodeParagraph(p);
    if (lang && !parseCredential(p, true)) {
      if (buckets.code.lines.length) buckets.code.lines.push("");
      buckets.code.lines.push("```" + (lang === "shellscript" ? "bash" : lang) + "\n" + p.trim() + "\n```");
    } else textParas.push(p);
  }

  // 3) the remaining text, paragraph by paragraph. A heading ("SSO KEY:", "PAMS") only applies to the paragraph
  //    right after it — it ends at the next blank line, so it never leaks into unrelated lines further down.
  const rows: Row[] = [];
  let pending = "";
  for (const para of textParas.join("\n\n").split(/\n\s*\n/)) {
    const lines = para.split("\n").map(clean).filter(Boolean);
    if (!lines.length) continue;
    if (lines.length === 1 && isHeading(lines[0])) {
      pending = lines[0].replace(/:$/, "").trim();
      continue;
    }
    for (const r of parseBulk(lines.join("\n"))) {
      rows.push({ label: clean(r.label), content: clean(r.content), section: clean(r.section).replace(/:$/, "") || pending, secret: r.secret });
    }
    pending = "";
  }

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const line = r.label ? `${r.label}: ${r.content}` : r.content;

    // user + password on consecutive labelled lines → one account
    const next = rows[i + 1];
    if (USER_LABEL.test(r.label) && next && PASS_LABEL.test(next.label)) {
      buckets.accounts.accounts.push({ title: r.section || (sourceTitle ? `${sourceTitle} account` : r.content), username: r.content, password: next.content, url: "" });
      i++;
      continue;
    }
    // "email/password" style anywhere on the line
    const cred = parseCredential(r.content, true) ?? (r.label ? parseCredential(line, true) : null);
    if (cred) {
      buckets.accounts.accounts.push({ title: r.label || r.section || sourceTitle || cred.username, username: cred.username, password: cred.password, url: cred.url ?? "" });
      continue;
    }
    // keys: secret labels, key-ish sections, long tokens
    if (r.secret || KEY_LABEL.test(r.label) || looksLikeToken(r.content) || (KEY_SECTION.test(r.section) && !URL_RE.test(r.content))) {
      put("keys", line, r.section);
      continue;
    }
    // servers: IP addresses
    if (IP_RE.test(r.content)) {
      put("servers", line, r.section);
      continue;
    }
    // links: any URL, or a bare domain
    if (URL_RE.test(r.content) || BARE_HOST.test(r.content)) {
      put("links", line, r.section);
      continue;
    }
    // single command lines
    if (detectCodeParagraph(r.content)) {
      put("code", line, r.section);
      continue;
    }
    put("notes", line, r.section);
  }

  const suffix = sourceTitle ? ` · ${sourceTitle}` : "";
  const meta: Record<GroupId, { name: string; dest: CleanGroup["dest"] }> = {
    links: { name: "Links", dest: "note" },
    servers: { name: "Servers & hosts", dest: "note" },
    code: { name: "Code", dest: "note" },
    keys: { name: "Keys", dest: "vault-note" },
    accounts: { name: "Accounts", dest: "vault-accounts" },
    notes: { name: "Notes", dest: "note" },
  };
  return (Object.keys(meta) as GroupId[])
    .map((id) => {
      const b = buckets[id];
      const count = id === "accounts" ? b.accounts.length : b.lines.filter((l) => l && !/^[^:]+:$/.test(l)).length;
      return { id, name: meta[id].name + suffix, dest: meta[id].dest, lines: b.lines, accounts: b.accounts, count };
    })
    .filter((g) => g.count > 0);
}
