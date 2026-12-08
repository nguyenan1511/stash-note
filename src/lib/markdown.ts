import { maskLocks } from "./inline-lock";
// Minimal Discord/ClickUp-style code markup: ```lang fenced blocks``` and `inline code`.

export type Block =
  | { type: "text"; value: string; offset: number }
  | { type: "code"; lang: string; code: string; offset: number; codeOffset: number; raw: string };

export type Inline = { type: "text"; value: string; offset: number } | { type: "code"; value: string; offset: number };

const FENCE = /```([\w+#.-]*)[ \t]*\n?([\s\S]*?)```/g;

/** Split text into plain segments and closed ``` fenced blocks. Unclosed fences stay plain text. */
export function parseBlocks(text: string): Block[] {
  const out: Block[] = [];
  let last = 0;
  for (const m of text.matchAll(FENCE)) {
    const start = m.index ?? 0;
    if (start > last) out.push({ type: "text", value: text.slice(last, start), offset: last });
    const lang = m[1] ?? "";
    const code = (m[2] ?? "").replace(/\n$/, "");
    const codeOffset = start + 3 + lang.length + (m[0].slice(3 + lang.length).match(/^[ \t]*\n?/)?.[0].length ?? 0);
    out.push({ type: "code", lang, code, offset: start, codeOffset, raw: m[0] });
    last = start + m[0].length;
  }
  if (last < text.length) out.push({ type: "text", value: text.slice(last), offset: last });
  // Drop the newline right after a block so spacing matches the source.
  return out.map((b, i) => (b.type === "text" && out[i - 1]?.type === "code" && b.value.startsWith("\n") ? { ...b, value: b.value.slice(1), offset: b.offset + 1 } : b));
}

/** Split a plain segment into text and `inline code`. */
export function parseInline(text: string, base = 0): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of text.matchAll(/`([^`\n]+)`/g)) {
    const start = m.index ?? 0;
    if (start > last) out.push({ type: "text", value: text.slice(last, start), offset: base + last });
    out.push({ type: "code", value: m[1], offset: base + start + 1 });
    last = start + m[0].length;
  }
  if (last < text.length) out.push({ type: "text", value: text.slice(last), offset: base + last });
  return out;
}

/** Plain-text version for previews / search snippets. */
export const stripMarkup = (s: string) => maskLocks(s).replace(/^:::[^\n]*\n?/gm, "").replace(/```[\w+#.-]*[ \t]*\n?/g, "").replace(/`([^`\n]+)`/g, "$1");
