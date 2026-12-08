"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Download as DownloadIcon, Laptop, Monitor } from "lucide-react";

// Public "Download the app" page (/download, /vi/download). Installers live in S3 (stashnote-downloads/desktop/,
// public read for that folder only) under fixed names, so these links never change between versions; the app's
// auto-update reads the latest*.yml files next to them.

const REPO = "https://github.com/nguyenan1511/stash-note";
const DOWNLOADS = "https://stashnote-downloads.s3.ap-southeast-1.amazonaws.com/desktop";
const file = (name: string) => `${DOWNLOADS}/${name}`;

type OS = "mac" | "windows";
type Item = { os: OS; label: string; sub: string; href: string };

const COPY = {
  en: {
    back: "← Stash",
    backHref: "/",
    title: "Stash for your desktop",
    intro: "The same Stash, in its own window — with ⌥⌘K from any app to search your notes, commands and passwords. Free. Sign in with your usual account; everything stays end-to-end encrypted.",
    recommended: "Download for",
    others: "Other downloads",
    items: [
      { os: "mac", label: "macOS — Apple silicon", sub: "M1, M2, M3, M4 · .dmg", href: file("Stash-mac-arm64.dmg") },
      { os: "mac", label: "macOS — Intel", sub: ".dmg", href: file("Stash-mac-x64.dmg") },
      { os: "windows", label: "Windows", sub: "Windows 10 / 11 · .exe", href: file("Stash-windows-setup.exe") },
    ] as Item[],
    osName: { mac: "macOS", windows: "Windows" } as Record<OS, string>,
    features: [
      ["⌥⌘K from anywhere", "Bring Stash forward with search open, from any app."],
      ["Its own window", "In the Dock / taskbar, not lost among browser tabs. Remembers its size."],
      ["Always up to date", "The app loads the live Stash, so new features arrive without reinstalling."],
    ],
    firstRun: "First launch",
    firstRunText: [
      "macOS: the app is not notarized by Apple yet — right-click Stash.app → Open → Open (once).",
      "Windows: SmartScreen may warn — More info → Run anyway.",
      "Touch ID is not available inside the app yet; unlock the vault with your password.",
    ],
    source: "Source code on GitHub",
    web: "Or keep using Stash in the browser",
    webHref: "/login",
  },
  vi: {
    back: "← Stash",
    backHref: "/vi",
    title: "Stash cho máy tính",
    intro: "Vẫn là Stash, nhưng trong cửa sổ riêng — bấm ⌥⌘K từ bất kỳ app nào để tìm ghi chú, câu lệnh, mật khẩu. Miễn phí. Đăng nhập bằng tài khoản như trên web; mọi thứ vẫn được mã hoá đầu-cuối.",
    recommended: "Tải cho",
    others: "Bản khác",
    items: [
      { os: "mac", label: "macOS — Apple silicon", sub: "M1, M2, M3, M4 · .dmg", href: file("Stash-mac-arm64.dmg") },
      { os: "mac", label: "macOS — Intel", sub: ".dmg", href: file("Stash-mac-x64.dmg") },
      { os: "windows", label: "Windows", sub: "Windows 10 / 11 · .exe", href: file("Stash-windows-setup.exe") },
    ] as Item[],
    osName: { mac: "macOS", windows: "Windows" } as Record<OS, string>,
    features: [
      ["⌥⌘K ở mọi nơi", "Gọi Stash lên với ô tìm kiếm mở sẵn, từ bất kỳ app nào."],
      ["Cửa sổ riêng", "Nằm trên Dock / taskbar, không lẫn giữa các tab. Nhớ kích thước cửa sổ."],
      ["Luôn mới nhất", "App tải thẳng Stash bản đang chạy, có tính năng mới mà không cần cài lại."],
    ],
    firstRun: "Lần đầu mở app",
    firstRunText: [
      "macOS: app chưa được Apple xác minh — bấm chuột phải vào Stash.app → Open → Open (một lần).",
      "Windows: SmartScreen có thể cảnh báo — More info → Run anyway.",
      "Trong app chưa dùng được Touch ID; mở vault bằng mật khẩu.",
    ],
    source: "Mã nguồn trên GitHub",
    web: "Hoặc tiếp tục dùng Stash trên trình duyệt",
    webHref: "/login?lang=vi",
  },
};

const ICON: Record<OS, typeof Laptop> = { mac: Laptop, windows: Monitor };

function detectOS(): OS | null {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|Android/i.test(ua)) return null; // phones: no desktop app to offer
  if (/Mac/i.test(ua)) return "mac";
  if (/Win/i.test(ua)) return "windows";
  return null;
}

export function Download({ lang }: { lang: "en" | "vi" }) {
  const c = COPY[lang];
  const [os, setOs] = useState<OS | null>(null);
  useEffect(() => setOs(detectOS()), []);
  // Macs: Apple silicon first (every Mac sold since 2020); browsers don't reliably say which, so both are offered.
  const primary = os ? c.items.filter((i) => i.os === os) : [];
  const rest = c.items.filter((i) => !primary.includes(i));

  return (
    <main className="mx-auto max-w-[860px] px-5 pb-24 pt-10">
      <Link href={c.backHref} className="text-[13px] text-muted hover:text-fg">
        {c.back}
      </Link>
      <div className="mt-8 flex items-center gap-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon.svg" alt="" width={56} height={56} className="rounded-[24%] ring-1 ring-fg/[0.12]" />
        <h1 className="text-[34px] font-bold leading-tight tracking-[-0.03em]">{c.title}</h1>
      </div>
      <p className="mt-4 max-w-[640px] text-[15.5px] leading-relaxed text-muted">{c.intro}</p>

      {primary.length > 0 && (
        <div className="mt-8 flex flex-wrap gap-2.5">
          {primary.map((i, n) => (
            <a
              key={i.href}
              href={i.href}
              className={
                n === 0
                  ? "press inline-flex h-12 items-center gap-2.5 rounded-full bg-fg px-6 text-[15px] font-semibold text-bg hover:bg-fg/90"
                  : "press inline-flex h-12 items-center gap-2.5 rounded-full border border-fg/[0.14] bg-fg/[0.04] px-6 text-[15px] font-medium hover:bg-fg/[0.08]"
              }
            >
              <DownloadIcon size={17} /> {n === 0 ? `${c.recommended} ${i.label}` : i.label}
            </a>
          ))}
        </div>
      )}

      <h2 className="mt-12 text-[13px] font-semibold uppercase tracking-[0.08em] text-faint">{primary.length ? c.others : c.recommended}</h2>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {rest.map((i) => {
          const Icon = ICON[i.os];
          return (
            <a key={i.href} href={i.href} className="press flex items-center gap-3.5 rounded-[14px] border border-fg/[0.1] bg-fg/[0.02] p-4 hover:border-fg/25 hover:bg-fg/[0.04]">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] bg-fg/[0.06]">
                <Icon size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-semibold">{i.label}</span>
                <span className="block text-[12.5px] text-muted">{i.sub}</span>
              </span>
              <DownloadIcon size={16} className="text-faint" />
            </a>
          );
        })}
      </div>

      <div className="mt-12 grid gap-6 sm:grid-cols-3">
        {c.features.map(([t, d]) => (
          <div key={t}>
            <p className="text-[15px] font-semibold tracking-[-0.01em]">{t}</p>
            <p className="mt-1 text-[13.5px] leading-relaxed text-muted">{d}</p>
          </div>
        ))}
      </div>

      <div className="mt-12 rounded-[16px] border border-fg/[0.09] bg-fg/[0.03] p-5">
        <p className="text-[14px] font-semibold">{c.firstRun}</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-[13.5px] leading-relaxed text-muted">
          {c.firstRunText.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>

      <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-[13.5px]">
        <a href={REPO} className="text-muted underline-offset-4 hover:text-fg hover:underline">
          {c.source}
        </a>
        <Link href={c.webHref} className="text-muted underline-offset-4 hover:text-fg hover:underline">
          {c.web}
        </Link>
      </div>
    </main>
  );
}
