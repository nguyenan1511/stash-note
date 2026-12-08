"use client";

import { Moon, Sun, Sunset } from "lucide-react";
import { nextTheme, setTheme, THEME_LABEL, useTheme, type Theme } from "@/lib/theme";

export const THEME_ICON: Record<Theme, typeof Sun> = { light: Sun, warm: Sunset, dark: Moon };

/** Cycles light → warm → dark. Used by pages without the app shell (landing, sign-in) and by the shell itself. */
export function ThemeToggle({ className = "", label = "Change theme", size = 17 }: { className?: string; label?: string; size?: number }) {
  const t = useTheme();
  const Icon = t ? THEME_ICON[t] : Moon;
  const title = t ? `${label} — ${THEME_LABEL[t]} → ${THEME_LABEL[nextTheme(t)]}` : label;
  return (
    <button
      type="button"
      onClick={() => t && setTheme(nextTheme(t))}
      aria-label={title}
      title={title}
      className={`press grid h-9 w-9 place-items-center rounded-full text-fg/70 hover:bg-fg/[0.06] hover:text-fg ${className}`}
    >
      {/* Before hydration the theme is unknown: keep the space, show the icon once it is. */}
      <Icon size={size} className={t ? "" : "opacity-0"} />
    </button>
  );
}
