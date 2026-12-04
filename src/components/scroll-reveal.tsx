"use client";

import { useEffect } from "react";

// Landing page: each [data-reveal] element animates in the first time it scrolls into view.
// The hiding class is put on <html> by an inline script before first paint (no flash of content that then hides),
// and again here for client-side navigations. Targets are marked with reveal() from lib/reveal.ts. CSS in globals.css does the motion and has a safety net that
// shows everything after a few seconds, so nothing can stay hidden if this script never runs.

export function ScrollReveal() {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("reveal-on", "reveal-js");
    const els = document.querySelectorAll<HTMLElement>("[data-reveal]:not(.in)");
    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.12 },
    );
    els.forEach((el) => io.observe(el));
    return () => {
      io.disconnect();
      root.classList.remove("reveal-on", "reveal-js");
    };
  }, []);
  return null;
}
