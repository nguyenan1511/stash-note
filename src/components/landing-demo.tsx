"use client";

import { useEffect, useRef, useState } from "react";
import { Check, FileText, Link2, Lock, MonitorPlay, PenTool, Search, SquareCheck, SquareTerminal } from "lucide-react";

// A looping, video-like demo of the three things Stash is for: paste to save, ⌘K to find, keep the status.
// Drawn with HTML so it stays sharp, follows light/dark and speaks the page's language. Pauses when off screen,
// and shows a still frame to people who prefer reduced motion.

export type DemoCopy = { steps: [string, string, string]; paste: string; saved: string; copied: string; search: string; tasks: string; notes: string };

const SCENE_MS = 5200;
const TICK = 80;
const PASTED = "https://vercel.com/docs/deployments";
const QUERY = "deploy";

const NAV = [
  [FileText, "Notes"],
  [Link2, "Links"],
  [Lock, "Vault"],
  [SquareCheck, "Tasks"],
  [SquareTerminal, "Commands"],
  [PenTool, "Sketch"],
  [MonitorPlay, "Watch later"],
] as const;

const typed = (text: string, t: number, start: number, speed = 45) => text.slice(0, Math.max(0, Math.floor((t - start) / speed)));

function Card({ children, hot }: { children: React.ReactNode; hot?: boolean }) {
  return (
    <div className={`rounded-[12px] border px-4 py-3 transition-all duration-500 ${hot ? "border-fg/30 bg-fg/[0.07]" : "border-fg/[0.09] bg-fg/[0.03]"}`}>{children}</div>
  );
}

function SaveScene({ t, c }: { t: number; c: DemoCopy }) {
  const text = typed(PASTED, t, 500, 28);
  const done = t > 2000;
  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2 rounded-[11px] border border-fg/[0.12] bg-fg/[0.04] px-3 py-2 text-[13px]">
        <Link2 size={14} className="text-fg/50" />
        <span className={`truncate ${text && !done ? "" : "text-fg/40"}`}>{done ? c.paste : text || c.paste}</span>
        {!done && t > 500 && <span className="h-4 w-px animate-pulse bg-fg" />}
        <span className="ml-auto rounded-full bg-fg px-2.5 py-0.5 text-[11px] font-semibold text-bg">⌘V</span>
      </div>
      <div className={`grid transition-all duration-500 ${done ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
        <div className="overflow-hidden">
          <Card hot={t < 4200}>
            <div className="flex items-center gap-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] bg-fg text-bg">
                <Link2 size={14} />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13.5px] font-semibold">Deployments — Vercel Docs</span>
                <span className="block truncate text-[11.5px] text-fg/45">vercel.com/docs/deployments</span>
              </span>
              <span className="ml-auto flex shrink-0 items-center gap-1 rounded-full bg-fg/[0.08] px-2 py-0.5 text-[11px] font-medium">
                <Check size={11} strokeWidth={3} /> {c.saved}
              </span>
            </div>
          </Card>
        </div>
      </div>
      <Card>
        <p className="text-[13.5px] font-semibold">Launch checklist</p>
        <span className="mt-2 block h-1.5 w-11/12 rounded-full bg-fg/[0.12]" />
      </Card>
      <Card>
        <p className="flex items-center gap-1.5 text-[13.5px] font-semibold">
          <Lock size={12} /> Stripe API key
        </p>
        <p className="mt-1 font-mono text-[12px] tracking-wider text-fg/50">sk_live_••••••••••</p>
      </Card>
    </div>
  );
}

function FindScene({ t, c }: { t: number; c: DemoCopy }) {
  const q = typed(QUERY, t, 600, 110);
  const results = q.length >= 3;
  const copied = t > 3300;
  const hits = [
    [SquareTerminal, "pnpm build && vercel --prod", "Commands"],
    [FileText, "Deploy checklist", "Notes"],
    [Link2, "Deployments — Vercel Docs", "Links"],
  ] as const;
  return (
    <div className="relative h-full">
      <div className="space-y-2.5 opacity-30 blur-[1px]">
        <Card>
          <p className="text-[13.5px] font-semibold">Launch checklist</p>
          <span className="mt-2 block h-1.5 w-11/12 rounded-full bg-fg/[0.12]" />
        </Card>
        <Card>
          <p className="text-[13.5px] font-semibold">Design refs</p>
          <span className="mt-2 block h-1.5 w-7/12 rounded-full bg-fg/[0.12]" />
        </Card>
      </div>
      <div className={`absolute inset-x-0 top-0 rounded-[14px] border border-fg/[0.14] bg-pane-solid p-2 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.5)] transition-all duration-300 ${t > 250 ? "translate-y-0 opacity-100" : "-translate-y-2 opacity-0"}`}>
        <div className="flex items-center gap-2 px-2.5 py-2 text-[14px]">
          <Search size={15} className="text-fg/50" />
          {q ? <span>{q}</span> : <span className="text-fg/40">{c.search}</span>}
          <span className="h-4 w-px animate-pulse bg-fg" />
          <span className="ml-auto rounded bg-fg/[0.08] px-1.5 py-0.5 text-[10.5px] text-fg/50">⌘K</span>
        </div>
        <div className={`grid transition-all duration-300 ${results ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
          <div className="overflow-hidden">
            <div className="mt-1 space-y-0.5 border-t border-fg/[0.08] pt-1.5">
              {hits.map(([Icon, label, where], i) => (
                <div key={label} className={`flex items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-[13px] ${i === 0 ? "bg-fg/[0.08]" : "text-fg/65"}`}>
                  <Icon size={14} /> <span className={`truncate ${i === 0 ? "font-mono text-[12.5px]" : ""}`}>{label}</span>
                  <span className="ml-auto shrink-0 text-[11px] text-fg/40">{where}</span>
                  {i === 0 && <span className="shrink-0 rounded bg-fg/[0.1] px-1.5 py-0.5 text-[10.5px] text-fg/60">↵</span>}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className={`absolute inset-x-0 bottom-1 flex justify-center transition-all duration-300 ${copied ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"}`}>
        <span className="flex items-center gap-1.5 rounded-full bg-fg px-3.5 py-1.5 text-[12.5px] font-semibold text-bg shadow-lg">
          <Check size={13} strokeWidth={3} /> {c.copied}
        </span>
      </div>
    </div>
  );
}

function StatusScene({ t, c }: { t: number; c: DemoCopy }) {
  const ticked = t > 1500;
  const done = ticked ? 8 : 7;
  const tasks = [
    ["Fix login on iOS 18", ticked],
    ["Push notifications", false],
    ["App Store screenshots", false],
  ] as const;
  return (
    <div className="space-y-2.5">
      <Card>
        <div className="flex items-center gap-2">
          <span className="grid h-6 w-6 place-items-center rounded-md bg-fg text-[11px] font-bold text-bg">M</span>
          <span className="text-[14px] font-semibold">Mobile app</span>
          <span className="ml-auto font-mono text-[12px] text-fg/50">{done}/12</span>
        </div>
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-fg/[0.08]">
          <span className="block h-full rounded-full bg-fg transition-all duration-700" style={{ width: `${(done / 12) * 100}%` }} />
        </div>
      </Card>
      {tasks.map(([label, isDone]) => (
        <Card key={label}>
          <p className="flex items-center gap-2.5 text-[13.5px]">
            <span className={`grid h-[17px] w-[17px] shrink-0 place-items-center rounded-full border transition-all duration-300 ${isDone ? "border-fg bg-fg text-bg" : "border-fg/35"}`}>
              {isDone && <Check size={10} strokeWidth={3.5} />}
            </span>
            <span className={`transition-colors duration-300 ${isDone ? "text-fg/40 line-through" : ""}`}>{label}</span>
          </p>
        </Card>
      ))}
      <p className={`px-1 text-[12px] text-fg/50 transition-opacity duration-500 ${t > 2600 ? "opacity-100" : "opacity-0"}`}>
        {c.notes}: <span className="text-fg/80">Waiting for App Store review</span>
      </p>
    </div>
  );
}

export function LandingDemo({ c }: { c: DemoCopy }) {
  // One state object, so advancing time and scene happens in a single pure update.
  const [{ scene, t }, setPos] = useState({ scene: 0, t: 0 });
  const [playing, setPlaying] = useState(true);
  const ref = useRef<HTMLDivElement>(null);
  const still = useRef(false);

  // Still frame for reduced motion; pause while off screen.
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      still.current = true;
      setPlaying(false);
      setPos({ scene: 0, t: SCENE_MS - 200 });
      return;
    }
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setPlaying(e.isIntersecting), { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setPos((p) => (p.t + TICK < SCENE_MS ? { scene: p.scene, t: p.t + TICK } : { scene: (p.scene + 1) % 3, t: 0 }));
    }, TICK);
    return () => clearInterval(id);
  }, [playing]);

  // Chapters jump like a video; with reduced motion they show each scene's finished frame.
  const jump = (i: number) => setPos({ scene: i, t: still.current ? SCENE_MS - 200 : 0 });
  const active = scene === 0 ? 1 : scene === 1 ? 4 : 3; // Links, Commands, Tasks

  return (
    <div ref={ref}>
      <div
        aria-hidden
        className="overflow-hidden rounded-[20px] border border-fg/[0.1] bg-pane-solid shadow-[0_40px_100px_-40px_rgba(0,0,0,0.35)] dark:shadow-[0_50px_140px_-30px_rgba(0,0,0,1),inset_0_1px_0_rgba(255,255,255,0.06)]"
      >
        <div className="grid sm:grid-cols-[170px_1fr]">
          <aside className="hidden border-r border-fg/[0.08] p-2.5 pt-3.5 sm:block">
            <div className="mb-3 flex gap-1.5 px-2">
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-2.5 w-2.5 rounded-full bg-fg/20" />
              ))}
            </div>
            {NAV.map(([Icon, label], i) => (
              <div key={label} className={`flex items-center gap-2 rounded-[9px] px-2.5 py-1.5 text-[13px] transition-colors duration-300 ${i === active ? "bg-fg/[0.08] font-medium" : "text-fg/55"}`}>
                <Icon size={14} strokeWidth={1.8} /> {label}
              </div>
            ))}
          </aside>
          <div className="h-[330px] min-w-0 overflow-hidden p-3.5 sm:p-4">
            <div key={scene} className="animate-fade h-full">
              {scene === 0 && <SaveScene t={t} c={c} />}
              {scene === 1 && <FindScene t={t} c={c} />}
              {scene === 2 && <StatusScene t={t} c={c} />}
            </div>
          </div>
        </div>
      </div>
      {/* chapters, like a video's progress bar */}
      <div className="mt-3 grid grid-cols-3 gap-2">
        {c.steps.map((label, i) => (
          <button key={label} type="button" onClick={() => jump(i)} className="group text-left">
            <span className="block h-[3px] overflow-hidden rounded-full bg-fg/[0.1]">
              <span
                className="block h-full rounded-full bg-fg"
                style={{ width: i < scene ? "100%" : i === scene ? `${(t / SCENE_MS) * 100}%` : "0%", transition: i === scene && t > 0 ? `width ${TICK}ms linear` : "none" }}
              />
            </span>
            <span className={`mt-1.5 flex items-center gap-1.5 text-[12px] ${i === scene ? "text-fg" : "text-fg/45 group-hover:text-fg/70"}`}>
              {label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
