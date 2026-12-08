import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ClipboardPaste, Command, ListChecks, ShieldCheck } from "lucide-react";
import { getUser } from "@/lib/server/auth";
import { isDesktopApp } from "@/lib/server/desktop";
import { ThemeToggle } from "@/components/theme-toggle";
import { AUTH_COPY, type AuthCopy } from "./auth-copy";
import { AuthForm } from "./auth-form";

export const metadata: Metadata = {
  title: "Sign in",
  alternates: { canonical: "/login" },
};

function Logo({ size = 24 }: { size?: number }) {
  return <img src="/icon.svg" alt="" width={size} height={size} className="shrink-0 rounded-[24%] ring-1 ring-fg/[0.12]" />;
}

/** Left half on large screens: what Stash is for, in the landing page's voice. */
function Side({ c }: { c: AuthCopy }) {
  const icons = [ClipboardPaste, Command, ListChecks];
  return (
    <section className="relative hidden flex-col justify-center lg:flex">
      <h2 className="animate-fade text-[44px] font-semibold leading-[1.05] tracking-[-0.04em]">
        {c.side.h1[0]}
        <br />
        <span className="text-fg/45">{c.side.h1[1]}</span>
      </h2>
      <ul className="mt-9 space-y-5">
        {c.side.points.map((p, i) => {
          const Icon = icons[i];
          return (
            <li key={p.t} className="flex gap-3.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-fg text-bg">
                <Icon size={17} />
              </span>
              <div>
                <p className="text-[15.5px] font-semibold tracking-[-0.01em]">{p.t}</p>
                <p className="mt-0.5 max-w-sm text-[14px] leading-relaxed text-fg/60">{p.d}</p>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="mt-10 flex max-w-md gap-3 rounded-[16px] border border-fg/[0.09] bg-fg/[0.03] p-4">
        <ShieldCheck size={18} className="mt-0.5 shrink-0 text-fg/70" />
        <div>
          <p className="text-[14px] font-semibold">{c.side.secure.t}</p>
          <p className="mt-0.5 text-[13px] leading-relaxed text-fg/55">{c.side.secure.d}</p>
        </div>
      </div>
    </section>
  );
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ mode?: string; lang?: string }> }) {
  if (await getUser()) redirect("/projects");
  const { mode, lang: langParam } = await searchParams;
  const lang = langParam === "vi" ? "vi" : "en";
  const c = AUTH_COPY[lang];
  const initialMode = mode === "register" ? "register" : "login";
  const desktop = await isDesktopApp();
  const otherHref = initialMode === "register" ? `${c.otherLang.href}${c.otherLang.href.includes("?") ? "&" : "?"}mode=register` : c.otherLang.href;

  return (
    <div lang={lang} className="relative flex min-h-dvh flex-col overflow-hidden bg-bg text-fg">
      {/* soft glow, as on the landing page */}
      <div
        aria-hidden
        className="pointer-events-none absolute -right-40 -top-40 h-[620px] w-[900px] rounded-full bg-[radial-gradient(closest-side,rgba(0,0,0,0.05),transparent)] dark:bg-[radial-gradient(closest-side,rgba(255,255,255,0.08),transparent)]"
      />
      <header className="relative pt-[env(safe-area-inset-top)]">
        <nav className="mx-auto flex h-12 w-full max-w-6xl items-center gap-1 px-5 sm:px-8">
          {desktop ? (
            // desktop app: no landing page to go back to — the logo sits in the middle, above the form
            <span className="mr-auto" />
          ) : (
            <Link href={c.home} className="mr-auto flex items-center gap-2 text-[16px] font-semibold tracking-[-0.02em]">
              <Logo /> Stash
            </Link>
          )}
          <Link
            href={otherHref}
            hrefLang={lang === "vi" ? "en" : "vi"}
            className="press rounded-full px-2 py-1 text-[12.5px] font-medium text-fg/60 hover:bg-fg/[0.06] hover:text-fg"
          >
            {c.otherLang.label}
            <span className="sr-only"> — {c.otherLang.name}</span>
          </Link>
          <ThemeToggle label={c.theme} className="!h-8 !w-8" />
        </nav>
      </header>

      {desktop ? (
        // desktop app: just the form, centred
        <main className="relative flex w-full flex-1 flex-col items-center justify-center px-5 pb-16">
          <div className="mb-7 flex flex-col items-center gap-3">
            <Logo size={52} />
            <span className="text-[20px] font-semibold tracking-[-0.02em]">Stash</span>
          </div>
          <AuthForm key={lang} c={c} initialMode={initialMode} />
        </main>
      ) : (
        <main className="relative mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-6 sm:px-8 lg:grid-cols-2 lg:gap-16">
          <Side c={c} />
          <AuthForm key={lang} c={c} initialMode={initialMode} />
        </main>
      )}
    </div>
  );
}
