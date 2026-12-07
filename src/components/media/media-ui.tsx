"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { Check, ChevronDown, Copy, ExternalLink, Play, RotateCcw, Trash2 } from "lucide-react";
import { fallbackTitle, parseMedia, PLATFORM_NAME, type Platform, type SavedMedia } from "@/lib/media";
import { useInView, useMediaMeta } from "./use-media";

/* ---------- platform marks ---------- */

const MARK_BG: Record<Platform, string> = {
  youtube: "#ff0000",
  tiktok: "#000000",
  facebook: "#0866ff",
  instagram: "linear-gradient(45deg,#f9a825,#e1306c 55%,#833ab4)",
  x: "#000000",
  web: "#6e6e73",
};

export function PlatformMark({ p, size = 20, className }: { p: Platform; size?: number; className?: string }) {
  const glyph = {
    youtube: <path fill="#fff" d="M9.5 7.8v8.4l7-4.2z" />,
    tiktok: <path fill="#fff" d="M14 3h3a4 4 0 0 0 4 4v3a7 7 0 0 1-4-1.3V15a6 6 0 1 1-6-6v3.2A2.8 2.8 0 1 0 14 15z" />,
    facebook: <path fill="#fff" d="M13.5 21v-7.5H16l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.5V4.4A20 20 0 0 0 14.3 4c-2.2 0-3.8 1.4-3.8 3.9v2.6H8v3h2.5V21z" />,
    instagram: (
      <g fill="none" stroke="#fff" strokeWidth="2.2">
        <rect x="4" y="4" width="16" height="16" rx="5" />
        <circle cx="12" cy="12" r="3.6" />
      </g>
    ),
    x: <path fill="#fff" d="M5 4h4l3.4 4.6L16.5 4H19l-5.4 6.3L19.5 20h-4l-3.7-5-4.3 5H5l6.6-7.4z" />,
    web: (
      <g fill="none" stroke="#fff" strokeWidth="2">
        <circle cx="12" cy="12" r="8" />
        <path d="M4 12h16M12 4c3 3 3 13 0 16M12 4c-3 3-3 13 0 16" />
      </g>
    ),
  }[p];
  return (
    <span className={clsx("grid shrink-0 place-items-center", className)} style={{ width: size, height: size, borderRadius: Math.round(size * 0.28), background: MARK_BG[p] }} aria-hidden>
      <svg viewBox="0 0 24 24" width={Math.round(size * 0.7)} height={Math.round(size * 0.7)}>
        {glyph}
      </svg>
    </span>
  );
}

/* ---------- time ---------- */

export function ago(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 6e4);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d === 1) return "yesterday";
  if (d < 30) return `${d} days ago`;
  return new Date(iso).toLocaleDateString();
}

/* ---------- thumbnail ---------- */

function Thumb({ m, src, vertical, loading }: { m: ReturnType<typeof parseMedia>; src: string | null; vertical: boolean; loading: boolean }) {
  const [broken, setBroken] = useState(false);
  return (
    <span
      className={clsx(
        "relative block shrink-0 overflow-hidden rounded-[10px] bg-fg/[0.06]",
        vertical ? "aspect-[9/16] w-[62px] md:aspect-video md:w-full" : "aspect-video w-[136px] md:w-full",
        loading && "animate-pulse",
      )}
    >
      {src && !broken ? (
        <img src={src} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} className="absolute inset-0 h-full w-full object-cover" draggable={false} />
      ) : (
        <span className="absolute inset-0 grid place-items-center" style={{ background: `color-mix(in srgb, ${m.platform === "instagram" ? "#e1306c" : MARK_BG[m.platform]} 14%, transparent)` }}>
          {!loading && <PlatformMark p={m.platform} size={26} className="opacity-80" />}
        </span>
      )}
      <PlatformMark p={m.platform} size={18} className="absolute bottom-1.5 left-1.5 shadow" />
    </span>
  );
}

/* ---------- row: tap = play, hold = menu, swipe left = watched, swipe right = delete ---------- */

const SWIPE = 90;

export function MediaRow({
  item,
  flash,
  onPlay,
  onMenu,
  onToggle,
  onDelete,
}: {
  item: SavedMedia;
  flash?: boolean;
  onPlay: () => void;
  onMenu: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const [ref, seen] = useInView<HTMLLIElement>();
  const { data: meta } = useMediaMeta(item, seen);
  const p = parseMedia(item.url);
  const pending = item.id.startsWith("tmp-") || (seen && !meta);
  const title = meta?.title || (pending ? "" : fallbackTitle(p));
  const thumb = meta?.thumb ?? p.thumb;
  const [dx, setDx] = useState(0);
  const g = useRef<{ x: number; y: number; horiz: boolean | null; moved: boolean; hold: ReturnType<typeof setTimeout> | null; touch: boolean } | null>(null);
  const suppressClick = useRef(false);

  const end = () => {
    const s = g.current;
    g.current = null;
    if (!s) return;
    if (s.hold) clearTimeout(s.hold);
    if (s.horiz && dx < -SWIPE) {
      setDx(-600);
      setTimeout(() => {
        onToggle();
        setDx(0);
      }, 170);
    } else if (s.horiz && dx > SWIPE) {
      setDx(600);
      setTimeout(() => {
        onDelete();
        setDx(0);
      }, 170);
    } else setDx(0);
    if (s.moved) suppressClick.current = true;
  };

  return (
    <li ref={ref} className="group relative overflow-hidden border-b border-line md:border-0">
      {/* what a swipe will do, revealed under the row */}
      {dx !== 0 && (
        <div className={clsx("absolute inset-0 flex items-center px-6 text-[14px] font-semibold text-white", dx < 0 ? "justify-end bg-emerald-600" : "justify-start bg-danger")}>
          {dx < 0 ? (item.watched ? "↺ To watch" : "✓ Watched") : "Delete"}
        </div>
      )}
      <div
        role="button"
        tabIndex={0}
        aria-label={`Play ${title || p.host}`}
        onClick={() => {
          if (suppressClick.current) return void (suppressClick.current = false);
          onPlay();
        }}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onPlay())}
        onContextMenu={(e) => {
          e.preventDefault();
          onMenu();
        }}
        onPointerDown={(e) => {
          const touch = e.pointerType !== "mouse";
          g.current = {
            x: e.clientX,
            y: e.clientY,
            horiz: null,
            moved: false,
            touch,
            hold: touch
              ? setTimeout(() => {
                  if (g.current && !g.current.moved) {
                    g.current = null;
                    suppressClick.current = true;
                    navigator.vibrate?.(10);
                    onMenu();
                  }
                }, 480)
              : null,
          };
        }}
        onPointerMove={(e) => {
          const s = g.current;
          if (!s || !s.touch) return;
          const mx = e.clientX - s.x;
          const my = e.clientY - s.y;
          if (!s.moved && Math.hypot(mx, my) > 8) {
            s.moved = true;
            if (s.hold) clearTimeout(s.hold);
            s.horiz = Math.abs(mx) > Math.abs(my) * 1.2;
          }
          if (s.horiz) setDx(mx);
        }}
        onPointerUp={end}
        onPointerCancel={() => {
          if (g.current?.hold) clearTimeout(g.current.hold);
          g.current = null;
          setDx(0);
        }}
        style={{ transform: dx ? `translateX(${dx}px)` : undefined, transition: g.current ? "none" : "transform .2s cubic-bezier(.2,.8,.2,1)", touchAction: "pan-y" }}
        className={clsx(
          "relative flex cursor-pointer select-none gap-3 bg-pane-solid px-3 py-2.5 outline-none [-webkit-touch-callout:none] focus-visible:bg-fg/[0.04]",
          "md:flex-col md:gap-2 md:rounded-[14px] md:p-2 md:hover:bg-fg/[0.04]",
          flash && "animate-[stash-flash_1.3s_ease]",
        )}
      >
        <Thumb m={p} src={thumb} vertical={p.kind === "short"} loading={pending && !thumb} />
        <span className="min-w-0 flex-1 md:px-0.5">
          {title ? (
            <span className="line-clamp-2 text-[14.5px] font-semibold leading-snug tracking-[-0.01em]">{title}</span>
          ) : (
            <span className="block space-y-1.5 pt-1">
              <span className="block h-3 w-11/12 animate-pulse rounded bg-fg/[0.08]" />
              <span className="block h-3 w-7/12 animate-pulse rounded bg-fg/[0.08]" />
            </span>
          )}
          <span className="mt-1 block truncate text-[12.5px] text-muted">
            {[meta?.author || PLATFORM_NAME[p.platform], ago(item.createdAt)].join(" · ")}
          </span>
        </span>
        {/* mouse: quick actions on hover (phones swipe instead) */}
        <span className="absolute right-2 top-2 hidden gap-1 group-hover:flex md:right-3 md:top-3 [@media(pointer:coarse)]:!hidden">
          <button
            onClick={(e) => (e.stopPropagation(), onToggle())}
            title={item.watched ? "Move to To watch" : "Mark as watched"}
            className="press grid h-8 w-8 place-items-center rounded-full bg-black/60 text-white backdrop-blur hover:bg-black/80"
          >
            {item.watched ? <RotateCcw size={15} /> : <Check size={16} strokeWidth={2.5} />}
          </button>
          <button
            onClick={(e) => (e.stopPropagation(), onDelete())}
            title="Delete"
            className="press grid h-8 w-8 place-items-center rounded-full bg-black/60 text-white backdrop-blur hover:bg-danger"
          >
            <Trash2 size={15} />
          </button>
        </span>
      </div>
    </li>
  );
}

/* ---------- bottom action sheet (long-press menu) ---------- */

export function ActionSheet({
  item,
  onClose,
  onPlay,
  onToggle,
  onCopy,
  onDelete,
}: {
  item: SavedMedia | null;
  onClose: () => void;
  onPlay: () => void;
  onToggle: () => void;
  onCopy: () => void;
  onDelete: () => void;
}) {
  useEffect(() => {
    if (!item) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [item, onClose]);
  if (!item) return null;
  const p = parseMedia(item.url);
  const row = "flex w-full items-center gap-3 px-5 py-3.5 text-left text-[16px] active:bg-fg/[0.06] hover:bg-fg/[0.04]";
  const act = (fn: () => void) => () => {
    onClose();
    fn();
  };
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true">
      <div className="animate-fade absolute inset-0 bg-black/35" onClick={onClose} />
      <div className="animate-pop relative w-full max-w-sm space-y-2 p-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
        <div className="overflow-hidden rounded-[18px] bg-pane-solid shadow-xl">
          <p className="truncate border-b border-line px-5 py-3 text-center text-[13px] text-muted">{p.host}</p>
          <button className={row} onClick={act(onPlay)}><Play size={18} /> Play</button>
          <button className={row} onClick={act(onToggle)}>{item.watched ? <RotateCcw size={18} /> : <Check size={18} />} {item.watched ? "Move to To watch" : "Mark as watched"}</button>
          <a className={row} href={item.url} target="_blank" rel="noopener noreferrer" onClick={onClose}><ExternalLink size={18} /> Open in {PLATFORM_NAME[p.platform] === "Web" ? "browser" : PLATFORM_NAME[p.platform]}</a>
          <button className={row} onClick={act(onCopy)}><Copy size={18} /> Copy link</button>
          <button className={clsx(row, "text-danger")} onClick={act(onDelete)}><Trash2 size={18} /> Delete</button>
        </div>
        <button onClick={onClose} className="w-full rounded-[18px] bg-pane-solid py-3.5 text-[16px] font-semibold shadow-xl active:bg-fg/[0.06]">Cancel</button>
      </div>
    </div>,
    document.body,
  );
}

/* ---------- player sheet ---------- */

export function Player({
  item,
  next,
  onClose,
  onWatched,
  onNext,
}: {
  item: SavedMedia;
  next: SavedMedia | null;
  onClose: () => void;
  onWatched: () => void;
  onNext: () => void;
}) {
  const p = parseMedia(item.url);
  const { data: meta } = useMediaMeta(item, true);
  const { data: nextMeta } = useMediaMeta(next ?? { id: "tmp-none", url: "", watched: false, createdAt: "" }, !!next);
  const title = meta?.title || fallbackTitle(p);
  const [drag, setDrag] = useState(0);
  const start = useRef<number | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // The phone's Back button closes the player instead of leaving the page.
  useEffect(() => {
    const ours = (window.history.state as { stashPlayer?: boolean } | null)?.stashPlayer;
    if (!ours) window.history.pushState({ ...window.history.state, stashPlayer: true }, "");
    const onPop = () => closeRef.current();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    window.addEventListener("popstate", onPop);
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, []);

  const vertical = p.kind === "short";
  return createPortal(
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={title}>
      <div className="animate-fade absolute inset-0 bg-black/40" onClick={onClose} />
      <div
        style={{ transform: drag ? `translateY(${drag}px)` : undefined, transition: start.current === null ? "transform .25s ease" : "none" }}
        className="animate-sheet-up absolute inset-x-0 bottom-0 top-0 flex flex-col bg-pane-solid sm:inset-x-auto sm:left-1/2 sm:top-[4vh] sm:bottom-[4vh] sm:w-[min(92vw,880px)] sm:-translate-x-1/2 sm:rounded-[22px] sm:shadow-2xl"
      >
        {/* drag this bar down to close */}
        <div
          className="relative flex shrink-0 touch-none items-center justify-between px-2 pb-1 pt-[max(0.5rem,env(safe-area-inset-top))]"
          onPointerDown={(e) => {
            start.current = e.clientY;
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => start.current !== null && setDrag(Math.max(0, e.clientY - start.current))}
          onPointerUp={() => {
            const d = drag;
            start.current = null;
            setDrag(0);
            if (d > 110) onClose();
          }}
        >
          <span className="absolute left-1/2 top-[max(0.35rem,calc(env(safe-area-inset-top)-0.25rem))] h-1 w-10 -translate-x-1/2 rounded-full bg-fg/15 sm:hidden" />
          <button onClick={onClose} aria-label="Close" className="press grid h-11 w-11 place-items-center rounded-full hover:bg-fg/[0.06]">
            <ChevronDown size={22} />
          </button>
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="press flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-semibold hover:bg-fg/[0.06]"
          >
            <ExternalLink size={15} /> Open in {p.platform === "web" ? "browser" : PLATFORM_NAME[p.platform]}
          </a>
        </div>

        <div className={clsx("flex shrink-0 justify-center px-3", vertical && "min-h-0 flex-1")}>
          {p.embed ? (
            <div className={clsx("overflow-hidden rounded-[14px] bg-black", vertical ? "aspect-[9/16] h-full max-h-[72dvh]" : "aspect-video w-full")}>
              <iframe
                key={item.id}
                src={p.embed}
                title={title}
                className="h-full w-full"
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"
              />
            </div>
          ) : (
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className={clsx("relative grid place-items-center overflow-hidden rounded-[14px] bg-fg/[0.06]", vertical ? "aspect-[9/16] h-full max-h-[60dvh]" : "aspect-video w-full")}
            >
              {meta?.thumb && (
                <img src={meta.thumb} alt="" className="absolute inset-0 h-full w-full object-cover opacity-70" />
              )}
              <span className="relative grid justify-items-center gap-2 rounded-2xl bg-black/55 px-5 py-4 text-center text-[13.5px] font-medium text-white backdrop-blur">
                <PlatformMark p={p.platform} size={34} />
                Opens in {p.platform === "web" ? "your browser" : PLATFORM_NAME[p.platform]}
                <span className="text-[12px] font-normal opacity-75">{PLATFORM_NAME[p.platform]} can&apos;t play inside Stash</span>
              </span>
            </a>
          )}
        </div>

        <div className={clsx("scroll-thin overflow-y-auto px-4 pt-3", !vertical && "flex-1")}>
          <h2 className="text-[18px] font-semibold leading-snug tracking-[-0.02em]">{title}</h2>
          <p className="mt-1 text-[13.5px] text-muted">
            {meta?.author || PLATFORM_NAME[p.platform]} · saved {ago(item.createdAt)}
          </p>
          {next && (
            <p className="mt-3 truncate text-[12.5px] text-faint">Up next: {nextMeta?.title || fallbackTitle(parseMedia(next.url))}</p>
          )}
        </div>

        <div className="grid shrink-0 grid-cols-[1fr_auto] gap-2 border-t border-line px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5">
          <button onClick={onWatched} className="press flex h-12 items-center justify-center gap-2 rounded-[14px] bg-accent text-[15px] font-semibold text-on-accent">
            {item.watched ? <><RotateCcw size={17} /> Move to To watch</> : <><Check size={18} strokeWidth={2.5} /> Watched</>}
          </button>
          <button
            onClick={onNext}
            disabled={!next}
            className="press flex h-12 items-center justify-center gap-1 rounded-[14px] bg-fg/[0.07] px-5 text-[15px] font-semibold disabled:opacity-40"
          >
            Next ›
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
