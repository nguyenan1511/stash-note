// Colour blocks: a note section wrapped in
//
//   ::: yellow text-red
//   …any text, links, `code`, ```fences``` …
//   :::
//
// The first word is the background (or "plain" for none), "text-<color>" sets the text colour.
// Stored as plain text, so it syncs, searches and shares like everything else.

export const BLOCK_COLORS = ["gray", "brown", "orange", "yellow", "green", "blue", "purple", "pink", "red"] as const;
export type BlockColor = (typeof BLOCK_COLORS)[number];

/** Notion-like palette: soft backgrounds, readable text colours — separate values for light and dark mode. */
export const PALETTE: Record<BlockColor, { bg: [string, string]; text: [string, string]; name: string }> = {
  gray: { name: "Gray", bg: ["#f1f1ef", "#2f2f2f"], text: ["#787774", "#a3a3a3"] },
  brown: { name: "Brown", bg: ["#f4eeee", "#3b2c25"], text: ["#9f6b53", "#ba856f"] },
  orange: { name: "Orange", bg: ["#fbecdd", "#45301f"], text: ["#d9730d", "#de8a4f"] },
  yellow: { name: "Yellow", bg: ["#fbf3db", "#423620"], text: ["#b8841f", "#d4a54e"] },
  green: { name: "Green", bg: ["#edf3ec", "#1f3328"], text: ["#448361", "#5bb381"] },
  blue: { name: "Blue", bg: ["#e7f3f8", "#162f3f"], text: ["#337ea9", "#4ea7dc"] },
  purple: { name: "Purple", bg: ["#f6f3f9", "#322640"], text: ["#9065b0", "#a97ddb"] },
  pink: { name: "Pink", bg: ["#faf1f5", "#3e2432"], text: ["#c14c8a", "#dc6aa5"] },
  red: { name: "Red", bg: ["#fdebec", "#442624"], text: ["#d44c47", "#ef6b67"] },
};

/** Order used when blocks are created automatically. */
export const AUTO_ORDER: BlockColor[] = ["yellow", "blue", "green", "purple", "pink", "orange", "red", "gray", "brown"];

export type BlockStyle = { bg: BlockColor | null; text: BlockColor | null };

const isColor = (s: string): s is BlockColor => (BLOCK_COLORS as readonly string[]).includes(s);

export function parseHeader(rest: string): BlockStyle {
  let bg: BlockColor | null = null;
  let text: BlockColor | null = null;
  let explicitPlain = false;
  for (const t of rest.trim().toLowerCase().split(/\s+/).filter(Boolean)) {
    if (t === "plain" || t === "none") explicitPlain = true;
    else if (t.startsWith("text-") && isColor(t.slice(5))) text = t.slice(5) as BlockColor;
    else if (isColor(t)) bg = t;
  }
  if (!bg && !text && !explicitPlain) bg = "gray";
  return { bg, text };
}

export const headerFor = (s: BlockStyle) => `::: ${s.bg ?? "plain"}${s.text ? ` text-${s.text}` : ""}`;

/** Opening line `::: …` (with at least one word), body, closing line `:::` — all at line starts. */
export const COLOR_BLOCK = /^:::[^\S\n]*(\S[^\n]*)\n([\s\S]*?)^:::[^\S\n]*(?:\n|$)/gm;

/** Plain text without block markers (previews, search snippets). */
export const stripBlockMarkers = (s: string) => s.replace(/^:::[^\n]*\n?/gm, "");
