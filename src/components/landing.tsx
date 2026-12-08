import Link from "next/link";
import {
  ArrowRight,
  Check,
  ClipboardPaste,
  Command,
  Copy,
  EyeOff,
  FileText,
  KeyRound,
  Link2,
  ListChecks,
  Lock,
  MonitorPlay,
  PenTool,
  Search,
  ServerCog,
  ShieldCheck,
  SquareTerminal,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { COPY, type Lang, type LandingCopy } from "@/components/landing-copy";
import { LandingDemo } from "@/components/landing-demo";
import { EncryptionPlayground } from "@/components/encryption-playground";
import { ScrollReveal } from "@/components/scroll-reveal";
import { reveal, REVEAL_BOOT } from "@/lib/reveal";

// The page people see before signing in, in English (/) and Vietnamese (/vi).
// Visual language of the share card (docs/Stash-brand-assets/og/og-dark.png): big type, hairline glass cards and a
// soft glow — in light or dark, following the visitor's theme (switchable from the nav). Renders on the server.

const WRAP = "mx-auto w-full max-w-6xl px-5 sm:px-8";

/* ---------- small building blocks ---------- */

function Logo({ size = 28 }: { size?: number }) {
  return <img src="/icon.svg" alt="" width={size} height={size} className="shrink-0 rounded-[24%] ring-1 ring-fg/[0.12]" />;
}

/** The hairline card used everywhere on the share card. */
function Tile({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-[14px] border border-fg/[0.09] bg-fg/[0.03] ${className}`}>{children}</div>;
}

function Glow({ className }: { className: string }) {
  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute rounded-full bg-[radial-gradient(closest-side,rgba(0,0,0,0.05),transparent)] dark:bg-[radial-gradient(closest-side,rgba(255,255,255,0.08),transparent)] ${className}`}
    />
  );
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-fg/45">{children}</p>;
}

function H2({ children }: { children: React.ReactNode }) {
  return <h2 className="mt-2.5 text-[28px] font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[38px]">{children}</h2>;
}

const btnPrimary = "press inline-flex h-11 items-center gap-2 rounded-full bg-fg px-5 text-[15px] font-semibold text-bg hover:bg-fg/90";
const btnGhost = "press inline-flex h-11 items-center rounded-full border border-fg/[0.14] bg-fg/[0.04] px-5 text-[15px] font-medium hover:bg-fg/[0.08]";

/* ---------- nav ---------- */

function Nav({ c, lang }: { c: LandingCopy; lang: Lang }) {
  const home = lang === "vi" ? "/vi" : "/";
  return (
    <header className="sticky top-0 z-30 border-b border-fg/[0.07] bg-bg/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
      <nav className={`${WRAP} flex h-12 items-center gap-1`}>
        <Link href={home} className="mr-auto flex items-center gap-2 text-[16px] font-semibold tracking-[-0.02em] md:mr-0">
          <Logo size={24} /> Stash
        </Link>
        <div className="ml-6 mr-auto hidden gap-0.5 text-[13.5px] text-fg/60 md:flex">
          <a href="#features" className="rounded-full px-3 py-1.5 hover:text-fg">{c.nav.features}</a>
          <Link href={c.nav.tourHref} className="rounded-full px-3 py-1.5 hover:text-fg">{c.nav.tour}</Link>
          <Link href={c.nav.downloadHref} className="rounded-full px-3 py-1.5 hover:text-fg">{c.nav.download}</Link>
          <a href="#security" className="rounded-full px-3 py-1.5 hover:text-fg">{c.nav.security}</a>
        </div>
        <Link
          href={c.nav.otherHref}
          hrefLang={lang === "vi" ? "en" : "vi"}
          className="press rounded-full px-2 py-1 text-[12.5px] font-medium text-fg/60 hover:bg-fg/[0.06] hover:text-fg"
        >
          {lang === "vi" ? "EN" : "VI"}
          <span className="sr-only"> — {c.nav.otherLang}</span>
        </Link>
        <ThemeToggle label={c.nav.theme} className="!h-8 !w-8" />
        <Link href={c.nav.signInHref} className="press hidden rounded-full px-3 py-1.5 text-[13.5px] font-medium text-fg/80 hover:text-fg sm:block">
          {c.nav.signIn}
        </Link>
        <Link href={c.nav.registerHref} className="press ml-1 rounded-full bg-fg px-3.5 py-1.5 text-[13.5px] font-semibold text-bg hover:bg-fg/90">
          {c.nav.getStarted}
        </Link>
      </nav>
    </header>
  );
}

/* ---------- hero: the share card, as a page ---------- */

function Hero({ c }: { c: LandingCopy }) {
  return (
    <section className="relative overflow-hidden">
      <Glow className="-right-40 -top-24 h-[560px] w-[900px]" />
      <div className={`${WRAP} relative grid items-center gap-10 pb-10 pt-10 sm:pt-14 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-12 lg:pb-14`}>
        <div>
          <p {...reveal("up", 0)} className="inline-flex items-center gap-2 rounded-full border border-fg/[0.12] bg-fg/[0.03] px-3 py-1 text-[12.5px] text-fg/70">
            <ShieldCheck size={14} /> {c.hero.badge}
          </p>
          <h1 {...reveal("up", 90)} className="mt-5 text-[38px] font-semibold leading-[1.05] tracking-[-0.04em] sm:text-[50px] lg:text-[54px]">
            {c.hero.h1[0]}
            <br />
            <span className="text-fg/45">{c.hero.h1[1]}</span>
          </h1>
          <p {...reveal("up", 180)} className="mt-4 max-w-lg text-[16px] leading-relaxed text-fg/60 sm:text-[17px]">{c.hero.sub}</p>
          <div {...reveal("up", 270)} className="mt-7 flex flex-wrap gap-2.5">
            <Link href={c.nav.registerHref} className={btnPrimary}>
              {c.hero.cta} <ArrowRight size={17} />
            </Link>
            <Link href={c.nav.signInHref} className={btnGhost}>
              {c.hero.signIn}
            </Link>
          </div>
          <p {...reveal("up", 340)} className="mt-4 text-[12.5px] text-fg/45">{c.hero.fine}</p>
          <Link {...reveal("up", 380)} href={c.nav.downloadHref} className="mt-1.5 inline-block text-[12.5px] text-fg/55 underline-offset-4 hover:text-fg hover:underline">
            {c.hero.desktop}
          </Link>
        </div>
        <div {...reveal("right", 200)}>
          <LandingDemo c={{ ...c.demo, steps: [c.how.steps[0].t, c.how.steps[1].t, c.how.steps[2].t], search: c.hero.search, tasks: c.features.status.t }} />
        </div>
      </div>
    </section>
  );
}

/* ---------- how it works: the promise in three steps ---------- */

function How({ c }: { c: LandingCopy }) {
  const icons = [ClipboardPaste, Command, ListChecks];
  return (
    <section className="py-8 sm:py-10">
      <div className={WRAP}>
        <div {...reveal()} className="max-w-3xl">
          <Eyebrow>{c.how.eyebrow}</Eyebrow>
          <H2>{c.how.title}</H2>
        </div>
        <ol className="mt-7 grid gap-3 md:grid-cols-3">
          {c.how.steps.map((s, i) => {
            const Icon = icons[i];
            return (
              <li key={s.t} {...reveal("up", 120 * i)} className="rounded-[18px] border border-fg/[0.09] bg-fg/[0.02] p-5">
                <div className="flex items-center justify-between">
                  <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-fg text-bg">
                    <Icon size={17} />
                  </span>
                  <span className="font-mono text-[13px] text-fg/35">0{i + 1}</span>
                </div>
                <h3 className="mt-4 text-[16.5px] font-semibold tracking-[-0.015em]">{s.t}</h3>
                <p className="mt-1.5 text-[14px] leading-relaxed text-fg/60">{s.d}</p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/* ---------- features: a bento of small, honest previews ---------- */

function Feature({ icon: Icon, card, children, className = "", delay = 0 }: { icon: typeof FileText; card: { t: string; d: string }; children: React.ReactNode; className?: string; delay?: number }) {
  return (
    <article {...reveal("scale", delay)} className={`flex flex-col overflow-hidden rounded-[18px] border border-fg/[0.09] bg-fg/[0.02] ${className}`}>
      <div className="relative flex-1 overflow-hidden border-b border-fg/[0.07] bg-pane-solid p-4 sm:p-5" aria-hidden>
        {children}
      </div>
      <div className="px-4 py-3.5 sm:px-5 sm:py-4">
        <h3 className="flex items-center gap-2 text-[15.5px] font-semibold tracking-[-0.01em]">
          <Icon size={16} strokeWidth={1.9} /> {card.t}
        </h3>
        <p className="mt-1 text-[13.5px] leading-relaxed text-fg/60">{card.d}</p>
      </div>
    </article>
  );
}

function SearchPreview() {
  const hits = [
    [KeyRound, "Stripe API key", "Vault"],
    [FileText, "Stripe webhooks", "Notes · Shop"],
    [SquareTerminal, "stripe listen --forward-to localhost:3000", "Commands"],
    [Link2, "Stripe dashboard", "Links · Shop"],
  ] as const;
  return (
    <div className="space-y-2">
      <Tile className="flex items-center gap-2.5 px-4 py-3 text-[15px]">
        <Search size={16} className="text-fg/50" /> stripe<span className="-ml-1.5 h-5 w-px animate-pulse bg-fg" />
        <span className="ml-auto rounded bg-fg/[0.08] px-1.5 py-0.5 text-[11px] text-fg/50">⌘K</span>
      </Tile>
      {hits.map(([Icon, t, where], i) => (
        <div key={t} className={`flex items-center gap-3 rounded-[10px] px-4 py-2.5 text-[14px] ${i === 2 ? "bg-fg/[0.07]" : "text-fg/70"}`}>
          <Icon size={15} /> <span className={`truncate ${i === 2 ? "font-mono text-[13px]" : ""}`}>{t}</span>
          <span className="ml-auto shrink-0 text-[12px] text-fg/40">{where}</span>
          {i === 2 && <span className="shrink-0 rounded bg-fg/[0.1] px-1.5 py-0.5 text-[11px] text-fg/60">↵ Copy</span>}
        </div>
      ))}
    </div>
  );
}

function CommandsPreview() {
  return (
    <div className="space-y-2.5">
      {[
        ["plugin-claude", "claude --resume fd50e7d7…"],
        ["deploy", "pnpm build && vercel --prod"],
        ["db", "npx prisma studio"],
      ].map(([name, cmd], i) => (
        <Tile key={name} className="flex items-center gap-3 px-4 py-2.5">
          <span className="min-w-0">
            <span className="block text-[12px] text-fg/45">{name}</span>
            <span className="block truncate font-mono text-[13px]">{cmd}</span>
          </span>
          <span className={`ml-auto flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${i === 0 ? "bg-fg text-bg" : "bg-fg/[0.08] text-fg/70"}`}>
            {i === 0 ? <Check size={12} strokeWidth={3} /> : <Copy size={11} />} {i === 0 ? "Copied" : "Copy"}
          </span>
        </Tile>
      ))}
    </div>
  );
}

function StatusPreview({ w }: { w: LandingCopy["features"]["statusWords"] }) {
  const projects = [
    { name: "Mobile app", todo: 3, doing: 2, done: 7, note: "Waiting for App Store review", doingList: ["Fix login on iOS 18", "Push notifications"] },
    { name: "Client site", todo: 5, doing: 1, done: 12, note: "Client approved the homepage", doingList: ["Contact form"] },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {projects.map((p) => {
        const total = p.todo + p.doing + p.done;
        return (
          <Tile key={p.name} className="p-4">
            <div className="flex items-center gap-2">
              <span className="grid h-6 w-6 place-items-center rounded-md bg-fg text-[11px] font-bold text-bg">{p.name[0]}</span>
              <span className="text-[14.5px] font-semibold">{p.name}</span>
              <span className="ml-auto font-mono text-[12px] text-fg/45">
                {p.done}/{total}
              </span>
            </div>
            <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-fg/[0.08]">
              <span className="bg-fg" style={{ width: `${(p.done / total) * 100}%` }} />
              <span className="bg-fg/40" style={{ width: `${(p.doing / total) * 100}%` }} />
            </div>
            <div className="mt-2.5 flex gap-3 text-[11.5px] text-fg/50">
              <span>{w.todo} {p.todo}</span>
              <span>{w.doing} {p.doing}</span>
              <span>{w.done} {p.done}</span>
            </div>
            <div className="mt-3 space-y-1.5">
              {p.doingList.map((t) => (
                <p key={t} className="flex items-center gap-2 text-[13px]">
                  <span className="h-[14px] w-[14px] shrink-0 rounded-full border-2 border-fg/50 border-r-transparent" /> {t}
                </p>
              ))}
            </div>
            <p className="mt-3 border-t border-fg/[0.08] pt-2.5 text-[12px] text-fg/50">
              {w.lastNote}: <span className="text-fg/80">{p.note}</span>
            </p>
          </Tile>
        );
      })}
    </div>
  );
}

function VaultPreview() {
  return (
    <div className="space-y-2.5">
      {[
        ["Stripe API key", "sk_live_••••••••"],
        ["Production .env", "12 variables"],
        ["AWS console", "admin@••••"],
      ].map(([t, v]) => (
        <Tile key={t} className="flex items-center gap-3 px-4 py-3">
          <Lock size={14} className="shrink-0 text-fg/70" />
          <span className="truncate text-[13.5px] font-semibold">{t}</span>
          <span className="ml-auto shrink-0 font-mono text-[12px] text-fg/40">{v}</span>
        </Tile>
      ))}
      <p className="pt-1 text-center font-mono text-[11.5px] text-fg/40">AES-256-GCM · sealed on this device</p>
    </div>
  );
}

function NotesPreview() {
  return (
    <div className="space-y-3">
      <p className="text-[16px] font-semibold">API endpoints</p>
      <Tile className="flex items-center gap-3 px-4 py-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[9px] bg-fg/[0.07]">
          <Link2 size={16} className="text-fg/70" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[13.5px] font-semibold">Brand guidelines — Figma</span>
          <span className="block truncate text-[12px] text-fg/45">figma.com/file/…</span>
        </span>
      </Tile>
      <Tile className="font-mono text-[12.5px] leading-relaxed">
        <div className="flex justify-between px-4 pt-2.5 text-[11px] text-fg/40">
          <span>bash</span>
          <span className="flex items-center gap-1">
            <Copy size={11} /> Copy
          </span>
        </div>
        <pre className="overflow-hidden px-4 pb-3 pt-1 text-fg/85">curl -H &quot;Authorization: Bearer $TOKEN&quot;</pre>
      </Tile>
    </div>
  );
}

function WatchPreview() {
  const rows = [
    ["How we built a design system in a week", "YouTube · 18 min", false],
    ["3 shortcuts you didn't know", "TikTok · 0:42", true],
  ] as const;
  return (
    <div className="space-y-3">
      <Tile className="flex items-center gap-2 px-3 py-2">
        <span className="flex-1 truncate text-[13px] text-fg/40">youtu.be/…</span>
        <span className="rounded-full bg-fg px-3 py-1 text-[12px] font-semibold text-bg">Paste</span>
      </Tile>
      {rows.map(([t, meta, short]) => (
        <div key={t} className="flex items-center gap-3">
          <span className="flex w-[72px] shrink-0 justify-center">
            <span className={`grid place-items-center rounded-[9px] border border-fg/[0.08] bg-fg/[0.06] ${short ? "h-[52px] w-[30px]" : "h-[40px] w-[72px]"}`}>
              <span className="h-0 w-0 border-y-[6px] border-l-[10px] border-y-transparent border-l-fg/60" />
            </span>
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13.5px] font-semibold">{t}</span>
            <span className="block text-[12px] text-fg/45">{meta}</span>
          </span>
        </div>
      ))}
    </div>
  );
}

function SketchPreview() {
  // Boxes and arrows drawn through the app's own hand-drawn filter (#sketchy, defined in the root layout).
  return (
    <svg viewBox="0 0 320 170" className="h-full max-h-[170px] w-full font-[family-name:var(--font-sketch)] text-fg">
      <g fill="none" stroke="currentColor" strokeOpacity="0.85" strokeWidth="2" filter="url(#sketchy)" strokeLinecap="round">
        <rect x="12" y="20" width="96" height="48" rx="10" />
        <rect x="212" y="20" width="96" height="48" rx="10" />
        <rect x="112" y="108" width="96" height="48" rx="10" />
        <path d="M110 44 C 150 30, 170 30, 208 44" />
        <path d="M200 38 l 8 6 -9 4" />
        <path d="M258 70 C 250 100, 230 120, 210 128" />
        <path d="M216 120 l -6 8 9 2" />
      </g>
      <g fill="currentColor" fontSize="17" textAnchor="middle">
        <text x="60" y="50">idea</text>
        <text x="260" y="50">sketch</text>
        <text x="160" y="138">ship ✓</text>
      </g>
    </svg>
  );
}

function Features({ c }: { c: LandingCopy }) {
  const f = c.features;
  return (
    <section id="features" className="relative scroll-mt-14 py-8 sm:py-10">
      <div className={WRAP}>
        <div {...reveal()} className="max-w-2xl">
          <Eyebrow>{f.eyebrow}</Eyebrow>
          <H2>{f.title}</H2>
          <p className="mt-3 text-[15.5px] leading-relaxed text-fg/60">{f.sub}</p>
        </div>
        <div className="mt-7 grid gap-3 md:grid-cols-3">
          <Feature icon={Command} card={f.find} className="md:col-span-2">
            <SearchPreview />
          </Feature>
          <Feature icon={SquareTerminal} card={f.commands} delay={120}>
            <CommandsPreview />
          </Feature>
          <Feature icon={ListChecks} card={f.status} className="md:col-span-2">
            <StatusPreview w={f.statusWords} />
          </Feature>
          <Feature icon={Lock} card={f.vault} delay={120}>
            <VaultPreview />
          </Feature>
          <Feature icon={FileText} card={f.notes}>
            <NotesPreview />
          </Feature>
          <Feature icon={MonitorPlay} card={f.watch} delay={120}>
            <WatchPreview />
          </Feature>
          <Feature icon={PenTool} card={f.sketch} delay={240}>
            <SketchPreview />
          </Feature>
        </div>
      </div>
    </section>
  );
}

/* ---------- security ---------- */

function Security({ c }: { c: LandingCopy }) {
  const s = c.security;
  const flowIcons = [KeyRound, Lock, ServerCog];
  const pointIcons = [EyeOff, Lock, ShieldCheck];
  return (
    <section id="security" className="relative scroll-mt-14 overflow-hidden py-8 sm:py-10">
      <Glow className="-left-60 top-10 h-[600px] w-[900px]" />
      <div className={`${WRAP} relative grid gap-8 lg:grid-cols-2 lg:gap-12`}>
        <div {...reveal("left")}>
          <Eyebrow>{s.eyebrow}</Eyebrow>
          <H2>{s.title}</H2>
          <p className="mt-3 max-w-lg text-[15.5px] leading-relaxed text-fg/60">{s.sub}</p>
          <div className="mt-7 grid gap-2 sm:grid-cols-[1fr_auto_1fr_auto_1fr] sm:items-stretch" aria-hidden>
            {s.flow.map((step, i) => {
              const Icon = flowIcons[i];
              return (
                <div key={step.t} className="contents">
                  {i > 0 && <ArrowRight size={16} className="mx-auto rotate-90 self-center text-fg/30 sm:rotate-0" />}
                  <Tile className="h-full px-4 py-3.5">
                    <Icon size={17} />
                    <p className="mt-2.5 text-[14px] font-semibold">{step.t}</p>
                    <p className="text-[12.5px] text-fg/50">{step.d}</p>
                  </Tile>
                </div>
              );
            })}
          </div>
        </div>
        <div {...reveal("right", 150)} className="divide-y divide-fg/[0.08] rounded-[18px] border border-fg/[0.09] bg-fg/[0.02]">
          {s.points.map((p, i) => {
            const Icon = pointIcons[i];
            return (
              <div key={p.t} className="flex gap-3.5 p-5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border border-fg/[0.1] bg-fg/[0.04]">
                  <Icon size={16} />
                </span>
                <div>
                  <h3 className="text-[15px] font-semibold">{p.t}</h3>
                  <p className="mt-1 text-[13.5px] leading-relaxed text-fg/60">{p.d}</p>
                </div>
              </div>
            );
          })}
          <p className="p-5 text-[12.5px] text-fg/45">{s.note}</p>
        </div>
      </div>
      <div {...reveal("up", 100)} className={`${WRAP} relative mt-8`}>
        <EncryptionPlayground c={s.playground} />
      </div>
    </section>
  );
}

/* ---------- closing ---------- */

function Closing({ c }: { c: LandingCopy }) {
  return (
    <section className="pb-14 pt-4 sm:pb-16 sm:pt-6">
      <div className={WRAP}>
        <div {...reveal("scale")} className="relative overflow-hidden rounded-[22px] border border-fg/[0.1] bg-fg/[0.025] px-6 py-9 sm:px-10 sm:py-11">
          <Glow className="-right-40 -top-40 h-[520px] w-[760px]" />
          <div className="relative flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-5">
              <Logo size={48} />
              <div>
                <h2 className="text-[26px] font-semibold leading-tight tracking-[-0.03em] sm:text-[34px]">{c.closing.title}</h2>
                <p className="mt-1.5 max-w-xl text-[15.5px] text-fg/60">{c.closing.sub}</p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              <Link href={c.nav.registerHref} className={btnPrimary}>
                {c.hero.cta} <ArrowRight size={17} />
              </Link>
              <Link href={c.nav.signInHref} className={btnGhost}>
                {c.hero.signIn}
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** The commit this deployment was built from (Vercel sets it), so the running code can be matched to the source. */
const BUILD = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "";

export function Landing({ lang = "en" }: { lang?: Lang }) {
  const c = COPY[lang];
  return (
    <div lang={lang} className="min-h-dvh bg-bg text-fg">
      {/* hide reveal targets before first paint, so they animate in instead of flashing */}
      <script dangerouslySetInnerHTML={{ __html: REVEAL_BOOT }} />
      <ScrollReveal />
      <Nav c={c} lang={lang} />
      <main>
        <Hero c={c} />
        <How c={c} />
        <Features c={c} />
        <Security c={c} />
        <Closing c={c} />
      </main>
      <footer className="border-t border-fg/[0.07] pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5">
        <div className={`${WRAP} flex flex-col items-center justify-between gap-3 text-[12.5px] text-fg/45 sm:flex-row`}>
          <span className="flex items-center gap-2.5">
            <Logo size={20} /> © {new Date().getFullYear()} Stash · stashnote.space
            {BUILD && <span title="The code version this site runs">· build {BUILD}</span>}
          </span>
          <span className="flex flex-wrap justify-center gap-5">
            <a href="#features" className="hover:text-fg">{c.nav.features}</a>
            <Link href={c.nav.tourHref} className="hover:text-fg">{c.nav.tour}</Link>
            <Link href={c.nav.downloadHref} className="hover:text-fg">{c.nav.download}</Link>
            <Link href="/security" className="hover:text-fg">{c.nav.security}</Link>
            <Link href={c.nav.signInHref} className="hover:text-fg">{c.nav.signIn}</Link>
            <Link href={c.nav.otherHref} hrefLang={lang === "vi" ? "en" : "vi"} className="hover:text-fg">{c.nav.otherLang}</Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
