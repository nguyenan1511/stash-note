"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { ClipboardPaste, MonitorPlay } from "lucide-react";
import { PageFrame } from "@/components/page-frame";
import { useToast } from "@/components/ui/toast";
import { ActionSheet, MediaRow, PlatformMark, Player } from "@/components/media/media-ui";
import { useMediaActions, useMediaCounts, useMediaList } from "@/components/media/use-media";
import { extractUrls, parseMedia, PLATFORM_NAME, PLATFORMS, type Platform, type SavedMedia } from "@/lib/media";

type Tab = "todo" | "done";

export default function WatchLaterPage() {
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("todo");
  const [platform, setPlatform] = useState<Platform | "all">("all");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState<string | null>(null);
  const [menu, setMenu] = useState<SavedMedia | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const todo = useMediaList(false);
  const done = useMediaList(true);
  const { data: counts } = useMediaCounts();
  const { save, setWatched, remove, restore } = useMediaActions(todo, done);
  const list = tab === "todo" ? todo : done;

  const shown = useMemo(() => (platform === "all" ? list.items : list.items.filter((m) => parseMedia(m.url).platform === platform)), [list.items, platform]);
  const platformsHere = useMemo(() => PLATFORMS.filter((p) => list.items.some((m) => parseMedia(m.url).platform === p)), [list.items]);
  useEffect(() => {
    if (platform !== "all" && !platformsHere.includes(platform)) setPlatform("all");
  }, [platform, platformsHere]);

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 1400);
    return () => clearTimeout(t);
  }, [flash]);

  const toTop = useCallback((smooth: boolean) => {
    const behavior = smooth ? "smooth" : "auto";
    if (window.matchMedia("(min-width: 768px)").matches) listRef.current?.scrollTo({ top: 0, behavior });
    else window.scrollTo({ top: 0, behavior });
  }, []);
  // How tall the phone's app header is, so the tab bar sticks right under it.
  useEffect(() => {
    const h = document.querySelector<HTMLElement>("header.glass.sticky");
    if (!h) return;
    const set = () => document.documentElement.style.setProperty("--app-header", `${h.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(h);
    return () => ro.disconnect();
  }, []);

  const doSave = useCallback(
    async (raw: string) => {
      const urls = extractUrls(raw).slice(0, 50);
      if (!urls.length) {
        toast("That doesn't look like a link", "error");
        return false;
      }
      setTab("todo");
      setPlatform("all");
      toTop(true);
      setBusy(true);
      try {
        const r = await save(urls);
        const fresh = r.items.length - r.duplicates.length;
        toast(
          r.duplicates.length && !fresh
            ? "Already saved — moved to the top"
            : `Saved${r.items.length > 1 ? ` ${fresh} link${fresh === 1 ? "" : "s"}` : ""}${r.duplicates.length ? ` · ${r.duplicates.length} already saved` : ""}`,
        );
        setFlash(r.items[0]?.id ?? null);
        return true;
      } catch (e) {
        toast((e as Error).message, "error");
        return false;
      } finally {
        setBusy(false);
      }
    },
    [save, toast, toTop],
  );

  const pasteFromClipboard = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t.trim()) {
        if (await doSave(t)) setText("");
        return;
      }
    } catch {}
    inputRef.current?.focus();
    toast("Long-press the box and tap Paste");
  };

  const toggle = (m: SavedMedia) => {
    void setWatched(m, !m.watched);
    toast(m.watched ? "Moved to To watch" : "Marked as watched", "ok", { label: "Undo", onClick: () => void setWatched({ ...m, watched: !m.watched }, m.watched) });
  };
  const del = (m: SavedMedia) => {
    void remove(m);
    toast("Deleted", "ok", { label: "Undo", onClick: () => void restore(m) });
  };
  const copy = async (m: SavedMedia) => {
    try {
      await navigator.clipboard.writeText(m.url);
      toast("Link copied");
    } catch {
      toast("Couldn't copy", "error");
    }
  };

  // The player walks the To-watch queue in the order shown.
  const current = playing ? [...todo.items, ...done.items].find((m) => m.id === playing) ?? null : null;
  const queue = (current?.watched ? done.items : todo.items).filter((m) => !m.id.startsWith("tmp-") && (platform === "all" || parseMedia(m.url).platform === platform));
  const at = current ? queue.findIndex((m) => m.id === current.id) : -1;
  const next = current ? (at >= 0 ? queue[at + 1] : queue[0]) ?? null : null;
  const closing = useRef(false);
  const closePlayer = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    setPlaying(null);
    if ((window.history.state as { stashPlayer?: boolean } | null)?.stashPlayer) window.history.back();
    setTimeout(() => (closing.current = false), 50);
  }, []);

  const n = counts ?? { todo: todo.items.length, done: done.items.length };

  return (
    <PageFrame
      icon={<MonitorPlay size={16} />}
      title="Watch later"
      subtitle={`${n.todo} to watch${n.done ? ` · ${n.done} watched` : ""}`}
      toolbar={
        <form
          className="flex w-full min-w-0 items-center gap-2 md:max-w-xl"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!text.trim()) return void pasteFromClipboard();
            if (await doSave(text)) setText("");
          }}
        >
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onPaste={async (e) => {
              // Pasting a link saves it straight away.
              const t = e.clipboardData.getData("text");
              if (!extractUrls(t).length) return;
              e.preventDefault();
              if (await doSave(t)) {
                setText("");
                inputRef.current?.blur();
              } else setText(t);
            }}
            inputMode="url"
            enterKeyHint="go"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="Paste a link — it saves instantly"
            aria-label="Link to save"
            className="h-11 min-w-0 flex-1 rounded-[11px] border border-line bg-panel px-3 text-[16px] outline-none placeholder:text-faint focus:border-accent md:h-9 md:text-[14px]"
          />
          <button
            type="submit"
            disabled={busy}
            className="press flex h-11 shrink-0 items-center gap-1.5 rounded-[11px] bg-accent px-4 text-[14.5px] font-semibold text-on-accent disabled:opacity-60 md:h-9 md:text-[13.5px]"
          >
            <ClipboardPaste size={16} /> {text.trim() ? "Save" : "Paste"}
          </button>
        </form>
      }
      // Phones scroll the whole page (the tab bar sticks under the app header); larger screens scroll inside the panel.
      panelClassName="!p-0 flex flex-col max-md:!overflow-visible"
    >
      <div className="sticky top-[var(--app-header,0px)] z-[3] shrink-0 rounded-t-[16px] border-b border-line bg-pane-solid/95 backdrop-blur md:top-0">
        <div className="flex gap-1 px-3 pt-2.5 md:px-4">
          <div className="flex w-full rounded-full bg-fg/[0.06] p-0.5 text-[13.5px] font-semibold md:w-auto">
            {([
              ["todo", "To watch", n.todo],
              ["done", "Watched", n.done],
            ] as const).map(([id, label, c]) => (
              <button
                key={id}
                onClick={() => {
                  setTab(id);
                  setPlatform("all");
                  toTop(false);
                }}
                className={clsx("press flex h-8 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 md:flex-none", tab === id ? "bg-pane-solid text-fg shadow-sm" : "text-muted")}
              >
                {label} <span className="text-[12px] font-medium text-faint tabular-nums">{c}</span>
              </button>
            ))}
          </div>
        </div>
        {platformsHere.length > 1 && (
          <div className="flex gap-1.5 overflow-x-auto px-3 py-2 [scrollbar-width:none] md:px-4 [&::-webkit-scrollbar]:hidden">
            {(["all", ...platformsHere] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPlatform(p)}
                className={clsx(
                  "press flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium",
                  platform === p ? "border-accent bg-accent text-on-accent" : "border-line text-muted",
                )}
              >
                {p !== "all" && <PlatformMark p={p} size={15} />}
                {p === "all" ? "All" : PLATFORM_NAME[p]}
              </button>
            ))}
          </div>
        )}
        {platformsHere.length <= 1 && <div className="h-2.5" />}
      </div>

      <div ref={listRef} className="scroll-thin md:min-h-0 md:flex-1 md:overflow-y-auto md:overscroll-contain md:p-3">
        {list.loading ? (
          <ul>
            {[0, 1, 2, 3, 4].map((i) => (
              <li key={i} className="flex gap-3 border-b border-line px-3 py-2.5">
                <span className="aspect-video w-[136px] animate-pulse rounded-[10px] bg-fg/[0.06]" />
                <span className="flex-1 space-y-2 pt-1">
                  <span className="block h-3 w-11/12 animate-pulse rounded bg-fg/[0.06]" />
                  <span className="block h-3 w-1/2 animate-pulse rounded bg-fg/[0.06]" />
                </span>
              </li>
            ))}
          </ul>
        ) : shown.length === 0 ? (
          <div className="grid place-items-center px-6 py-16 text-center">
            <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-accent-soft"><MonitorPlay size={24} /></div>
            <h3 className="text-[18px] font-semibold tracking-[-0.02em]">{tab === "todo" ? (n.done ? "All caught up" : "Save videos to watch later") : "Nothing watched yet"}</h3>
            <p className="mt-1 max-w-xs text-[14px] text-muted">
              {tab === "todo" ? (
                <>In YouTube, TikTok or Facebook tap <b className="text-fg">Share → Copy link</b>, then tap <b className="text-fg">Paste</b> above.</>
              ) : (
                "Swipe a video left, or tap ✓ Watched in the player, when you've seen it."
              )}
            </p>
          </div>
        ) : (
          <>
            <ul className="md:grid md:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] md:gap-2">
              {shown.map((m) => (
                <MediaRow
                  key={m.id}
                  item={m}
                  flash={m.id === flash}
                  onPlay={() => !m.id.startsWith("tmp-") && setPlaying(m.id)}
                  onMenu={() => !m.id.startsWith("tmp-") && setMenu(m)}
                  onToggle={() => toggle(m)}
                  onDelete={() => del(m)}
                />
              ))}
            </ul>
            {list.more && (
              <div className="flex justify-center p-4">
                <button onClick={() => list.setSize(list.size + 1)} disabled={list.isValidating} className="press h-10 rounded-full bg-fg/[0.06] px-5 text-[13.5px] font-medium text-muted">
                  {list.isValidating ? "Loading…" : "Load more"}
                </button>
              </div>
            )}
            <p className="px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4 text-center text-[12px] text-faint md:hidden">
              Swipe left: {tab === "todo" ? "watched" : "back to To watch"} · Swipe right: delete · Hold: more
            </p>
          </>
        )}
      </div>

      <ActionSheet
        item={menu}
        onClose={() => setMenu(null)}
        onPlay={() => menu && setPlaying(menu.id)}
        onToggle={() => menu && toggle(menu)}
        onCopy={() => menu && copy(menu)}
        onDelete={() => menu && del(menu)}
      />
      {current && (
        <Player
          item={current}
          next={next}
          onClose={closePlayer}
          onWatched={() => {
            toggle(current);
            closePlayer();
          }}
          onNext={() => {
            if (!next) return;
            if (!current.watched) void setWatched(current, true);
            setPlaying(next.id);
          }}
        />
      )}
    </PageFrame>
  );
}
