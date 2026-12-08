"use client";

import { createContext, forwardRef, useCallback, useContext, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { Check, ChevronDown, Code2, Copy, ExternalLink, Eye, EyeOff, Lock, LockOpen, MoreHorizontal, Palette, Search, Trash2 } from "lucide-react";
import { useCopy, useToast } from "../ui/toast";
import { LOCK_LABEL, hasLock, lockSpans, type LockSpan } from "@/lib/inline-lock";
import { Favicon, hostOf, useLinkMeta } from "../link-meta";
import { tokenize } from "@/lib/links";
import {
  CODE_THEMES, LANG_MENU, detectCodeParagraph, langDisplay, setCodeTheme, useCodeTheme, useThemeInfo, useTokens, type CodeTheme, type Lang, type ThemeInfo, type Token,
} from "@/lib/shiki";
import { AUTO_ORDER, BLOCK_COLORS, COLOR_BLOCK, PALETTE, headerFor, parseHeader, type BlockStyle } from "@/lib/blocks";
import { useAppDark } from "@/lib/shiki";

/**
 * Live editor: a transparent <textarea> over a character-for-character "backdrop" that renders the same text
 * with styling — links, `inline code`, ```fenced``` code cards and auto-detected code paragraphs, all syntax
 * highlighted with Shiki (VS Code grammars + themes). You always edit directly; the stored text is exactly what
 * you typed.
 *
 * Alignment rules: both layers share font, size, line-height and wrapping; the backdrop only changes colours,
 * backgrounds, underlines, shadows and font style. JetBrains Mono keeps the same advance width for regular, bold
 * and italic, so VS Code-style bold/italic tokens are safe.
 */

const TYPO = "whitespace-pre-wrap break-words font-mono text-[14px] leading-[1.75] tracking-normal [font-variant-ligatures:none] [tab-size:2]";

const FENCE = /```([\w+#.-]*)[^\S\n]*\n([\s\S]*?)```[^\S\n]*(\n|$)/g;

type Fence = { kind: "fence"; open: string; body: string; close: string; lang: string; key: number; start: number; end: number };
type Auto = { kind: "auto"; code: string; trailing: string; lang: Lang; key: number; start: number; end: number };
type Text = { kind: "text"; text: string; start: number };
type Code = Fence | Auto;
/** Colour block: `::: yellow text-red` … `:::`, holding its own text / code pieces. */
type Color = { kind: "color"; open: string; close: string; inner: (Text | Code)[]; style: BlockStyle; key: number; start: number; end: number };
type Piece = Text | Code | Color;

/** Top level: colour blocks first, then fences / auto code / text inside and between them. */
function split(value: string): Piece[] {
  const counter = { n: 0 };
  const out: Piece[] = [];
  let last = 0;
  for (const m of value.matchAll(COLOR_BLOCK)) {
    const start = m.index ?? 0;
    if (start > last) out.push(...splitCode(value.slice(last, start), last, counter));
    const openLen = m[0].indexOf("\n") + 1;
    const closeIdx = m[0].lastIndexOf(":::");
    const close = m[0].slice(closeIdx);
    const end = start + m[0].length;
    out.push({
      kind: "color",
      open: m[0].slice(0, openLen),
      close,
      inner: splitCode(m[0].slice(openLen, closeIdx), start + openLen, counter),
      style: parseHeader(m[1] ?? ""),
      key: counter.n++,
      start,
      end,
    });
    last = end;
  }
  if (last < value.length) out.push(...splitCode(value.slice(last), last, counter));
  return out;
}

/** Code-bearing pieces anywhere (top level or inside colour blocks). */
const codePieces = (pieces: Piece[]): Code[] => pieces.flatMap((p) => (p.kind === "color" ? p.inner.filter((x): x is Code => x.kind !== "text") : p.kind === "text" ? [] : [p]));

/** Split into text, fenced blocks (at line starts) and auto-detected code paragraphs. Offsets are absolute. */
function splitCode(value: string, offset: number, counter: { n: number }): (Text | Code)[] {
  const out: (Text | Code)[] = [];
  const pushText = (text: string, base: number) => {
    // Paragraphs = runs of non-blank lines (linear scan). A code-looking paragraph becomes an "auto" block.
    const paras: { start: number; text: string }[] = [];
    let i = 0;
    while (i < text.length) {
      const nl = text.indexOf("\n", i);
      const end = nl === -1 ? text.length : nl;
      if (text.slice(i, end).trim()) {
        let pEnd = end;
        let j = nl === -1 ? text.length : nl + 1;
        while (j < text.length) {
          const nl2 = text.indexOf("\n", j);
          const e2 = nl2 === -1 ? text.length : nl2;
          if (!text.slice(j, e2).trim()) break;
          pEnd = e2;
          j = nl2 === -1 ? text.length : nl2 + 1;
        }
        paras.push({ start: i, text: text.slice(i, pEnd) });
        i = pEnd + 1;
      } else i = end + 1;
    }
    let cursor = 0;
    for (const { start: pStart, text: para } of paras) {
      const lang = hasLock(para) ? null : detectCodeParagraph(para);
      if (!lang) continue;
      const trailing = text[pStart + para.length] === "\n" ? "\n" : "";
      if (pStart > cursor) out.push({ kind: "text", text: text.slice(cursor, pStart), start: base + cursor });
      out.push({ kind: "auto", code: para, trailing, lang, key: counter.n++, start: base + pStart, end: base + pStart + para.length + trailing.length });
      cursor = pStart + para.length + trailing.length;
    }
    if (cursor < text.length) out.push({ kind: "text", text: text.slice(cursor), start: base + cursor });
  };

  let last = 0;
  for (const m of value.matchAll(FENCE)) {
    const start = m.index ?? 0;
    if (start > 0 && value[start - 1] !== "\n") continue;
    if (start > last) pushText(value.slice(last, start), offset + last);
    const openLen = m[0].indexOf("\n") + 1;
    const closeIdx = m[0].lastIndexOf("```");
    out.push({ kind: "fence", open: m[0].slice(0, openLen), body: m[0].slice(openLen, closeIdx), close: m[0].slice(closeIdx), lang: m[1] ?? "", key: counter.n++, start: offset + start, end: offset + start + m[0].length });
    last = start + m[0].length;
  }
  if (last < value.length) pushText(value.slice(last), offset + last);
  return out;
}

/**
 * Long links alone on their line: can the icon sit inside the text (the line pushed 2 characters right) without the
 * line wrapping into a different number of rows than in the textarea? Measured in a hidden copy with the same font
 * and width. Tried in order, first match wins: as is; giving the 2 characters back after the link's end; tightening
 * the letter spacing by 2–4 characters in total (a few % per character on a line long enough to wrap); breaking the
 * link at any character, possibly slightly tightened. Only this drawing changes — the caret's line is always exact.
 * Absent: nothing keeps the row count, so the icon stays in the margin.
 */
type Fit = { margin?: boolean; tight?: number; anywhere?: boolean };
const FITS: Fit[] = [{}, { margin: true }, { tight: 2 }, { tight: 3 }, { tight: 4 }, { anywhere: true }, { anywhere: true, tight: 1 }, { anywhere: true, tight: 2 }];
const FIT_STYLE = (fit: Fit, len: number): React.CSSProperties => ({
  ...(fit.margin && { marginRight: "-2ch" }),
  ...(fit.tight && { letterSpacing: `calc(-${fit.tight}ch / ${len})` }),
  ...(fit.anywhere && { wordBreak: "break-all" as const }),
});
const cssOf = (st: React.CSSProperties) =>
  [st.marginRight && `margin-right:${st.marginRight}`, st.letterSpacing && `letter-spacing:${st.letterSpacing}`, st.wordBreak && `word-break:${st.wordBreak}`].filter(Boolean).join(";");

function linkFits(value: string, cols: number, back: HTMLElement): Map<number, Fit> {
  const out = new Map<number, Fit>();
  const lines: { at: number; text: string }[] = [];
  let at = 0;
  for (const line of value.split("\n")) {
    const first = line.length + 2 >= cols ? tokenize(line)[0] : undefined;
    if (first?.type === "link" && /^\s*$/.test(line.slice(first.value.length))) lines.push({ at, text: line });
    at += line.length + 1;
  }
  if (!lines.length) return out;
  const probe = document.createElement("div");
  probe.className = TYPO;
  probe.setAttribute("aria-hidden", "true");
  Object.assign(probe.style, { position: "absolute", visibility: "hidden", left: "0", top: "0", width: `${back.clientWidth}px` });
  back.appendChild(probe);
  const icon = '<span style="display:inline-block;width:2ch;height:1em"></span>';
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  for (const l of lines) {
    probe.textContent = l.text;
    const plain = probe.offsetHeight;
    const link = tokenize(l.text)[0];
    for (const fit of FITS) {
      probe.innerHTML = `${icon}<span style="${cssOf(FIT_STYLE(fit, link.value.length))}">${esc(l.text)}</span>`;
      // same number of rows, and the link still starts on the icon's row (not pushed below, leaving the icon alone)
      const [ic, tx] = probe.children;
      const sameRow = Math.abs(ic.getBoundingClientRect().bottom - (tx.getClientRects()[0]?.bottom ?? Infinity)) < 8;
      if (probe.offsetHeight === plain && sameRow) {
        out.set(l.at, fit);
        break;
      }
    }
  }
  probe.remove();
  return out;
}

const sameMap = (a: Map<number, Fit>, b: Map<number, Fit>) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);

/**
 * What the backdrop needs to place link icons inside the text: how many characters fit on a line, and which line
 * holds the caret (that line is drawn exactly like the textarea, so the caret sits where you see it).
 */
const LineCtx = createContext<{ cols: number; caretLine: number | null; wrapped: Map<number, Fit> }>({ cols: 0, caretLine: null, wrapped: new Map() });

/**
 * Where a link's favicon can go without moving any character (the backdrop must stay aligned with the textarea):
 * in the left gutter when the link starts its line, over a "- " / "* " bullet in front of it (the bullet is hidden),
 * or over two or more spaces before it. Anywhere else there's no free room, so no icon.
 */
function iconSpot(before: string): "gutter" | "bullet" | "space" | null {
  const line = before.slice(before.lastIndexOf("\n") + 1);
  if (line === "") return "gutter";
  if (/^\s*[-*•]\s$/.test(line)) return "bullet";
  if (/\s{2,}$/.test(line)) return "space";
  return null;
}

// pinned to the link's first line (a wrapped link's box spans several lines, so 50% would land between them)
function LinkIcon({ href, spot }: { href: string; spot: "gutter" | "bullet" | "space" }) {
  return (
    <span aria-hidden className={clsx("absolute top-[0.66em] flex -translate-y-1/2", spot === "gutter" ? "right-[calc(100%+4px)]" : "right-[calc(100%+3px)]")}>
      <Favicon url={href} size={13} />
    </span>
  );
}

function InlineLayer({ text, base }: { text: string; base: number }) {
  const { cols, caretLine, wrapped } = useContext(LineCtx);
  const parts = text.split(/(`[^`\n]+`|\[\[lock:[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+\]\])/g);
  let seen = "";
  // the bullet "- " right before a link that shows its icon there: hidden (same width, just transparent)
  const hideBullet = (value: string, next?: { type: string }) => {
    if (next?.type !== "link") return null;
    const m = /(^|\n)(\s*)([-*•])(\s)$/.exec(value);
    if (!m) return null;
    const cut = value.length - 2;
    return (
      <>
        {value.slice(0, cut)}
        <span className="text-transparent">{value.slice(cut)}</span>
      </>
    );
  };
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith("[[lock:") && p.endsWith("]]")) {
          const at = base + seen.length;
          seen += p;
          // Same characters as the textarea (transparent), drawn as a chip; the label sits over its first characters.
          return (
            <span
              key={i}
              data-lock={at}
              className="rounded-[6px] text-transparent shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--accent)_28%,transparent)] [-webkit-box-decoration-break:clone] [box-decoration-break:clone]"
              style={{
                backgroundColor: "color-mix(in srgb, var(--accent) 7%, transparent)",
                backgroundImage: "repeating-linear-gradient(135deg, transparent 0 5px, color-mix(in srgb, var(--accent) 11%, transparent) 5px 6.5px)",
              }}
            >
              <span className="relative">
                {p.slice(0, LOCK_LABEL)}
                <span className="absolute inset-y-[2px] left-[2px] flex items-center gap-[5px] whitespace-nowrap rounded-[4px] bg-accent pl-[6px] pr-[7px] font-sans text-[11.5px] font-semibold tracking-[0.01em] text-on-accent">
                  <Lock size={10.5} strokeWidth={2.75} /> Locked
                </span>
              </span>
              {p.slice(LOCK_LABEL)}
            </span>
          );
        }
        if (/^`[^`\n]+`$/.test(p)) {
          seen += p;
          return (
            <span key={i} className="rounded-[4px] bg-[#e06c75]/10 shadow-[0_0_0_2px_rgba(224,108,117,0.10)] dark:bg-[#e06c75]/15">
              <span className="text-[#e06c75]/45">`</span>
              <span className="text-[#c2414b] dark:text-[#ef8a92]">{p.slice(1, -1)}</span>
              <span className="text-[#e06c75]/45">`</span>
            </span>
          );
        }
        const toks = tokenize(p);
        return toks.map((t, j) => {
          const before = seen;
          seen += t.value;
          if (t.type !== "link") {
            const isBullet = /^\s*[-*•]\s$/.test((before + t.value).slice((before + t.value).lastIndexOf("\n") + 1));
            return <span key={`${i}-${j}`}>{isBullet ? hideBullet(t.value, toks[j + 1]) ?? t.value : t.value}</span>;
          }
          let spot = iconSpot(before);
          const at = before.length;
          // A link that starts its line gets its icon inside the text column, pushing the line 2 characters right,
          // while the caret is elsewhere (the caret's line is drawn exactly like the textarea, with no icon). The
          // number of rows must not change, or every line below would drift from the textarea:
          //  - a line that still fits on one row is always safe;
          //  - a long link alone on its line is measured (linkFits): it moves in only if it still wraps into the
          //    same number of rows, sometimes by giving the 2 characters back at its end. Otherwise: margin.
          let inline = false;
          let fitStyle: React.CSSProperties | undefined;
          if (spot === "gutter") {
            const nl = text.indexOf("\n", at);
            const end = nl < 0 ? text.length : nl;
            const len = end - at;
            const fit = wrapped.get(base + at);
            if (caretLine === base + at) spot = null;
            else if (cols > 0 && len + 2 < cols) inline = true;
            else if (fit !== undefined) {
              inline = true;
              fitStyle = FIT_STYLE(fit, t.value.length);
            }
          }
          return (
            <span key={`${i}-${j}`}>
              {inline && (
                // icon positioned absolutely so neither an image nor a letter tile sets the line's baseline
                <span aria-hidden className="relative inline-block h-[1em] w-[2ch] align-[-0.12em]">
                  <span className="absolute left-0 top-1/2 flex -translate-y-1/2">
                    <Favicon url={t.href} size={13} />
                  </span>
                </span>
              )}
              <span
                data-href={t.href}
                className={clsx("text-[#2563eb] underline decoration-[#2563eb]/40 underline-offset-[3px] dark:text-[#60a5fa] dark:decoration-[#60a5fa]/40", spot && !inline && "relative")}
                style={fitStyle}
              >
                {spot && !inline && <LinkIcon href={t.href} spot={spot} />}
                {t.value}
              </span>
            </span>
          );
        });
      })}
    </>
  );
}

/** Highlighted code text. Characters are rendered verbatim — only colour / weight / slant change. */
function CodeText({ code, lang, fg }: { code: string; lang: string; fg: string }) {
  const lines = useTokens(code, lang);
  if (!lines) return <span style={{ color: fg }}>{code}</span>;
  return (
    <>
      {lines.map((line: Token[], i) => (
        <span key={i}>
          {line.map((t, j) => (
            <span
              key={j}
              style={{
                color: t.color,
                fontStyle: t.italic ? "italic" : undefined,
                fontWeight: t.bold ? 700 : undefined,
                textDecoration: t.underline ? "underline" : undefined,
              }}
            >
              {t.content}
            </span>
          ))}
          {i < lines.length - 1 ? "\n" : ""}
        </span>
      ))}
    </>
  );
}

const ring = (t: ThemeInfo) => (t.dark ? "rgba(255,255,255,0.04)" : "rgba(55,53,47,0.06)");

/**
 * Notion-style code card: flat background, generous padding, no header. The ```lang and closing ``` lines act as
 * the top/bottom padding; their raw text only appears while the caret sits on one of those lines.
 * The card extends 16px past the text column on both sides, so code stays aligned with the textarea.
 */
function FenceLayer({ p, showRaw, theme }: { p: Fence; showRaw: boolean; theme: ThemeInfo }) {
  const trailing = p.body.endsWith("\n") ? "\n" : "";
  const code = trailing ? p.body.slice(0, -1) : p.body;
  const raw = showRaw ? `color-mix(in srgb, ${theme.fg} 45%, transparent)` : "transparent";
  return (
    <span data-cb={p.key} className="relative isolate -mx-4 block px-4">
      <span aria-hidden className="absolute inset-x-0 bottom-[3px] top-[3px] -z-10 rounded-[10px]" style={{ background: theme.bg, boxShadow: `inset 0 0 0 1px ${ring(theme)}` }} />
      <span style={{ color: raw }}>{p.open}</span>
      <CodeText code={code} lang={p.lang} fg={theme.fg} />
      {trailing}
      <span style={{ color: raw }}>{p.close}</span>
    </span>
  );
}

/** Auto-detected code paragraph (no fences): same card, hugging the text. */
function AutoLayer({ p, theme }: { p: Auto; theme: ThemeInfo }) {
  return (
    <span data-cb={p.key} className="relative isolate -mx-4 block px-4">
      <span aria-hidden className="absolute inset-x-0 -bottom-[5px] -top-[5px] -z-10 rounded-[10px]" style={{ background: theme.bg, boxShadow: `inset 0 0 0 1px ${ring(theme)}` }} />
      <CodeText code={p.code} lang={p.lang} fg={theme.fg} />
      {p.trailing}
    </span>
  );
}

/**
 * Colour block: soft background card (or none) + text colour. Like fenced code, the `::: …` and closing `:::`
 * lines act as top/bottom padding and only show their raw text while the caret is on one of them.
 */
function ColorLayer({ p, dark, rawFence, theme }: { p: Color; dark: boolean; rawFence: number | null; theme: ThemeInfo }) {
  const bg = p.style.bg ? PALETTE[p.style.bg].bg[dark ? 1 : 0] : null;
  const fg = p.style.text ? PALETTE[p.style.text].text[dark ? 1 : 0] : undefined;
  // the `::: …` / `:::` marker lines are never shown — they only act as the card's top / bottom padding
  const raw = "transparent";
  return (
    <span data-colb={p.key} className="relative isolate -mx-4 block px-4" style={{ color: fg }}>
      <span
        aria-hidden
        className="absolute inset-x-0 bottom-[3px] top-[3px] -z-10 rounded-[10px]"
        style={bg ? { background: bg } : { boxShadow: `inset 3px 0 0 ${fg ?? "currentColor"}`, opacity: 0.5 }}
      />
      <span style={{ color: raw }}>{p.open}</span>
      <Pieces pieces={p.inner} rawFence={rawFence} theme={theme} />
      <span style={{ color: raw }}>{p.close}</span>
    </span>
  );
}

function Pieces({ pieces, rawFence, theme }: { pieces: (Text | Code)[]; rawFence: number | null; theme: ThemeInfo }) {
  return (
    <>
      {pieces.map((p) =>
        p.kind === "fence" ? (
          <FenceLayer key={`f${p.key}`} p={p} showRaw={rawFence === p.key} theme={theme} />
        ) : p.kind === "auto" ? (
          <AutoLayer key={`a${p.key}`} p={p} theme={theme} />
        ) : (
          <InlineLayer key={`t${p.start}`} text={p.text} base={p.start} />
        ),
      )}
    </>
  );
}

type Props = {
  value: string;
  onChange: (v: string) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onPaste?: (e: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  placeholder?: string;
  autoFocus?: boolean;
  /** Whole note is code ("Monospaced" format). */
  wholeCode?: boolean;
  /** View only (shared notes): no typing, no block edits — links, copy and highlighting still work. */
  readOnly?: boolean;
  /** Quick lock (lib/inline-lock.ts): seal selected text / open a locked part. Each may ask to unlock the vault
   *  and resolves null when the user cancels. Without it, locked parts can't be opened here. */
  locks?: { seal: (text: string) => Promise<string | null>; open: (sealed: string) => Promise<string | null>; ready?: boolean };
};

/** Ask the visible editor to lock the selected text. */
export const lockCommand = () => window.dispatchEvent(new Event("stash:lock"));

type BlockChrome = { key: number; top: number; height: number; label: string; code: string; fenced: boolean };
type ColorChrome = { key: number; top: number; height: number; style: BlockStyle };

/** Ask the visible editor to wrap the current paragraph / selection, or split the whole note into blocks. */
export const blockCommand = (mode: "wrap" | "split") => window.dispatchEvent(new CustomEvent("stash:block", { detail: mode }));

export const LiveEditor = forwardRef<HTMLTextAreaElement, Props>(function LiveEditor({ value, onChange, onKeyDown, onPaste, placeholder, autoFocus, wholeCode, readOnly, locks }, ref) {
  const taRef = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => taRef.current!, []);
  const wrapRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const copy = useCopy();
  const toast = useToast();
  const theme = useThemeInfo();
  const [lockPop, setLockPop] = useState<(LockSpan & { left: number; top: number }) | null>(null);
  const [blocks, setBlocks] = useState<BlockChrome[]>([]);
  const [colors, setColors] = useState<ColorChrome[]>([]);
  const [hoverColor, setHoverColor] = useState<number | null>(null);
  const [activeColor, setActiveColor] = useState<number | null>(null);
  const lastCaret = useRef(0);
  const [colorMenu, setColorMenu] = useState<number | null>(null);
  const dark = useAppDark();
  const [hover, setHover] = useState<{ href: string; left: number; top: number } | null>(null);
  const [hoverBlock, setHoverBlock] = useState<number | null>(null);
  const [activeBlock, setActiveBlock] = useState<number | null>(null);
  const [rawFence, setRawFence] = useState<number | null>(null);
  const [caretLine, setCaretLine] = useState<number | null>(null);
  const [cols, setCols] = useState(0);
  const [wrapped, setWrapped] = useState<Map<number, Fit>>(() => new Map());
  const valueRef = useRef(value);
  valueRef.current = value;
  const rulerRef = useRef<HTMLSpanElement>(null);
  const [menu, setMenu] = useState<{ key: number; kind: "lang" | "more" } | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingHref = useRef<string | null>(null);
  const pieces = useMemo(() => (wholeCode ? [] : split(value)), [value, wholeCode]);
  const piecesRef = useRef(pieces);
  piecesRef.current = pieces;

  // Which block holds the caret: reveals its raw fences and switches the caret to the theme's text colour.
  useEffect(() => {
    const update = () => {
      const el = taRef.current;
      if (!el) return;
      if (document.activeElement !== el) {
        setCaretLine(null);
        setActiveBlock(null);
        setRawFence(null);
        setActiveColor(null);
        return;
      }
      // A locked part is one unit: the caret skips over it and a selection never cuts it in half.
      if (!wholeCode && el.value.includes("[[lock:")) {
        const spans = lockSpans(el.value);
        let a = el.selectionStart;
        let b = el.selectionEnd;
        if (a === b) {
          const l = spans.find((x) => a > x.start && a < x.end);
          if (l) {
            const t = lastCaret.current >= l.end ? l.start : lastCaret.current <= l.start ? l.end : a - l.start < l.end - a ? l.start : l.end;
            lastCaret.current = t;
            el.setSelectionRange(t, t);
            return;
          }
        } else {
          for (const l of spans) {
            if (a > l.start && a < l.end) a = l.start;
            if (b > l.start && b < l.end) b = l.end;
          }
          if (a !== el.selectionStart || b !== el.selectionEnd) {
            el.setSelectionRange(a, b, el.selectionDirection);
            return;
          }
        }
      }
      const at = el.selectionStart;
      setCaretLine(el.value.lastIndexOf("\n", at - 1) + 1);
      const col = piecesRef.current.find((x): x is Color => x.kind === "color" && at >= x.start && at <= x.end - (x.close.endsWith("\n") ? 1 : 0));
      setActiveColor(col ? col.key : null);
      // Keep the caret off the (invisible) marker lines: move it into the block, or past it when arrowing out.
      if (col && el.selectionStart === el.selectionEnd) {
        const bodyStart = col.start + col.open.length;
        const closeStart = col.end - col.close.length;
        const contentEnd = closeStart > bodyStart ? closeStart - 1 : bodyStart;
        const prev = lastCaret.current;
        let target: number | null = null;
        if (closeStart > bodyStart) {
          if (at < bodyStart) target = prev >= bodyStart && prev <= col.end && col.start > 0 ? col.start - 1 : bodyStart;
          else if (at > contentEnd) target = prev <= contentEnd && prev >= col.start && col.close.endsWith("\n") ? col.end : contentEnd;
        }
        if (target !== null && target !== at) {
          lastCaret.current = target;
          el.setSelectionRange(target, target);
          return;
        }
      }
      lastCaret.current = at;
      const hit = codePieces(piecesRef.current).find(
        (x) => at >= x.start && at <= x.end - (x.kind === "fence" ? (x.close.endsWith("\n") ? 1 : 0) : x.trailing.length),
      );
      setActiveBlock(hit ? hit.key : null);
      const onFenceLine = !!hit && hit.kind === "fence" && (at < hit.start + hit.open.length || at >= hit.end - hit.close.length);
      setRawFence(onFenceLine && hit ? hit.key : null);
      el.style.caretColor = wholeCode || hit ? theme.fg : "";
    };
    document.addEventListener("selectionchange", update);
    const el = taRef.current;
    el?.addEventListener("blur", update);
    return () => {
      document.removeEventListener("selectionchange", update);
      el?.removeEventListener("blur", update);
    };
  }, [wholeCode, theme.fg]);

  const measure = useCallback(() => {
    const wrap = wrapRef.current;
    const back = backRef.current;
    if (!wrap || !back) return;
    const W = wrap.getBoundingClientRect();
    const ch = (rulerRef.current?.getBoundingClientRect().width ?? 0) / 10;
    const nCols = ch > 0 ? Math.floor(back.clientWidth / ch) : 0;
    setCols(nCols);
    if (!wholeCode && nCols > 0) {
      const next = linkFits(valueRef.current, nCols, back);
      setWrapped((cur) => (sameMap(cur, next) ? cur : next));
    }
    const byKey = new Map(codePieces(piecesRef.current).map((x) => [String(x.key), x]));
    const colorByKey = new Map(piecesRef.current.filter((x): x is Color => x.kind === "color").map((x) => [String(x.key), x]));
    setColors(
      [...back.querySelectorAll<HTMLElement>("[data-colb]")].flatMap((el) => {
        const p = colorByKey.get(el.dataset.colb ?? "");
        if (!p) return [];
        const r = el.getBoundingClientRect();
        return [{ key: p.key, top: r.top - W.top, height: r.height, style: p.style }];
      }),
    );
    setBlocks(
      [...back.querySelectorAll<HTMLElement>("[data-cb]")].flatMap((el) => {
        const p = byKey.get(el.dataset.cb ?? "");
        if (!p) return [];
        const r = el.getBoundingClientRect();
        const code = p.kind === "fence" ? p.body.replace(/\n$/, "") : p.code;
        return [{ key: p.key, top: r.top - W.top, height: r.height, label: langDisplay(p.kind === "fence" ? p.lang : p.lang, code), code, fenced: p.kind === "fence" }];
      }),
    );
  }, [wholeCode]);
  useLayoutEffect(() => {
    measure();
  }, [pieces, measure]);

  useEffect(() => {
    const ro = new ResizeObserver(measure);
    if (wrapRef.current) ro.observe(wrapRef.current);
    document.fonts?.ready.then(measure);
    return () => ro.disconnect();
  }, [measure]);

  // The backdrop is pointer-events:none (hit-testing skips it), so find links under the pointer geometrically.
  const linkAt = (x: number, y: number): { el: HTMLElement; rect: DOMRect } | null => {
    for (const el of backRef.current?.querySelectorAll<HTMLElement>("[data-href]") ?? []) {
      for (const rect of el.getClientRects()) if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return { el, rect };
    }
    return null;
  };

  const lockAt = (x: number, y: number): { el: HTMLElement; rect: DOMRect } | null => {
    for (const el of backRef.current?.querySelectorAll<HTMLElement>("[data-lock]") ?? []) {
      for (const rect of el.getClientRects()) if (x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom) return { el, rect };
    }
    return null;
  };
  const openLockPop = (hit: { el: HTMLElement; rect: DOMRect }) => {
    const at = Number(hit.el.dataset.lock);
    const span = lockSpans(valueRef.current).find((l) => l.start === at);
    if (!span) return;
    const W = wrapRef.current!.getBoundingClientRect();
    setLockPop({ ...span, left: Math.max(0, Math.min(hit.rect.left - W.left, W.width - 300)), top: hit.rect.bottom - W.top + 6 });
  };

  /** Lock the selected text: it's encrypted with the vault key and replaced by a [[lock:…]] token. */
  const runLock = async () => {
    const el = taRef.current;
    if (!el || readOnly || !el.getClientRects().length) return;
    if (!locks || wholeCode) return toast(wholeCode ? "Switch the note to Body text to lock part of it" : "Locking isn't available here", "error");
    let a = el.selectionStart;
    let b = el.selectionEnd;
    const v = el.value;
    while (a < b && /\s/.test(v[a])) a++;
    while (b > a && /\s/.test(v[b - 1])) b--;
    if (a === b) return toast("Select the text you want to lock first");
    const inText = (ps: Piece[] | (Text | Code)[]): boolean =>
      ps.some((x) => (x.kind === "text" ? a >= x.start && b <= x.start + x.text.length : x.kind === "color" ? inText(x.inner) : false));
    if (!inText(piecesRef.current)) return toast("Only plain text can be locked — select text outside code blocks", "error");
    const text = v.slice(a, b);
    if (hasLock(text)) return toast("That selection already holds a locked part", "error");
    const token = await locks.seal(text).catch(() => null);
    if (!token) return;
    if (taRef.current?.value.slice(a, b) !== text) return toast("The note changed — select the text again", "error");
    applyEdits([{ from: a, to: b, text: token }], a + token.length);
    toast("Locked — unlock your vault to see it");
  };

  const scheduleHide = () => {
    if (showTimer.current) clearTimeout(showTimer.current);
    pendingHref.current = null;
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setHover(null), 200);
  };
  useEffect(
    () => () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
      if (showTimer.current) clearTimeout(showTimer.current);
    },
    [],
  );

  /** Apply text edits natively (keeps ⌘Z) — right-to-left so earlier offsets stay valid. */
  const applyEdits = (edits: { from: number; to: number; text: string }[], caretAfter?: number) => {
    const el = taRef.current;
    if (!el) return;
    let caret = el.selectionStart;
    for (const e of [...edits].sort((x, y) => y.from - x.from)) {
      el.focus();
      el.setSelectionRange(e.from, e.to);
      const ok = e.text ? document.execCommand("insertText", false, e.text) : document.execCommand("delete");
      if (!ok) {
        const next = el.value.slice(0, e.from) + e.text + el.value.slice(e.to);
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(el, next);
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }
      if (e.from < caret) caret += e.text.length - (Math.min(e.to, caret) - e.from);
    }
    if (caretAfter !== undefined) caret = caretAfter;
    el.setSelectionRange(caret, caret);
  };
  const pieceByKey = (key: number) => codePieces(piecesRef.current).find((x) => x.key === key);
  const colorByKey = (key: number) => piecesRef.current.find((x): x is Color => x.kind === "color" && x.key === key);
  const setBlockStyle = (key: number, style: BlockStyle) => {
    const p = colorByKey(key);
    if (!p) return;
    applyEdits([{ from: p.start, to: p.start + p.open.length - 1, text: headerFor(style) }]);
  };
  const removeColor = (key: number) => {
    const p = colorByKey(key);
    if (!p) return;
    const closeStart = p.end - p.close.length;
    // Drop the closing line (and the newline before it) and the opening line.
    applyEdits([
      { from: p.start, to: p.start + p.open.length, text: "" },
      { from: closeStart > p.start + p.open.length ? closeStart - 1 : closeStart, to: p.end - (p.close.endsWith("\n") ? 1 : 0), text: "" },
    ]);
  };

  /** Wrap the selection (whole lines) or the paragraph under the caret; or every section of the note. */
  const runBlockCommand = (mode: "wrap" | "split") => {
    const el = taRef.current;
    if (!el || readOnly || wholeCode || !el.getClientRects().length) return;
    const v = el.value;
    const used = piecesRef.current.filter((x) => x.kind === "color").length;
    if (mode === "wrap") {
      let a = el.selectionStart;
      let b = el.selectionEnd;
      if (piecesRef.current.some((x) => x.kind === "color" && a >= x.start && a < x.end)) return;
      if (a === b) {
        // paragraph = surrounding non-blank lines
        const lines = v.split("\n");
        let pos = 0;
        let li = 0;
        for (; li < lines.length; li++) {
          if (a <= pos + lines[li].length) break;
          pos += lines[li].length + 1;
        }
        let s0 = li;
        let e0 = li;
        // a paragraph never extends across another block's marker lines (::: / ```)
        const joinable = (l: string) => !!l.trim() && !/^(:::|```)/.test(l.trim());
        while (s0 > 0 && joinable(lines[s0 - 1]) && joinable(lines[s0])) s0--;
        while (e0 < lines.length - 1 && joinable(lines[e0 + 1]) && joinable(lines[e0])) e0++;
        a = lines.slice(0, s0).reduce((n, l) => n + l.length + 1, 0);
        b = lines.slice(0, e0 + 1).reduce((n, l) => n + l.length + 1, 0) - 1;
      } else {
        a = v.lastIndexOf("\n", a - 1) + 1;
        const nl = v.indexOf("\n", b > a && v[b - 1] === "\n" ? b - 1 : b);
        b = nl === -1 ? v.length : nl;
      }
      const header = `::: ${AUTO_ORDER[used % AUTO_ORDER.length]}\n`;
      // caret lands inside the new block: end of the wrapped text, or the empty line of a new block
      applyEdits(
        [
          { from: b, to: b, text: "\n:::" },
          { from: a, to: a, text: header },
        ],
        b + header.length,
      );
      return;
    }
    // split: every paragraph of top-level text becomes a block (a short "Heading:" line sticks to what follows)
    const edits: { from: number; to: number; text: string }[] = [];
    let i = used;
    for (const p of piecesRef.current) {
      if (p.kind !== "text") continue;
      const re = /[^\n]*\S[^\n]*(?:\n[^\n]*\S[^\n]*)*/g;
      const paras = [...p.text.matchAll(re)].map((m) => ({ from: p.start + (m.index ?? 0), to: p.start + (m.index ?? 0) + m[0].length, text: m[0] }));
      for (let k = 0; k < paras.length; k++) {
        const from = paras[k].from;
        let to = paras[k].to;
        const t = paras[k].text.trim();
        if (!t.includes("\n") && t.length <= 40 && /:$|^[A-Z0-9][A-Z0-9 _&/-]+$/.test(t) && paras[k + 1]) to = paras[++k].to;
        edits.push({ from: to, to, text: "\n:::" }, { from, to: from, text: `::: ${AUTO_ORDER[i++ % AUTO_ORDER.length]}\n` });
      }
    }
    if (edits.length) applyEdits(edits);
  };
  /**
   * Backspace / Delete around block markers (colour blocks and ```fences```), like Notion:
   *  - deleting the last character of a block, or pressing either key in an empty block, removes the block
   *  - Backspace at the very start of the content / Delete at the very end does nothing, instead of merging the
   *    text into the `::: yellow` / ``` marker lines (which would break the block)
   * Returns true when it handled the key.
   */
  const blockDeleteKey = (e: React.KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if ((e.key !== "Backspace" && e.key !== "Delete") || e.altKey || e.metaKey || e.ctrlKey) return false;
    const el = e.currentTarget;
    const v = el.value;
    const a = el.selectionStart;
    const b = el.selectionEnd;
    type Span = { start: number; end: number; bodyStart: number; bodyEnd: number };
    const spans: Span[] = [];
    for (const p of piecesRef.current) {
      if (p.kind === "color") {
        // innermost first: a fence inside this colour block wins
        for (const q of p.inner) if (q.kind === "fence") spans.push({ start: q.start, end: q.end, bodyStart: q.start + q.open.length, bodyEnd: q.end - q.close.length });
        spans.push({ start: p.start, end: p.end, bodyStart: p.start + p.open.length, bodyEnd: p.end - p.close.length });
      } else if (p.kind === "fence") spans.push({ start: p.start, end: p.end, bodyStart: p.start + p.open.length, bodyEnd: p.end - p.close.length });
    }
    // the content between the markers, without the newline that precedes the closing marker
    const span = spans.find((x) => a >= x.start && b <= x.end - (v[x.end - 1] === "\n" ? 1 : 0));
    if (!span) return false;
    const contentEnd = span.bodyEnd > span.bodyStart && v[span.bodyEnd - 1] === "\n" ? span.bodyEnd - 1 : span.bodyEnd;
    const body = v.slice(span.bodyStart, contentEnd);
    const removeBlock = () => {
      e.preventDefault();
      applyEdits([{ from: span.start, to: span.end, text: "" }]);
      return true;
    };
    if (!body.trim()) return removeBlock();
    // what the content would be after this key press (only when the change stays inside the content)
    let from = a;
    let to = b;
    if (a === b) {
      if (e.key === "Backspace") from = a - 1;
      else to = b + 1;
    }
    if (from >= span.bodyStart && to <= contentEnd) {
      const after = body.slice(0, from - span.bodyStart) + body.slice(to - span.bodyStart);
      return after.trim() ? false : removeBlock();
    }
    // at the content's edge the key would merge text into a marker line → ignore it
    if (a === b && ((e.key === "Backspace" && a === span.bodyStart) || (e.key === "Delete" && a === contentEnd))) {
      e.preventDefault();
      return true;
    }
    return false;
  };

  const runRef = useRef(runBlockCommand);
  runRef.current = runBlockCommand;
  useEffect(() => {
    const on = (e: Event) => runRef.current((e as CustomEvent).detail);
    window.addEventListener("stash:block", on);
    return () => window.removeEventListener("stash:block", on);
  }, []);
  const lockRef = useRef(runLock);
  lockRef.current = runLock;
  useEffect(() => {
    const on = () => void lockRef.current();
    window.addEventListener("stash:lock", on);
    return () => window.removeEventListener("stash:lock", on);
  }, []);
  const setLang = (key: number, tag: string) => {
    const p = pieceByKey(key);
    if (!p) return;
    if (p.kind === "fence") applyEdits([{ from: p.start + 3, to: p.start + 3 + p.lang.length, text: tag }]);
    else applyEdits([{ from: p.start, to: p.start, text: "```" + tag + "\n" }, { from: p.start + p.code.length, to: p.start + p.code.length, text: "\n```" }]);
  };
  const unwrap = (key: number) => {
    const p = pieceByKey(key);
    if (!p || p.kind !== "fence") return;
    const closeStart = p.end - p.close.length;
    applyEdits([
      { from: p.start, to: p.start + p.open.length, text: "" },
      { from: closeStart, to: closeStart + 3 + (p.close.slice(3).match(/^[^\S\n]*\n?/)?.[0].length ?? 0), text: "" },
    ]);
  };

  return (
    <div
      ref={wrapRef}
      className="relative mt-2"
      title="⌘/Ctrl + click a link to open it"
      onMouseMove={(e) => {
        const W = wrapRef.current!.getBoundingClientRect();
        const y = e.clientY - W.top;
        const b = blocks.find((x) => y >= x.top - (x.fenced ? 0 : 34) && y <= x.top + x.height);
        setHoverBlock(b ? b.key : null);
        const c = colors.find((x) => y >= x.top && y <= x.top + x.height);
        setHoverColor(c ? c.key : null);
        const hit = linkAt(e.clientX, e.clientY);
        if (taRef.current) taRef.current.style.cursor = (hit && (e.metaKey || e.ctrlKey)) || lockAt(e.clientX, e.clientY) ? "pointer" : "text";
        if (!hit) return scheduleHide();
        if (hideTimer.current) clearTimeout(hideTimer.current);
        const href = hit.el.dataset.href!;
        if (hover?.href === href || pendingHref.current === href) return;
        // Only show after the pointer rests on a link, so moving across text doesn't flash popups.
        if (showTimer.current) clearTimeout(showTimer.current);
        pendingHref.current = href;
        const pos = { left: Math.max(0, Math.min(hit.rect.left - W.left, W.width - 280)), top: hit.rect.bottom - W.top + 2 };
        showTimer.current = setTimeout(() => {
          pendingHref.current = null;
          setHover({ href, ...pos });
        }, hover ? 120 : 400);
      }}
      onMouseLeave={() => {
        scheduleHide();
        setHoverBlock(null);
        setHoverColor(null);
      }}
    >
      {/* Styled backdrop — in normal flow, so it sets the editor's height (same text, same wrapping as the
          textarea). No "height: 0 → scrollHeight" autosize, which made the page jump on every keystroke. */}
      <div
        ref={backRef}
        aria-hidden
        className={clsx(TYPO, "pointer-events-none relative select-none text-fg", wholeCode && "-mx-4 rounded-[10px] px-4")}
        style={wholeCode ? { background: theme.bg } : undefined}
      >
        {/* one character's width, to know how many fit on a line */}
        <span ref={rulerRef} className="invisible absolute left-0 top-0">
          0000000000
        </span>
        {wholeCode ? (
          <CodeText code={value} lang="" fg={theme.fg} />
        ) : (
          <LineCtx.Provider value={{ cols, caretLine: readOnly ? null : caretLine, wrapped }}>
            {pieces.map((p) =>
              p.kind === "color" ? (
                <ColorLayer key={`c${p.key}`} p={p} dark={dark} rawFence={rawFence} theme={theme} />
              ) : (
                <Pieces key={`p${p.kind}${p.start}`} pieces={[p]} rawFence={rawFence} theme={theme} />
              ),
            )}
          </LineCtx.Provider>
        )}
        {"​"}
      </div>

      {/* The real editor */}
      <textarea
        ref={taRef}
        value={value}
        readOnly={readOnly}
        autoFocus={autoFocus}
        spellCheck={false}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "b") {
            e.preventDefault();
            runBlockCommand("wrap");
            return;
          }
          if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "l") {
            e.preventDefault();
            void runLock();
            return;
          }
          // Backspace / Delete next to a locked part selects it first, so it isn't removed by accident.
          if (!readOnly && (e.key === "Backspace" || e.key === "Delete") && !e.altKey && !e.metaKey && !e.ctrlKey) {
            const el = e.currentTarget;
            if (el.selectionStart === el.selectionEnd) {
              const at = el.selectionStart;
              const l = lockSpans(el.value).find((x) => (e.key === "Backspace" ? x.end === at : x.start === at));
              if (l) {
                e.preventDefault();
                el.setSelectionRange(l.start, l.end);
                return;
              }
            }
          }
          if (!readOnly && blockDeleteKey(e)) return;
          onKeyDown?.(e);
        }}
        onPaste={onPaste}
        onMouseDown={(e) => {
          const lk = lockAt(e.clientX, e.clientY);
          if (lk) {
            e.preventDefault();
            openLockPop(lk);
            return;
          }
          if (!(e.metaKey || e.ctrlKey)) return;
          const hit = linkAt(e.clientX, e.clientY);
          if (hit) {
            e.preventDefault();
            window.open(hit.el.dataset.href!, "_blank", "noopener,noreferrer");
          }
        }}
        className={clsx(
          TYPO,
          "absolute inset-0 block h-full w-full resize-none overflow-hidden bg-transparent p-0 text-transparent caret-fg outline-none placeholder:font-sans placeholder:text-fg/25 selection:bg-[#2563eb]/25 selection:text-transparent",
        )}
        style={{ WebkitTextFillColor: "transparent" }}
      />

      {/* Notion-style toolbar: language ⌄ · copy · more — on hover, while editing inside, or while a menu is open */}
      {blocks.map((b) => {
        const open = menu?.key === b.key ? menu.kind : null;
        if (!(hoverBlock === b.key || activeBlock === b.key || open)) return null;
        return (
          <BlockToolbar
            key={b.key}
            block={b}
            theme={theme}
            open={open}
            readOnly={readOnly}
            onOpen={(kind) => setMenu(kind ? { key: b.key, kind } : null)}
            onCopy={() => copy(b.code, "Code copied")}
            onLang={(tag) => {
              setMenu(null);
              // Return focus to the editor first, then edit on the next tick, so the change joins ⌘Z history
              // even when it was triggered from the language search box.
              taRef.current?.focus();
              setTimeout(() => setLang(b.key, tag), 0);
            }}
            onUnwrap={() => {
              setMenu(null);
              taRef.current?.focus();
              setTimeout(() => unwrap(b.key), 0);
            }}
          />
        );
      })}

      {!readOnly &&
        colors.map((c) => {
          const open = colorMenu === c.key;
          if (!(hoverColor === c.key || activeColor === c.key || open)) return null;
          return (
            <ColorToolbar
              key={`ct${c.key}`}
              block={c}
              dark={dark}
              open={open}
              onOpen={(o) => setColorMenu(o ? c.key : null)}
              onPick={(style) => {
                taRef.current?.focus();
                setTimeout(() => setBlockStyle(c.key, style), 0);
              }}
              onRemove={() => {
                setColorMenu(null);
                taRef.current?.focus();
                setTimeout(() => removeColor(c.key), 0);
              }}
            />
          );
        })}

      {lockPop && (
        <LockCard
          key={lockPop.start}
          span={lockPop}
          style={{ left: lockPop.left, top: lockPop.top }}
          open={locks?.open}
          ready={!!locks?.ready}
          readOnly={readOnly}
          onClose={() => setLockPop(null)}
          onRemove={(text) => {
            setLockPop(null);
            const cur = lockSpans(valueRef.current).find((l) => l.sealed === lockPop.sealed);
            if (!cur) return;
            taRef.current?.focus();
            setTimeout(() => applyEdits([{ from: cur.start, to: cur.end, text }], cur.start + text.length), 0);
          }}
        />
      )}

      {hover && <LinkCard href={hover.href} style={{ left: hover.left, top: hover.top }} onEnter={() => hideTimer.current && clearTimeout(hideTimer.current)} onLeave={scheduleHide} />}
    </div>
  );
});

/** Floating toolbar for one code block (Notion's "JavaScript ⌄ | copy …" pill). */
function BlockToolbar({
  block: b,
  theme,
  open,
  onOpen,
  onCopy,
  onLang,
  onUnwrap,
  readOnly,
}: {
  readOnly?: boolean;
  block: BlockChrome;
  theme: ThemeInfo;
  open: "lang" | "more" | null;
  onOpen: (k: "lang" | "more" | null) => void;
  onCopy: () => void;
  onLang: (tag: string) => void;
  onUnwrap: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && onOpen(null);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onOpen(null);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onOpen]);

  const pill = theme.dark
    ? { background: "#2a2a2a", color: "rgba(255,255,255,0.72)", border: "1px solid rgba(255,255,255,0.09)" }
    : { background: "#ffffff", color: "rgba(55,53,47,0.75)", border: "1px solid rgba(55,53,47,0.12)" };
  const btn = clsx("flex h-[24px] items-center rounded-[5px] transition", theme.dark ? "hover:bg-white/10" : "hover:bg-black/[0.05]");

  return (
    <div
      ref={ref}
      className="absolute -right-2 z-[3] font-sans"
      // Fenced: inside the card's top padding (the hidden ```lang line). Auto: floats just above the card.
      style={{ top: b.fenced ? b.top + 6 : b.top - 33 }}
      onMouseDown={(e) => e.target instanceof HTMLInputElement || e.preventDefault()}
    >
      <div className="flex items-center gap-0.5 rounded-[8px] p-[3px] text-[12.5px] shadow-[0_4px_14px_-6px_rgba(0,0,0,0.35)]" style={pill}>
        {readOnly ? (
          <span className="px-2">{b.label}</span>
        ) : (
          <button type="button" onClick={() => onOpen(open === "lang" ? null : "lang")} className={clsx(btn, "gap-1 px-2")}>
            {b.label} <ChevronDown size={13} className="opacity-70" />
          </button>
        )}
        <span className="mx-0.5 h-4 w-px" style={{ background: theme.dark ? "rgba(255,255,255,0.12)" : "rgba(55,53,47,0.15)" }} />
        <button
          type="button"
          title="Copy code"
          onClick={() => {
            onCopy();
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
          }}
          className={clsx(btn, "w-[26px] justify-center")}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
        </button>
        {!readOnly && (
          <button type="button" title="More" onClick={() => onOpen(open === "more" ? null : "more")} className={clsx(btn, "w-[26px] justify-center")}>
            <MoreHorizontal size={15} />
          </button>
        )}
      </div>

      {open === "lang" && <LangMenu current={b.label} onPick={onLang} />}
      {open === "more" && (
        <div className="glass-strong animate-pop absolute right-0 top-[34px] w-60 rounded-[12px] p-1 text-fg">
          <div className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold text-faint">Code theme</div>
          <ThemeList onPick={() => onOpen(null)} />
          <div className="my-1 h-px bg-line" />
          {b.fenced ? (
            <button onClick={onUnwrap} className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-1.5 text-left text-[13px] hover:bg-fg/[0.07]">
              <Trash2 size={14} /> Remove code block
            </button>
          ) : (
            <button onClick={() => onLang("")} className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-1.5 text-left text-[13px] hover:bg-fg/[0.07]">
              <Code2 size={14} /> Convert to code block
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Small "colour" pill at the top-right of a block, opening a background / text colour picker. */
function ColorToolbar({
  block: b,
  dark,
  open,
  onOpen,
  onPick,
  onRemove,
}: {
  block: ColorChrome;
  dark: boolean;
  open: boolean;
  onOpen: (o: boolean) => void;
  onPick: (s: BlockStyle) => void;
  onRemove: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && onOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onOpen]);
  const d = dark ? 1 : 0;
  const swatch = "grid h-7 w-7 place-items-center rounded-[7px] ring-1 ring-inset ring-black/10 transition hover:scale-110 dark:ring-white/10";
  return (
    <div ref={ref} className="absolute -right-2 z-[4] font-sans" style={{ top: b.top + 5 }} onMouseDown={(e) => e.preventDefault()}>
      <button
        type="button"
        title="Block colour"
        onClick={() => onOpen(!open)}
        className="flex h-[26px] items-center gap-1.5 rounded-[8px] border border-line bg-elevated px-2 text-[12px] text-muted shadow-[0_4px_14px_-6px_rgba(0,0,0,0.35)] hover:text-fg"
      >
        <span className="h-3 w-3 rounded-[3px] ring-1 ring-inset ring-black/10" style={{ background: b.style.bg ? PALETTE[b.style.bg].bg[d] : "transparent" }} />
        <span className="font-semibold" style={{ color: b.style.text ? PALETTE[b.style.text].text[d] : undefined }}>A</span>
        <Palette size={13} />
      </button>
      {open && (
        <div className="glass-strong animate-pop absolute right-0 top-[32px] w-[232px] rounded-[12px] p-2 text-fg">
          <div className="px-1 pb-1.5 text-[11px] font-semibold text-faint">Background</div>
          <div className="grid grid-cols-5 gap-1.5 px-1">
            <button title="None" onClick={() => onPick({ ...b.style, bg: null })} className={clsx(swatch, "bg-transparent text-faint")}>
              {b.style.bg === null ? <Check size={13} /> : <span className="h-px w-4 rotate-45 bg-current" />}
            </button>
            {BLOCK_COLORS.map((c) => (
              <button key={c} title={PALETTE[c].name} onClick={() => onPick({ ...b.style, bg: c })} className={swatch} style={{ background: PALETTE[c].bg[d] }}>
                {b.style.bg === c && <Check size={13} style={{ color: PALETTE[c].text[d] }} />}
              </button>
            ))}
          </div>
          <div className="px-1 pb-1.5 pt-3 text-[11px] font-semibold text-faint">Text</div>
          <div className="grid grid-cols-5 gap-1.5 px-1">
            <button title="Default" onClick={() => onPick({ ...b.style, text: null })} className={clsx(swatch, "text-[13px] font-semibold text-fg", b.style.text === null && "ring-2 ring-fg/40")}>
              A
            </button>
            {BLOCK_COLORS.map((c) => (
              <button
                key={c}
                title={PALETTE[c].name}
                onClick={() => onPick({ ...b.style, text: c })}
                className={clsx(swatch, "text-[13px] font-semibold", b.style.text === c && "ring-2 ring-fg/40")}
                style={{ color: PALETTE[c].text[d] }}
              >
                A
              </button>
            ))}
          </div>
          <div className="my-2 h-px bg-line" />
          <button onClick={onRemove} className="flex w-full items-center gap-2.5 rounded-[8px] px-2 py-1.5 text-left text-[13px] hover:bg-fg/[0.07]">
            <Trash2 size={14} /> Remove block (keep text)
          </button>
        </div>
      )}
    </div>
  );
}

/** Searchable language list (like Notion's). Picking rewrites the block's ```tag. */
function LangMenu({ current, onPick }: { current: string; onPick: (tag: string) => void }) {
  const [q, setQ] = useState("");
  const list = LANG_MENU.filter(([tag, name]) => !q || name.toLowerCase().includes(q.toLowerCase()) || tag.includes(q.toLowerCase()));
  return (
    <div className="glass-strong animate-pop absolute right-0 top-[34px] w-56 rounded-[12px] p-1 text-fg">
      <div className="relative m-1">
        <Search size={13} className="absolute left-2 top-2 text-faint" />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            // Without this, the Enter's default action lands in the editor after focus moves back to it.
            e.preventDefault();
            if (list[0]) onPick(list[0][0]);
          }}
          placeholder="Search for a language…"
          className="h-7 w-full rounded-[7px] bg-fg/[0.06] pl-7 pr-2 text-[13px] outline-none placeholder:text-faint"
        />
      </div>
      <div className="scroll-thin max-h-64 overflow-y-auto">
        {list.map(([tag, name]) => (
          <button key={tag} onClick={() => onPick(tag)} className="flex w-full items-center rounded-[7px] px-2.5 py-1.5 text-left text-[13px] hover:bg-fg/[0.07]">
            <span className="flex-1">{name}</span>
            {name === current && <Check size={14} />}
          </button>
        ))}
        {list.length === 0 && <p className="px-2.5 py-2 text-[12.5px] text-faint">No match</p>}
      </div>
    </div>
  );
}

function ThemeList({ onPick }: { onPick: () => void }) {
  const current = useCodeTheme();
  return (
    <div className="scroll-thin max-h-56 overflow-y-auto">
      {(Object.keys(CODE_THEMES) as CodeTheme[]).map((t) => (
        <button
          key={t}
          onClick={() => {
            setCodeTheme(t);
            onPick();
          }}
          className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-1.5 text-left text-[13px] hover:bg-fg/[0.07]"
        >
          <ThemeSwatch theme={t} />
          <span className="flex-1">{CODE_THEMES[t].label}</span>
          {current === t && <Check size={14} />}
        </button>
      ))}
    </div>
  );
}

const SWATCH: Record<CodeTheme, string[]> = {
  notion: ["#202020", "#ff7b72", "#a5d6ff", "#d2a8ff"],
  "dark-plus": ["#1e1e1e", "#569cd6", "#ce9178", "#dcdcaa"],
  "one-dark-pro": ["#282c34", "#c678dd", "#98c379", "#61afef"],
  "github-dark-default": ["#0d1117", "#ff7b72", "#a5d6ff", "#d2a8ff"],
  dracula: ["#282a36", "#ff79c6", "#f1fa8c", "#8be9fd"],
  "tokyo-night": ["#1a1b26", "#bb9af7", "#9ece6a", "#7aa2f7"],
  "catppuccin-mocha": ["#1e1e2e", "#cba6f7", "#a6e3a1", "#89b4fa"],
  "night-owl": ["#011627", "#c792ea", "#ecc48d", "#82aaff"],
  "material-theme-palenight": ["#292d3e", "#c792ea", "#c3e88d", "#82aaff"],
  monokai: ["#272822", "#f92672", "#e6db74", "#a6e22e"],
  nord: ["#2e3440", "#81a1c1", "#a3be8c", "#88c0d0"],
  "light-plus": ["#ffffff", "#0000ff", "#a31515", "#795e26"],
  "github-light-default": ["#ffffff", "#cf222e", "#0a3069", "#8250df"],
  "one-light": ["#fafafa", "#a626a4", "#50a14f", "#4078f2"],
  "catppuccin-latte": ["#eff1f5", "#8839ef", "#40a02b", "#1e66f5"],
};

function ThemeSwatch({ theme }: { theme: CodeTheme }) {
  const [bg, ...cs] = SWATCH[theme];
  return (
    <span className="flex h-5 w-9 shrink-0 items-center justify-center gap-[3px] rounded-[5px] ring-1 ring-line" style={{ background: bg }}>
      {cs.map((c) => (
        <span key={c} className="h-[7px] w-[5px] rounded-[2px]" style={{ background: c }} />
      ))}
    </span>
  );
}

/** Small link toolbar (Notion-like): favicon · page title or host · open · copy. One compact row. */
function LinkCard({ href, style, onEnter, onLeave }: { href: string; style: React.CSSProperties; onEnter: () => void; onLeave: () => void }) {
  const { data } = useLinkMeta(href);
  const copy = useCopy();
  const [copied, setCopied] = useState(false);
  return (
    <div
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      style={style}
      className="animate-fade absolute z-20 flex h-7 max-w-[280px] items-center gap-0.5 rounded-[8px] border border-line bg-elevated pl-2 pr-0.5 font-sans text-[12px] text-muted shadow-[0_6px_18px_-8px_rgba(0,0,0,0.35)]"
    >
      <Favicon url={href} size={13} />
      <span className="ml-1.5 min-w-0 truncate" title={href}>
        {data?.title || hostOf(href)}
      </span>
      <span className="mx-1 h-3.5 w-px shrink-0 bg-line" />
      <a href={href} target="_blank" rel="noopener noreferrer" title="Open link (⌘+click)" className="grid h-6 w-6 shrink-0 place-items-center rounded-[6px] hover:bg-fg/[0.07] hover:text-fg">
        <ExternalLink size={13} />
      </a>
      <button
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          copy(href, "Link copied");
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        }}
        title="Copy link"
        className="grid h-6 w-6 shrink-0 place-items-center rounded-[6px] hover:bg-fg/[0.07] hover:text-fg"
      >
        {copied ? <Check size={13} /> : <Copy size={13} />}
      </button>
    </div>
  );
}

/** Popover for a locked part: show (hides itself after 30 s), copy, or remove the lock. */
function LockCard({
  span,
  style,
  open,
  ready,
  readOnly,
  onClose,
  onRemove,
}: {
  span: LockSpan;
  style: React.CSSProperties;
  open?: (sealed: string) => Promise<string | null>;
  /** the vault is already open: show the text right away */
  ready?: boolean;
  readOnly?: boolean;
  onClose: () => void;
  onRemove: (text: string) => void;
}) {
  const copy = useCopy();
  const ref = useRef<HTMLDivElement>(null);
  const [text, setText] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const down = (e: PointerEvent) => {
      // the unlock dialog lives in a portal: clicks there don't close this card
      if (ref.current?.contains(e.target as Node) || (e.target as HTMLElement).closest?.('[role="dialog"]')) return;
      onClose();
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("keydown", key);
    };
  }, [onClose]);
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => {
      setShown(false);
      setText(null);
    }, 30_000);
    return () => clearTimeout(t);
  }, [shown]);

  const get = async (): Promise<string | null> => {
    if (text !== null) return text;
    if (!open) {
      setError("Locked by the note's owner — it can only be opened from their account.");
      return null;
    }
    setBusy(true);
    setError("");
    try {
      return await open(span.sealed);
    } catch {
      setError("Can't open this part with your vault key — it was locked by another account.");
      return null;
    } finally {
      setBusy(false);
    }
  };

  // Once the vault is open (unlocked once on this page), clicking a locked part shows it straight away.
  const autoShown = useRef(false);
  useEffect(() => {
    if (!ready || !open || autoShown.current) return;
    autoShown.current = true;
    open(span.sealed)
      .then((t) => {
        if (t === null) return;
        setText(t);
        setShown(true);
      })
      .catch(() => setError("Can't open this part with your vault key — it was locked by another account."));
  }, [ready, open, span.sealed]);

  const btn =
    "flex h-8 items-center justify-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium transition disabled:opacity-50";
  return (
    <div
      ref={ref}
      style={style}
      className="glass-strong animate-pop absolute z-30 w-[320px] max-w-full overflow-hidden rounded-[16px] font-sans shadow-[0_18px_40px_-12px_rgb(0_0_0/0.25)]"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-2.5 px-3.5 pb-2.5 pt-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-accent text-on-accent">
          {shown ? <LockOpen size={15} strokeWidth={2.4} /> : <Lock size={15} strokeWidth={2.4} />}
        </span>
        <div className="min-w-0 leading-tight">
          <div className="text-[13.5px] font-semibold">Locked text</div>
          <div className="text-[11.5px] text-faint">{shown ? "Hides again in 30 seconds" : "Encrypted with your vault key"}</div>
        </div>
      </div>
      <div className="px-3.5">
        {shown && text !== null ? (
          <pre className="scroll-thin max-h-48 select-text overflow-auto whitespace-pre-wrap break-words rounded-[10px] border border-line bg-panel px-3 py-2.5 font-mono text-[13px] leading-relaxed text-fg">{text}</pre>
        ) : (
          <div className="relative overflow-hidden rounded-[10px] border border-dashed border-accent/35 bg-accent/[0.05] px-3 py-2.5">
            <div className="select-none font-mono text-[13px] tracking-[0.25em] text-accent/50">••••••••••••••</div>
            {error && <p className="mt-1.5 text-[12px] leading-snug text-danger">{error}</p>}
          </div>
        )}
      </div>
      <div className="mt-3 flex items-center gap-1.5 border-t border-line bg-fg/[0.02] px-2.5 py-2">
        <button
          className={clsx(btn, "bg-accent text-on-accent hover:opacity-90")}
          disabled={busy}
          onClick={async () => {
            if (shown) {
              setShown(false);
              setText(null);
              return;
            }
            const t = await get();
            if (t !== null) {
              setText(t);
              setShown(true);
            }
          }}
        >
          {shown ? <EyeOff size={14} /> : <Eye size={14} />} {busy ? "Unlocking…" : shown ? "Hide" : "Show"}
        </button>
        <button
          className={clsx(btn, "text-muted hover:bg-fg/[0.07] hover:text-fg")}
          disabled={busy}
          onClick={async () => {
            const t = await get();
            if (t !== null) copy(t, "Copied");
          }}
        >
          <Copy size={14} /> Copy
        </button>
        {!readOnly && open && (
          <button
            className={clsx(btn, "ml-auto text-muted hover:bg-fg/[0.07] hover:text-fg")}
            disabled={busy}
            onClick={async () => {
              const t = await get();
              if (t !== null) onRemove(t);
            }}
          >
            <LockOpen size={14} /> Remove lock
          </button>
        )}
      </div>
    </div>
  );
}
