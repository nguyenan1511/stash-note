// Detect links inside free text (Notion-style auto-linking).

const TLDS = "com|net|org|io|dev|app|vn|co|ai|me|xyz|cloud|so|gg|edu|gov|info|biz|tech|site|online|page|sh|to|us|uk|de|jp|sg|in|au";
const LINK_RE = new RegExp(
  String.raw`\b(?:https?:\/\/[^\s<>"'\`]+|www\.[^\s<>"'\`]+|localhost:\d{2,5}(?:\/[^\s<>"'\`]*)?|(?:[a-z0-9-]+\.)+(?:${TLDS})(?::\d{2,5})?(?:\/[^\s<>"'\`]*)?(?![a-z0-9-]))`,
  "gi",
);

export type Token = { type: "text"; value: string } | { type: "link"; value: string; href: string };

export function toHref(raw: string) {
  return /^https?:\/\//i.test(raw) ? raw : (raw.startsWith("localhost") ? "http://" : "https://") + raw;
}

/** Split text into plain and link tokens. Trailing punctuation is left as text. */
export function tokenize(text: string): Token[] {
  const out: Token[] = [];
  let last = 0;
  for (const m of text.matchAll(LINK_RE)) {
    let raw = m[0];
    const start = m.index ?? 0;
    // don't treat emails as domains
    if (start > 0 && text[start - 1] === "@") continue;
    raw = raw.replace(/[.,;:!?)\]]+$/, "");
    if (!raw) continue;
    try {
      const href = new URL(toHref(raw)).href;
      if (start > last) out.push({ type: "text", value: text.slice(last, start) });
      out.push({ type: "link", value: raw, href });
      last = start + raw.length;
    } catch {}
  }
  if (last < text.length) out.push({ type: "text", value: text.slice(last) });
  return out;
}

export const extractLinks = (text: string) => tokenize(text).filter((t): t is Extract<Token, { type: "link" }> => t.type === "link");
