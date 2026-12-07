"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useToday } from "./tasks/use-tasks";
import { dueGroup, type Task } from "@/lib/tasks";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import useSWR, { useSWRConfig } from "swr";
import { projectKeys, warm } from "@/lib/nav";
import clsx from "clsx";
import { FolderKanban, KeyRound, ListTodo, LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, Plus, Search, Settings, Sun, X, Lock, Pin, SquareTerminal, Users, MonitorPlay } from "lucide-react";
import { toggleUiPref } from "@/lib/ui-prefs";
import { api, type Me, type Project, type SharedNote } from "@/lib/api";
import { isMac, matches, targetHref } from "@/lib/shortcuts";
import { useToast } from "./ui/toast";
import { useVault } from "./vault-context";
import { forgetContentKey, loadContentKey, useContentKey } from "@/lib/content-key";
import { migratePlainData } from "@/lib/e2e-migrate";
import { UnlockScreen } from "./unlock-screen";
import { CommandPalette } from "./command-palette";
import { ProjectDialog } from "./project-dialog";
import { ProjectIcon } from "./project-icon";
import { usePageTitle } from "./page-title";

export function Shell({ username, children }: { username: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const [drawer, setDrawer] = useState(false);
  const [palette, setPalette] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => setDrawer(false), [pathname]);
  useJumpShortcuts();
  usePageTitle();
  // End-to-end encryption: pick up this device's keys for the signed-in user; without them, ask for the password.
  const { data: me } = useSWR<Me>("/api/me", { refreshInterval: 0 });
  const keys = useContentKey();
  useEffect(() => {
    if (me?.id) void loadContentKey(me.id);
  }, [me?.id]);
  // once unlocked, encrypt anything still stored as plain text from before (a no-op when there is nothing)
  useEffect(() => {
    if (keys.status === "ready") migratePlainData().catch(() => {});
  }, [keys.status]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      }
      // ⌘\ sidebar ⇄ icon rail · ⌘⇧\ show / hide the note list
      if ((e.metaKey || e.ctrlKey) && (e.key === "\\" || e.code === "Backslash")) {
        e.preventDefault();
        toggleUiPref(e.shiftKey ? "nolist" : "rail");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (keys.status === "locked" && me) return <UnlockScreen username={username} />;

  const sidebar = (rail: boolean) => (
    <Sidebar username={username} rail={rail} onSearch={() => setPalette(true)} onNewProject={() => setCreating(true)} />
  );

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[260px_minmax(0,1fr)] lg:rail:grid-cols-[68px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh p-2.5 pr-0 lg:block">
        <div className="glass h-full overflow-hidden rounded-[18px]">{sidebar(true)}</div>
      </aside>

      {/* Mobile top bar */}
      <header className="glass glass-solid sticky top-0 z-30 flex items-center gap-2 !border-x-0 !border-t-0 px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] lg:hidden">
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
            {sidebar(false)}
          </div>
        </div>
      )}

      <main className="min-w-0 pb-[env(safe-area-inset-bottom)]">{children}</main>

      <CommandPalette open={palette} onClose={() => setPalette(false)} />
      <ProjectDialog open={creating} onClose={() => setCreating(false)} />
    </div>
  );
}

/** The user's own "jump to" shortcuts (Settings → Keyboard shortcuts). */
function useJumpShortcuts() {
  const router = useRouter();
  const toast = useToast();
  const { data: me } = useSWR<Me>("/api/me", { refreshInterval: 0 });
  const { data: projects } = useSWR<Project[]>("/api/projects");
  const state = useRef({ list: me?.shortcuts ?? [], projects });
  state.current = { list: me?.shortcuts ?? [], projects };

  // Get every shortcut's page (and its data) ready ahead of time, so pressing it shows the page at once.
  const { cache } = useSWRConfig();
  useEffect(() => {
    const list = me?.shortcuts ?? [];
    if (!list.length) return;
    const id = setTimeout(() => {
      for (const s of list) {
        const href = targetHref(s.target);
        if (!href.startsWith("/")) continue;
        router.prefetch(href);
        if (s.target.type === "project") warm(projectKeys(s.target.projectId), cache);
      }
    }, 1500);
    return () => clearTimeout(id);
  }, [me?.shortcuts, router, cache]);

  useEffect(() => {
    const mac = isMac();
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.isComposing || e.defaultPrevented) return;
      const { list, projects } = state.current;
      const hit = list.find((s) => matches(s.combo, e, mac));
      if (!hit) return;
      // not while a dialog is open (it may hold unsaved work, e.g. a sketch) or while recording a shortcut
      if (document.querySelector('[aria-modal="true"]') || (e.target as HTMLElement | null)?.closest?.("[data-shortcut-recorder]")) return;
      e.preventDefault();
      const t = hit.target;
      if (t.type === "project" && projects && !projects.some((p) => p.id === t.projectId)) {
        toast("That project no longer exists — update the shortcut in Settings", "error");
        return;
      }
      const href = targetHref(t);
      if (href.startsWith("/")) return router.push(href);
      const url = new URL(href);
      if (url.origin === location.origin) router.push(url.pathname + url.search + url.hash);
      else window.open(url.href, "_blank", "noopener,noreferrer");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, toast]);
}

/** `rail` = this instance may collapse to icons (desktop). The mobile drawer always shows labels. */
function Sidebar({ username, rail, onSearch, onNewProject }: { username: string; rail: boolean; onSearch: () => void; onNewProject: () => void }) {
  // classes that only apply while collapsed to the icon rail
  const r = (cls: string) => (rail ? cls : "");
  const pathname = usePathname();
  const router = useRouter();
  const { key, lock } = useVault();
  const { data: projects } = useSWR<Project[]>("/api/projects");
  const { data: shared } = useSWR<SharedNote[]>("/api/shared");
  const { data: sharedLists } = useSWR<unknown[]>("/api/shared/tasks");
  const { data: openTasks } = useSWR<Task[]>("/api/tasks");
  const { data: mediaCount } = useSWR<{ todo: number }>("/api/media/count");
  const { cache } = useSWRConfig();
  // While the browser is idle, load the pages you're most likely to open next: pinned projects first, then the rest
  // of the list (up to 12), plus the vault list. Hovering a project loads it straight away.
  useEffect(() => {
    if (!projects || !rail) return; // the desktop sidebar only, so it runs once
    const order = [...projects.filter((p) => p.pinned), ...projects.filter((p) => !p.pinned)].slice(0, 12);
    const queue = [["/api/vault"], ["/api/commands"], ...order.map((p) => projectKeys(p.id))];
    let cancelled = false;
    const idle = (fn: () => void) => ("requestIdleCallback" in window ? window.requestIdleCallback(fn, { timeout: 3000 }) : setTimeout(fn, 300));
    const step = () => {
      if (cancelled || !queue.length) return;
      warm(queue.shift()!, cache);
      setTimeout(() => idle(step), 250);
    };
    const t = setTimeout(() => idle(step), 2000);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [projects, rail, cache]);
  const sharedCount = (shared?.length ?? 0) + (sharedLists?.length ?? 0);
  const todayStr = useToday();
  const dueCount = useMemo(() => {
    const g = (openTasks ?? []).map((t) => dueGroup(t, todayStr));
    return { n: g.filter((x) => x === "overdue" || x === "today").length, overdue: g.includes("overdue") };
  }, [openTasks, todayStr]);
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    const root = document.documentElement;
    root.classList.add("theme-switching");
    root.classList.toggle("dark", next);
    // re-enable transitions after the new colours have painted
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theme-switching")));
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {}
  };

  const logout = async () => {
    lock();
    await forgetContentKey();
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
    router.refresh();
  };

  const nav = (href: string, label: string, Icon: typeof FolderKanban, extra?: React.ReactNode) => {
    const active = href === "/projects" ? pathname === href : pathname.startsWith(href);
    return (
      <Link
        href={href}
        prefetch
        title={label}
        className={clsx(
          "press flex h-9 items-center gap-2.5 rounded-[10px] px-2.5 text-[14px] transition",
          r("rail:justify-center rail:px-0"),
          active ? "bg-accent-soft font-semibold text-fg" : "text-muted hover:bg-fg/[0.05] hover:text-fg",
        )}
      >
        <Icon size={16} className="shrink-0" />
        <span className={clsx("truncate", r("rail:hidden"))}>{label}</span>
        {extra && <span className={clsx("ml-auto flex", r("rail:hidden"))}>{extra}</span>}
      </Link>
    );
  };

  return (
    <div className="flex h-full flex-col">
      <div className={clsx("flex items-center gap-2 px-4 pb-3 pt-4 text-[17px] font-semibold tracking-[-0.02em]", r("rail:flex-col rail:px-0 rail:pt-3.5"))}>
        <img src="/icon.svg" alt="" className="h-6 w-6 dark:invert" />
        <span className={r("rail:hidden")}>Stash</span>
        {rail && (
          <button
            onClick={() => toggleUiPref("rail")}
            className="press ml-auto grid h-8 w-8 place-items-center rounded-[8px] text-faint hover:bg-fg/[0.06] hover:text-fg rail:ml-0"
            title="Collapse / expand sidebar (⌘\\)"
            aria-label="Toggle sidebar"
          >
            <PanelLeftClose size={16} className="rail:hidden" />
            <PanelLeftOpen size={16} className="hidden rail:block" />
          </button>
        )}
      </div>

      <div className={clsx("px-2.5", r("rail:flex rail:justify-center"))}>
        <button
          onClick={onSearch}
          title="Search everything (⌘K)"
          className={clsx(
            "press flex h-9 w-full items-center gap-2 rounded-full border border-line bg-panel px-3 text-[13px] text-faint transition hover:text-muted",
            r("rail:w-9 rail:justify-center rail:px-0"),
          )}
        >
          <Search size={14} className="shrink-0" /> <span className={r("rail:hidden")}>Search everything</span>
          <kbd className={clsx("ml-auto hidden rounded-md bg-fg/[0.06] px-1.5 py-0.5 font-sans text-[11px] sm:block", r("rail:!hidden"))}>⌘K</kbd>
        </button>
      </div>

      <nav className="mt-3 space-y-0.5 px-2.5">
        {nav("/projects", "All projects", FolderKanban)}
        {nav("/vault", "Password vault", KeyRound, key ? undefined : <Lock size={12} className="ml-auto text-faint" />)}
        {nav(
          "/tasks",
          "Tasks",
          ListTodo,
          dueCount.n > 0 ? (
            <span title={dueCount.overdue ? "Overdue or due today" : "Due today"} className={clsx("ml-auto rounded-full px-1.5 text-[11px] font-semibold tabular-nums", dueCount.overdue ? "bg-danger text-white" : "bg-orange-500/15 text-orange-600 dark:text-orange-400")}>
              {dueCount.n}
            </span>
          ) : undefined,
        )}
        {nav("/watch", "Watch later", MonitorPlay, mediaCount?.todo ? <span className="ml-auto text-[12px] font-normal tabular-nums text-faint">{mediaCount.todo}</span> : undefined)}
        {nav("/commands", "Commands", SquareTerminal)}
        {nav("/shared", "Shared with me", Users, sharedCount ? <span className="ml-auto text-[12px] font-normal tabular-nums text-faint">{sharedCount}</span> : undefined)}
      </nav>

      <div className={clsx("mt-5 flex items-center justify-between px-4 text-[12px] font-semibold text-faint", r("rail:justify-center rail:border-t rail:border-line rail:px-0 rail:pt-2"))}>
        <span className={r("rail:hidden")}>Projects</span>
        <button title="New project" onClick={onNewProject} className="press grid h-7 w-7 place-items-center rounded-full hover:bg-fg/[0.06] hover:text-fg" aria-label="New project">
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
              prefetch
              onMouseEnter={() => warm(projectKeys(p.id), cache)}
              onFocus={() => warm(projectKeys(p.id), cache)}
              onTouchStart={() => warm(projectKeys(p.id), cache)}
              title={p.name}
              className={clsx(
                "press group flex h-9 items-center gap-2.5 rounded-[10px] px-2.5 text-[14px] transition",
                r("rail:justify-center rail:px-0"),
                active ? "bg-accent-soft font-semibold text-fg" : "text-muted hover:bg-fg/[0.05] hover:text-fg",
              )}
            >
              <ProjectIcon value={p.icon} color={p.color} size={15} className="shrink-0" />
              <span className={clsx("truncate", r("rail:hidden"))}>{p.name}</span>
              {p.pinned && <Pin size={11} className={clsx("shrink-0 text-faint", r("rail:hidden"))} />}
              <span className={clsx("ml-auto shrink-0 text-[12px] font-normal tabular-nums text-faint", r("rail:hidden"))}>{count}</span>
            </Link>
          );
        })}
        {projects?.length === 0 && <p className={clsx("px-2.5 py-2 text-[13px] text-faint", r("rail:hidden"))}>No projects yet</p>}
      </div>

      <div className={clsx("border-t border-line p-2.5", r("rail:px-2"))}>
        {nav("/settings", "Settings", Settings)}
        <div className={clsx("mt-1.5 flex items-center gap-2 px-1", r("rail:flex-col rail:gap-1 rail:px-0"))}>
          <div title={username} className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-fg text-[13px] font-semibold uppercase text-bg">{username[0]}</div>
          <span className={clsx("truncate text-[13px] font-medium", r("rail:hidden"))}>{username}</span>
          <button onClick={toggleTheme} title="Light / dark" className={clsx("press ml-auto grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-fg/[0.06] hover:text-fg", r("rail:ml-0"))} aria-label="Toggle theme">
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
