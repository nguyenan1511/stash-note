"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

/** Light / dark switch for pages without the app shell (landing, sign-in). Same storage as the shell's toggle. */
export function ThemeToggle({ className = "", label = "Toggle dark mode" }: { className?: string; label?: string }) {
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);

  const toggle = () => {
    const next = !document.documentElement.classList.contains("dark");
    setDark(next);
    const root = document.documentElement;
    root.classList.add("theme-switching");
    root.classList.toggle("dark", next);
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theme-switching")));
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {}
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className={`press grid h-9 w-9 place-items-center rounded-full text-fg/70 hover:bg-fg/[0.06] hover:text-fg ${className}`}
    >
      {/* Before hydration the theme is unknown: keep the space, show the icon once it is. */}
      {dark === null ? <Moon size={17} className="opacity-0" /> : dark ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  );
}
