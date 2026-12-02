"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import useSWR from "swr";
import clsx from "clsx";
import { FolderKanban, KeyRound, LogOut, Menu, Moon, Plus, Search, Settings, Sun, X, Lock, Pin, Users } from "lucide-react";
import { api, type Project, type SharedNote } from "@/lib/api";
import { useVault } from "./vault-context";
import { CommandPalette } from "./command-palette";
import { ProjectDialog } from "./project-dialog";
import { ProjectIcon } from "./project-icon";

export function Shell({ username, children }: { username: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => setDrawer(false), [pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const sidebar = (
    <Sidebar username={username} onSearch={() => setPalette(true)} onNewProject={() => setCreating(true)} />
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="sticky top-0 hidden h-dvh p-2.5 pr-0 lg:block">
        <div className="glass h-full overflow-hidden rounded-[18px]">{sidebar}</div>
      </aside>

      {/* Mobile top bar */}
      <header className="glass sticky top-0 z-30 flex items-center gap-2 !border-x-0 !border-t-0 px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] lg:hidden">
        <button onClick={() => setDrawer(true)} className="press grid h-11 w-11 place-items-center rounded-full hover:bg-fg/[0.06]" aria-label="Menu">
          <Menu size={20} />
        </button>
        <Link href="/projects" className="flex items-center gap-2 text-[17px] font-semibold tracking-[-0.02em]">
          <img src="/icon.svg" alt="" className="h-6 w-6 dark:invert" /> Stash
        </Link>
        <button
          onClick={() => setPalette(true)}
          className="press ml-auto grid h-11 w-11 place-items-center rounded-full hover:bg-fg/[0.06]"
          aria-label="Search"
        >
          <Search size={19} />
        </button>
      </header>

      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="animate-fade absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={() => setDrawer(false)} />
          <div className="glass-strong animate-pop absolute inset-y-2 left-2 w-[85%] max-w-[300px] overflow-hidden rounded-[22px] pt-[env(safe-area-inset-top)]">
            <button
              onClick={() => setDrawer(false)}
              className="press absolute right-3 top-[max(1rem,env(safe-area-inset-top))] grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-fg/[0.06]"
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
            {sidebar}
          </div>
        </div>
      )}

      <main className="min-w-0 pb-[env(safe-area-inset-bottom)]">{children}</main>

      <CommandPalette open={palette} onClose={() => setPalette(false)} />
      <ProjectDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

function Sidebar({ username, onSearch, onNewProject }: { username: string; onSearch: () => void; onNewProject: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { key, lock } = useVault();
  const { data: projects } = useSWR<Project[]>("/api/projects");
  const { data: shared } = useSWR<SharedNote[]>("/api/shared");
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {}
  };

  const logout = async () => {
    lock();
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
    router.refresh();
  };

  const nav = (href: string, label: string, Icon: typeof FolderKanban, extra?: React.ReactNode) => {
    const active = href === "/projects" ? pathname === href : pathname.startsWith(href);
    return (
      <Link
        href={href}
        className={clsx(
          "press flex h-9 items-center gap-2.5 rounded-[10px] px-2.5 text-[14px] transition",
          active ? "bg-accent-soft font-semibold text-fg" : "text-muted hover:bg-fg/[0.05] hover:text-fg",
        )}
      >
        <Icon size={16} />
        {label}
        {extra}
      </Link>
    );
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-4 pb-3 pt-4 text-[17px] font-semibold tracking-[-0.02em]">
        <img src="/icon.svg" alt="" className="h-6 w-6 dark:invert" /> Stash
      </div>

      <div className="px-2.5">
        <button
          onClick={onSearch}
          className="press flex h-9 w-full items-center gap-2 rounded-full border border-line bg-panel px-3 text-[13px] text-faint transition hover:text-muted"
        >
          <Search size={14} /> Search everything
          <kbd className="ml-auto hidden rounded-md bg-fg/[0.06] px-1.5 py-0.5 font-sans text-[11px] sm:block">⌘K</kbd>
        </button>
      </div>

      <nav className="mt-3 space-y-0.5 px-2.5">
        {nav("/projects", "All projects", FolderKanban)}
        {nav("/vault", "Password vault", KeyRound, key ? undefined : <Lock size={12} className="ml-auto text-faint" />)}
        {nav("/shared", "Shared with me", Users, shared?.length ? <span className="ml-auto text-[12px] font-normal tabular-nums text-faint">{shared.length}</span> : undefined)}
      </nav>

      <div className="mt-5 flex items-center justify-between px-4 text-[12px] font-semibold text-faint">
        Projects
        <button onClick={onNewProject} className="press grid h-7 w-7 place-items-center rounded-full hover:bg-fg/[0.06] hover:text-fg" aria-label="New project">
          <Plus size={15} />
        </button>
      </div>
      <div className="scroll-thin mt-1 flex-1 space-y-0.5 overflow-y-auto px-2.5 pb-3">
        {projects?.map((p) => {
          const active = pathname === `/projects/${p.id}`;
          const count = (p._count?.items ?? 0) + (p._count?.vaultItems ?? 0);
          return (
            <Link
              key={p.id}
              href={`/projects/${p.id}`}
              className={clsx(
                "press group flex h-9 items-center gap-2.5 rounded-[10px] px-2.5 text-[14px] transition",
                active ? "bg-accent-soft font-semibold text-fg" : "text-muted hover:bg-fg/[0.05] hover:text-fg",
              )}
            >
              <ProjectIcon value={p.icon} size={15} className="shrink-0" />
              <span className="truncate">{p.name}</span>
              {p.pinned && <Pin size={11} className="shrink-0 text-faint" />}
              <span className="ml-auto shrink-0 text-[12px] font-normal tabular-nums text-faint">{count}</span>
            </Link>
          );
        })}
        {projects?.length === 0 && <p className="px-2.5 py-2 text-[13px] text-faint">No projects yet</p>}
      </div>

      <div className="border-t border-line p-2.5">
        {nav("/settings", "Settings", Settings)}
        <div className="mt-1.5 flex items-center gap-2 px-1">
          <div className="grid h-8 w-8 place-items-center rounded-full bg-fg text-[13px] font-semibold uppercase text-bg">{username[0]}</div>
          <span className="truncate text-[13px] font-medium">{username}</span>
          <button onClick={toggleTheme} className="press ml-auto grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-fg/[0.06] hover:text-fg" aria-label="Toggle theme">
            {dark ? <Sun size={15} /> : <Moon size={15} />}
          </button>
          <button onClick={logout} className="press grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-fg/[0.06] hover:text-danger" aria-label="Sign out">
            <LogOut size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}
