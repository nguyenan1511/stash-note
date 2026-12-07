// Smart parsing for quick-add & bulk import. Turns "GIT ENV: https://..." into { label, content, type }.

export type Parsed = { type: "link" | "text" | "code"; label: string; content: string; secret: boolean };

const URL_RE = /^(https?:\/\/|www\.)\S+$/i;
const DOMAIN_RE = /^(?:[a-z0-9-]+\.)+[a-z]{2,}(?::\d+)?(?:\/\S*)?$/i;
const SECRET_RE = /(secret|password|passwd|pass\b|pwd|token|api[\s_-]?key|private[\s_-]?key|credential)/i;

export const isUrlLike = (s: string) => URL_RE.test(s) || DOMAIN_RE.test(s);

export function toHref(s: string) {
  const v = s.trim();
  if (/^https?:\/\//i.test(v)) return v;
  return "https://" + v;
}

export function safeHref(s: string): string | null {
  try {
    const u = new URL(toHref(s));
    return u.protocol === "http:" || u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}

export function splitLabel(raw: string): { label: string; value: string } {
  const text = raw.trim();
  const m = text.match(/^([^:\n]{1,40}):[ \t]*([\s\S]*)$/);
  if (!m) return { label: "", value: text };
  const [, label, value] = m;
  // Don't split "https://..." or "localhost:3000" style values.
  if (/^(https?|ftp|ssh)$/i.test(label.trim()) || value.startsWith("//") || /^\d+(\/|$)/.test(value)) return { label: "", value: text };
  return { label: label.trim(), value: value.trim() };
}

export function parseEntry(raw: string): Parsed {
  const { label, value } = splitLabel(raw);
  const single = !value.includes("\n");
  let type: Parsed["type"] = "text";
  if (single && isUrlLike(value)) type = "link";
  else if (/^```/.test(value) || /[{};]\s*$/m.test(value) && value.includes("\n")) type = "code";
  const content = type === "code" ? value.replace(/^```\w*\n?|```$/g, "").trim() : value;
  return { type, label, content, secret: SECRET_RE.test(label) };
}

/**
 * Bulk import a Notion-style dump. Lines like "LUMEN CRM" or "DOCS:" (no value) become section headers.
 * "Label:" followed by a value on the next line is joined.
 */
export function parseBulk(text: string) {
  const lines = text.split(/\r?\n/).map((l) => l.trim());
  const out: (Parsed & { section: string })[] = [];
  let section = "";
  let pendingLabel = "";
  for (const line of lines) {
    if (!line) continue;
    const isHeading = /^[A-Z0-9][A-Z0-9 _&\-/]{1,40}:?$/.test(line) && !isUrlLike(line);
    const labelOnly = /^[^:]{1,40}:$/.test(line) && !isUrlLike(line);
    if (isHeading && !pendingLabel) {
      section = line.replace(/:$/, "");
      continue;
    }
    if (labelOnly) {
      pendingLabel = line.slice(0, -1).trim();
      continue;
    }
    const p = parseEntry(pendingLabel ? `${pendingLabel}: ${line}` : line);
    out.push({ ...p, section });
    pendingLabel = "";
  }
  return out;
}

