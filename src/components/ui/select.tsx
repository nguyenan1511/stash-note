"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { Check, ChevronDown } from "lucide-react";

export type SelectOption = { value: string; label: React.ReactNode; /** text for type-to-find; defaults to label when it is a string */ text?: string };

/**
 * Custom dropdown in place of the browser's <select>: a glass menu like the app's popovers.
 * Keyboard: ↑/↓ or Space/Enter open it; ↑/↓, Home/End and typing a letter move; Enter/Space pick; Esc/Tab close.
 * The menu is portalled to <body> with fixed positioning, so modals that scroll or use backdrop-filter can't clip it,
 * and it opens upwards when there's no room below.
 */
export function Select({
  value,
  onChange,
  options,
  size = "md",
  className,
  placeholder = "Select…",
  disabled,
  id,
  "aria-label": ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  size?: "sm" | "md";
  className?: string;
  placeholder?: string;
  disabled?: boolean;
  id?: string;
  "aria-label"?: string;
}) {
  const listId = useId();
  const btnRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number; maxH: number } | null>(null);
  const typed = useRef({ s: "", t: 0 });

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selected = options[selectedIndex];
  const textOf = (o: SelectOption) => (o.text ?? (typeof o.label === "string" ? o.label : o.value)).toLowerCase();

  const place = useCallback(() => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const gap = 6;
    const below = window.innerHeight - r.bottom - gap - 8;
    const above = r.top - gap - 8;
    const want = Math.min(options.length * 36 + 10, 320);
    const up = below < Math.min(want, 200) && above > below;
    setPos({
      left: Math.max(8, Math.min(r.left, window.innerWidth - Math.max(r.width, 180) - 8)),
      width: r.width,
      ...(up ? { bottom: window.innerHeight - r.top + gap } : { top: r.bottom + gap }),
      maxH: Math.max(120, Math.min(320, up ? above : below)),
    });
  }, [options.length]);

  const openList = (at = selectedIndex) => {
    if (disabled) return;
    setActive(Math.max(0, at));
    place();
    setOpen(true);
  };
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) btnRef.current?.focus();
  };
  const pick = (i: number) => {
    const o = options[i];
    if (o && o.value !== value) onChange(o.value);
    close();
  };

  // Focus the list when it opens; keep it next to the trigger while anything scrolls or resizes.
  useLayoutEffect(() => {
    if (!open) return;
    listRef.current?.focus({ preventScroll: true });
    const onMove = () => place();
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (listRef.current?.contains(t) || btnRef.current?.contains(t)) return;
      // Like a native <select>: a click outside only closes the menu; it doesn't also reach what's underneath
      // (e.g. a modal's backdrop, which would close the whole dialog).
      const swallow = (ev: MouseEvent) => {
        ev.preventDefault();
        ev.stopPropagation();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 400);
      close(false);
    };
    window.addEventListener("resize", onMove);
    window.addEventListener("scroll", onMove, true);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open, place]);

  // Keep the highlighted option in view.
  useEffect(() => {
    if (open) listRef.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const typeahead = (key: string) => {
    const now = Date.now();
    typed.current = { s: now - typed.current.t > 600 ? key : typed.current.s + key, t: now };
    const q = typed.current.s.toLowerCase();
    const base = Math.max(open ? active : selectedIndex, 0);
    // one letter again: move on to the next match; a longer word: refine from the current option
    const skip = q.length === 1 ? 1 : 0;
    for (let k = 0; k < options.length; k++) {
      const j = (base + skip + k) % options.length;
      if (textOf(options[j]).startsWith(q)) return j;
    }
    return -1;
  };

  const onTriggerKey = (e: React.KeyboardEvent) => {
    if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
      e.preventDefault();
      openList(e.key === "ArrowUp" && selectedIndex < 0 ? options.length - 1 : selectedIndex);
    } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const i = typeahead(e.key);
      if (i >= 0 && options[i].value !== value) onChange(options[i].value);
    }
  };

  const onListKey = (e: React.KeyboardEvent) => {
    const last = options.length - 1;
    const move = (i: number) => {
      e.preventDefault();
      setActive(Math.max(0, Math.min(last, i)));
    };
    if (e.key === "ArrowDown") move(active + 1);
    else if (e.key === "ArrowUp") move(active - 1);
    else if (e.key === "Home" || e.key === "PageUp") move(0);
    else if (e.key === "End" || e.key === "PageDown") move(last);
    else if (e.key === "Enter" || (e.key === " " && Date.now() - typed.current.t > 600)) {
      e.preventDefault();
      pick(active);
    } else if (e.key === "Escape") {
      // don't let a surrounding modal close too
      e.preventDefault();
      e.stopPropagation();
      e.nativeEvent.stopImmediatePropagation();
      close();
    } else if (e.key === "Tab") {
      close(false);
    } else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      const i = typeahead(e.key);
      if (i >= 0) setActive(i);
    }
  };

  return (
    <>
      <button
        ref={btnRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onTriggerKey}
        className={clsx(
          "group flex w-full items-center gap-2 border border-line bg-panel text-left outline-none transition hover:border-fg/25 focus-visible:border-accent focus-visible:ring-4 focus-visible:ring-accent/15 disabled:opacity-50",
          size === "sm" ? "h-9 rounded-[9px] pl-3 pr-2.5 text-[14px]" : "h-11 rounded-[11px] pl-3.5 pr-3 text-[16px] sm:text-[15px]",
          open && "border-accent ring-4 ring-accent/15",
          className,
        )}
      >
        <span className={clsx("min-w-0 flex-1 truncate", !selected && "text-faint")}>{selected ? selected.label : placeholder}</span>
        <ChevronDown size={size === "sm" ? 14 : 15} className={clsx("shrink-0 text-faint transition-transform duration-200", open && "rotate-180 text-fg")} />
      </button>

      {open &&
        pos &&
        createPortal(
          <div
            ref={listRef}
            id={listId}
            role="listbox"
            tabIndex={-1}
            aria-label={ariaLabel}
            aria-activedescendant={`${listId}-${active}`}
            onKeyDown={onListKey}
            style={{ left: pos.left, top: pos.top, bottom: pos.bottom, minWidth: Math.max(pos.width, 180), maxWidth: Math.max(pos.width, 320), maxHeight: pos.maxH }}
            className={clsx(
              "glass-strong fixed z-[70] overflow-y-auto overscroll-contain rounded-[12px] p-1 text-fg outline-none",
              pos.bottom !== undefined ? "origin-bottom" : "origin-top",
              "animate-pop",
            )}
          >
            {options.map((o, i) => {
              const isSel = o.value === value;
              return (
                <div
                  key={o.value}
                  id={`${listId}-${i}`}
                  data-i={i}
                  role="option"
                  aria-selected={isSel}
                  onPointerMove={() => active !== i && setActive(i)}
                  onClick={() => pick(i)}
                  className={clsx(
                    "flex cursor-default select-none items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-[14px]",
                    i === active ? "bg-accent text-on-accent" : isSel ? "font-medium" : "",
                  )}
                >
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  <Check size={14} strokeWidth={2.5} className={clsx("shrink-0", isSel ? "opacity-100" : "opacity-0")} />
                </div>
              );
            })}
          </div>,
          document.body,
        )}
    </>
  );
}
