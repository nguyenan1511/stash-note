// Shared by the server-rendered landing page and the client observer (components/scroll-reveal.tsx).

/** Props for an element that animates in when scrolled into view: `up` (default), `left`, `right` or `scale`. */
export function reveal(kind: "up" | "left" | "right" | "scale" = "up", delay = 0) {
  return { "data-reveal": kind, style: { "--reveal-delay": `${delay}ms` } as React.CSSProperties };
}

/** Inline script: hide reveal targets before first paint, so they animate in instead of flashing. */
export const REVEAL_BOOT = `document.documentElement.classList.add('reveal-on')`;
