"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { Check, ChevronDown, Code2, Copy, ExternalLink, MoreHorizontal, Search, Trash2 } from "lucide-react";
import { useCopy } from "../ui/toast";
import { Favicon, hostOf, useLinkMeta } from "../link-meta";
import { tokenize } from "@/lib/links";
import {
  CODE_THEMES, LANG_MENU, detectCodeParagraph, langDisplay, setCodeTheme, useCodeTheme, useThemeInfo, useTokens, type CodeTheme, type Lang, type ThemeInfo, type Token,
} from "@/lib/shiki";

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
type Piece = { kind: "text"; text: string } | Fence | Auto;

/** Split into text, fenced blocks (at line starts) and auto-detected code paragraphs. */
function split(value: string): Piece[] {
  const out: Piece[] = [];
  let n = 0;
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
      const lang = detectCodeParagraph(para);
      if (!lang) continue;
      const trailing = text[pStart + para.length] === "\n" ? "\n" : "";
      if (pStart > cursor) out.push({ kind: "text", text: text.slice(cursor, pStart) });
      out.push({ kind: "auto", code: para, trailing, lang, key: n++, start: base + pStart, end: base + pStart + para.length + trailing.length });
      cursor = pStart + para.length + trailing.length;
    }
    if (cursor < text.length) out.push({ kind: "text", text: text.slice(cursor) });
  };

  let last = 0;
  for (const m of value.matchAll(FENCE)) {
    const start = m.index ?? 0;
    if (start > 0 && value[start - 1] !== "\n") continue;
    if (start > last) pushText(value.slice(last, start), last);
    const openLen = m[0].indexOf("\n") + 1;
    const closeIdx = m[0].lastIndexOf("```");
    out.push({ kind: "fence", open: m[0].slice(0, openLen), body: m[0].slice(openLen, closeIdx), close: m[0].slice(closeIdx), lang: m[1] ?? "", key: n++, start, end: start + m[0].length });
    last = start + m[0].length;
  }
  if (last < value.length) pushText(value.slice(last), last);
  return out;
}

function InlineLayer({ text }: { text: string }) {
  const parts = text.split(/(`[^`\n]+`)/g);
  return (
    <>
      {parts.map((p, i) => {
        if (/^`[^`\n]+`$/.test(p)) {
          return (
            <span key={i} className="rounded-[4px] bg-[#e06c75]/10 shadow-[0_0_0_2px_rgba(224,108,117,0.10)] dark:bg-[#e06c75]/15">
              <span className="text-[#e06c75]/45">`</span>
              <span className="text-[#c2414b] dark:text-[#ef8a92]">{p.slice(1, -1)}</span>
              <span className="text-[#e06c75]/45">`</span>
            </span>
          );
        }
        return tokenize(p).map((t, j) =>
          t.type === "link" ? (
            <span key={`${i}-${j}`} data-href={t.href} className="text-[#2563eb] underline decoration-[#2563eb]/40 underline-offset-[3px] dark:text-[#60a5fa] dark:decoration-[#60a5fa]/40">
              {t.value}
            </span>
          ) : (
            <span key={`${i}-${j}`}>{t.value}</span>
          ),
        );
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
};

type BlockChrome = { key: number; top: number; height: number; label: string; code: string; fenced: boolean };

export const LiveEditor = forwardRef<HTMLTextAreaElement, Props>(function LiveEditor({ value, onChange, onKeyDown, onPaste, placeholder, autoFocus, wholeCode, readOnly }, ref) {
  const taRef = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(ref, () => taRef.current!, []);
  const wrapRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);
  const copy = useCopy();
  const theme = useThemeInfo();
  const [blocks, setBlocks] = useState<BlockChrome[]>([]);
  const [hover, setHover] = useState<{ href: string; left: number; top: number } | null>(null);
  const [hoverBlock, setHoverBlock] = useState<number | null>(null);
  const [activeBlock, setActiveBlock] = useState<number | null>(null);
  const [rawFence, setRawFence] = useState<number | null>(null);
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
        setActiveBlock(null);
        setRawFence(null);
        return;
      }
      const at = el.selectionStart;
      const hit = piecesRef.current.find(
        (x): x is Fence | Auto => x.kind !== "text" && at >= x.start && at <= x.end - (x.kind === "fence" ? (x.close.endsWith("\n") ? 1 : 0) : x.trailing.length),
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

  useLayoutEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = el.scrollHeight + "px";
  }, [value]);

  const measure = useCallback(() => {
    const wrap = wrapRef.current;
    const back = backRef.current;
    if (!wrap || !back) return;
    const W = wrap.getBoundingClientRect();
    const byKey = new Map(piecesRef.current.filter((x): x is Fence | Auto => x.kind !== "text").map((x) => [String(x.key), x]));
    setBlocks(
      [...back.querySelectorAll<HTMLElement>("[data-cb]")].flatMap((el) => {
        const p = byKey.get(el.dataset.cb ?? "");
        if (!p) return [];
        const r = el.getBoundingClientRect();
        const code = p.kind === "fence" ? p.body.replace(/\n$/, "") : p.code;
        return [{ key: p.key, top: r.top - W.top, height: r.height, label: langDisplay(p.kind === "fence" ? p.lang : p.lang, code), code, fenced: p.kind === "fence" }];
      }),
    );
  }, []);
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
  const applyEdits = (edits: { from: number; to: number; text: string }[]) => {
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
    el.setSelectionRange(caret, caret);
  };
  const pieceByKey = (key: number) => piecesRef.current.find((x): x is Fence | Auto => x.kind !== "text" && x.key === key);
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
        const hit = linkAt(e.clientX, e.clientY);
        if (taRef.current) taRef.current.style.cursor = hit && (e.metaKey || e.ctrlKey) ? "pointer" : "text";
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
      }}
    >
      {/* Styled backdrop */}
      <div
        ref={backRef}
        aria-hidden
        className={clsx(TYPO, "pointer-events-none absolute inset-0 select-none text-fg", wholeCode && "-mx-4 rounded-[10px] px-4")}
        style={wholeCode ? { background: theme.bg } : undefined}
      >
        {wholeCode ? (
          <CodeText code={value} lang="" fg={theme.fg} />
        ) : (
          pieces.map((p, i) =>
            p.kind === "fence" ? (
              <FenceLayer key={`f${p.key}`} p={p} showRaw={rawFence === p.key} theme={theme} />
            ) : p.kind === "auto" ? (
              <AutoLayer key={`a${p.key}`} p={p} theme={theme} />
            ) : (
              <InlineLayer key={i} text={p.text} />
            ),
          )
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
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        onMouseDown={(e) => {
          if (!(e.metaKey || e.ctrlKey)) return;
          const hit = linkAt(e.clientX, e.clientY);
          if (hit) {
            e.preventDefault();
            window.open(hit.el.dataset.href!, "_blank", "noopener,noreferrer");
          }
        }}
        className={clsx(
          TYPO,
          "relative block w-full resize-none overflow-hidden bg-transparent p-0 text-transparent caret-fg outline-none placeholder:font-sans placeholder:text-fg/25 selection:bg-[#2563eb]/25 selection:text-transparent",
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
