"use client";

import { useEffect, useState } from "react";

/**
 * Three looks: light (white), warm (ivory paper with an orange accent — easier on the eyes than white) and dark.
 * Saved per device in localStorage "theme"; applied before paint by the script in app/layout.tsx.
 */
export type Theme = "light" | "warm" | "dark";
export const THEMES: Theme[] = ["light", "warm", "dark"];
export const THEME_LABEL: Record<Theme, string> = { light: "Light", warm: "Warm", dark: "Dark" };

const EVENT = "stash:theme";

export function currentTheme(): Theme {
  const c = document.documentElement.classList;
  return c.contains("dark") ? "dark" : c.contains("warm") ? "warm" : "light";
}

export function setTheme(t: Theme) {
  const root = document.documentElement;
  root.classList.add("theme-switching");
  root.classList.toggle("dark", t === "dark");
  root.classList.toggle("warm", t === "warm");
  // re-enable transitions after the new colours have painted
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theme-switching")));
  try {
    localStorage.setItem("theme", t);
  } catch {}
  window.dispatchEvent(new CustomEvent(EVENT, { detail: t }));
}

/** light → warm → dark → light */
export const nextTheme = (t: Theme): Theme => THEMES[(THEMES.indexOf(t) + 1) % THEMES.length];

/** The current theme (null before hydration), kept in sync across every toggle on the page. */
export function useTheme(): Theme | null {
  const [t, setT] = useState<Theme | null>(null);
  useEffect(() => {
    setT(currentTheme());
    const on = () => setT(currentTheme());
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return t;
}
