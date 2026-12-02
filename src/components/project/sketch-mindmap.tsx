"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import {
  BookOpen, Boxes, Camera, Check, Container, Copy, Database, Download, FileSpreadsheet, FileText, Folder, GitBranch, Globe, HardDrive,
  Hash, KeyRound, Laptop, Loader2, Lock, Mail, MessageSquare, Minus, PenLine, PenTool, Plus, Presentation, Rocket, Server, Shield,
  SquareKanban, StickyNote, Terminal, X, type LucideIcon,
} from "lucide-react";
import { parseBulk, safeHref } from "@/lib/parse";
import { parseBlocks, stripMarkup } from "@/lib/markdown";
import type { Item, Project, VaultEntry } from "@/lib/api";
import { ProjectIcon } from "../project-icon";
import {
  BooksAndCoffee, Bulb, CheckBox, CloudShape, CurvedArrow, DoodleIcon, LaptopFrame, Padlock, PaperClip, SmallArrow, Target, Tick, Warn,
} from "./doodles";

/* ================================================================== */
/* Icon guessing (generic icons only — no brand logos)                 */
/* ================================================================== */

const RULES: [RegExp, LucideIcon][] = [
  [/figma\.com|\bfigma\b/, PenTool],
  [/docs\.google\.com\/spreadsheets|\.xlsx?\b|\bexcel\b|\bsheet/, FileSpreadsheet],
  [/docs\.google\.com\/presentation|\bslides?\b|\.pptx?\b/, Presentation],
  [/docs\.google\.com\/document|\.docx?\b/, FileText],
  [/drive\.google|dropbox|onedrive|\bdrive\b/, HardDrive],
  [/github|gitlab|bitbucket|sourceapp|\bgit\b|\.git\b|\brepos?\b|merge request|pull request/, GitBranch],
  [/docker|container|registry/, Container],
  [/k8s|kubernetes|kubectl|helm|rancher|argocd/, Boxes],
  [/postgres|mysql|mongo|redis|sqlserver|oracle|database|\bdb\b/, Database],
  [/jira|kanban|trello|\bboard\b|ticket/, SquareKanban],
  [/slack|teams|discord|telegram|\bchat\b/, MessageSquare],
  [/mailto:|smtp|\bmail\b|@[a-z0-9-]+\.[a-z]/, Mail],
  [/wiki|confluence|notion|readme|documentation|\bdocs?\b/, BookOpen],
  [/localhost|127\.0\.0\.1/, Laptop],
  [/\b\d{1,3}(\.\d{1,3}){3}\b|\bserver\b|\bssh\b|\bvpn\b|\bdev[-.]|staging|\bprod\b|\benv\b|environment/, Server],
  [/\bsso\b|oauth|\bauth|login|client.?id|redirect/, Shield],
  [/deploy|\bci\b|\bcd\b|pipeline|release|\bbuild\b|rollout/, Rocket],
];
const guessIcon = (hay: string): LucideIcon | null => {
  const s = hay.toLowerCase();
  for (const [re, Icon] of RULES) if (re.test(s)) return Icon;
  return null;
};
const SECTION_RULES: [RegExp, LucideIcon][] = [
  [/repo|source|\bgit/, GitBranch], [/env|server|infra|host/, Server], [/design|figma|ui|ux|flow/, PenTool], [/doc|wiki|guide|spec/, BookOpen],
  [/deploy|release|ci|pipeline|build/, Rocket], [/db|data/, Database], [/sso|auth|key|secret|credential/, Lock], [/image|screen|shot|photo/, Camera],
  [/excel|sheet|report/, FileSpreadsheet],
];

/* ================================================================== */
/* Synthesis: every item -> sections of leaves                          */
/* ================================================================== */

// Pencil colours from the sample: blue, green, purple, peach, yellow, pink, teal
const PALETTE = [
  { ink: "#2563eb", mk: "#bfdbfe" },
  { ink: "#15803d", mk: "#bbf7d0" },
  { ink: "#7c3aed", mk: "#ddd6fe" },
  { ink: "#c2410c", mk: "#fed7aa" },
  { ink: "#a16207", mk: "#fde68a" },
  { ink: "#be185d", mk: "#fbcfe8" },
  { ink: "#0e7490", mk: "#a5f3fc" },
];
const MAX_LEAVES = 40;

type Leaf = {
  kind: "link" | "text" | "code" | "secret" | "heading";
  depth: 0 | 1;
  label?: string;
  text: string;
  href?: string;
  copy?: string;
  icon: LucideIcon;
  arrow?: boolean;
};
type Section = { key: string; title: string; color: (typeof PALETTE)[number]; icon: LucideIcon; leaves: Leaf[]; images: Item[]; more: number; diagram: boolean };

const clean = (s: string) => s.replace(/\*\*|__/g, "").trim();
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
const URL_IN_TEXT = /(https?:\/\/[^\s)]+|(?:www\.)[^\s)]+)/i;
const SECRET_LABEL = /(secret|password|passwd|\bpass\b|pwd|token|api[\s_-]?key|private[\s_-]?key|credential)/i;
const looksLikeToken = (v: string) => !/\s/.test(v) && v.length >= 32 && /^[A-Za-z0-9+/=_\-.]+$/.test(v) && !/^https?:/i.test(v) && /\d/.test(v) && /[A-Z]/.test(v);
const host = (href: string) => new URL(href).host.replace(/^www\./, "");

function shortUrl(href: string) {
  const u = new URL(href);
  const path = (u.pathname === "/" ? "" : u.pathname) + u.search;
  return host(href) + (path.length > 30 ? "/…" + path.slice(-22) : path);
}

function linkLeaf(href: string, label: string | undefined, rest: string, depth: 0 | 1): Leaf {
  return { kind: "link", depth, label, text: shortUrl(href) + (rest ? ` — ${rest}` : ""), href, copy: href, icon: guessIcon(`${href} ${label ?? ""} ${rest}`) ?? Globe };
}

function lineLeaf(rawLabel: string, rawValue: string, depth: 0 | 1, secretHint = false): Leaf {
  const label = clean(rawLabel) || undefined;
  const value = clean(rawValue);
  if (secretHint || (label && SECRET_LABEL.test(label)) || looksLikeToken(value)) {
    return { kind: "secret", depth, label: label ?? "Secret", text: "hidden — keep it in the vault", icon: KeyRound };
  }
  const m = value.match(URL_IN_TEXT);
  if (m) {
    const href = safeHref(m[1]);
    if (href) return linkLeaf(href, label, clean(value.replace(m[1], "").replace(/^[\s\-–—:]+|[\s\-–—:]+$/g, "")), depth);
  }
  const bare = /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?(\/\S*)?$/i.test(value) ? safeHref(value) : null;
  if (bare) return linkLeaf(bare, label, "", depth);
  const arrow = /^(->|→|=>)\s*/.test(value);
  const text = value.replace(/^(->|→|=>)\s*/, "").replace(/^[-•*]\s+/, "");
  return { kind: "text", depth, label, text: clip(text, 160), copy: text, arrow, icon: guessIcon(`${label ?? ""} ${text}`) ?? StickyNote };
}

function itemLeaves(i: Item): Leaf[] {
  if (i.type === "link") {
    const href = safeHref(i.content);
    return [href ? linkLeaf(href, i.label || undefined, "", 0) : lineLeaf(i.label, i.content, 0)];
  }
  if (i.type === "code") {
    const lines = i.content.split("\n").filter((l) => l.trim());
    return [{ kind: "code", depth: 0, label: i.label || "Code", text: clip(lines[0] ?? "", 56) + (lines.length > 1 ? ` (+${lines.length - 1})` : ""), copy: i.content, icon: Terminal }];
  }
  // Fenced ```code``` blocks become code leaves; the text around them is processed line by line.
  const blocks = parseBlocks(i.content);
  if (blocks.some((b) => b.type === "code")) {
    const out: Leaf[] = [];
    if (i.label) out.push({ kind: "heading", depth: 0, text: clean(i.label), icon: guessIcon(i.label) ?? Hash });
    const depth: 0 | 1 = i.label ? 1 : 0;
    for (const b of blocks) {
      if (b.type === "code") {
        const lines = b.code.split("\n").filter((l) => l.trim());
        out.push({ kind: "code", depth, label: b.lang || "Code", text: clip(lines[0] ?? "", 56) + (lines.length > 1 ? ` (+${lines.length - 1})` : ""), copy: b.code, icon: Terminal });
      } else {
        for (const r of parseBulk(stripMarkup(b.value))) {
          const href = r.type === "link" ? safeHref(r.content) : null;
          out.push(href ? linkLeaf(href, r.label || undefined, "", depth) : lineLeaf(r.label, r.content, depth, r.secret));
        }
      }
    }
    return out;
  }
  const lines = stripMarkup(i.content).split("\n").map(clean).filter(Boolean);
  if (lines.length <= 1) return [lineLeaf(i.label, lines[0] ?? "", 0)];
  const out: Leaf[] = [];
  const heading = i.label || (!URL_IN_TEXT.test(lines[0]) && lines[0].length < 60 ? lines.shift()! : "");
  if (heading) out.push({ kind: "heading", depth: 0, text: clean(heading), icon: guessIcon(heading) ?? Hash });
  const depth: 0 | 1 = heading ? 1 : 0;
  let sub = "";
  for (const r of parseBulk(lines.join("\n"))) {
    if (r.section && r.section !== sub) {
      sub = r.section;
      out.push({ kind: "heading", depth, text: clean(sub).replace(/:$/, ""), icon: guessIcon(sub) ?? Hash });
    }
    const href = r.type === "link" ? safeHref(r.content) : null;
    out.push(href ? linkLeaf(href, r.label || undefined, "", depth) : lineLeaf(r.label, r.content, depth, r.secret));
  }
  return out;
}

function sectionIcon(title: string, leaves: Leaf[]): LucideIcon {
  const t = title.toLowerCase();
  for (const [re, Icon] of SECTION_RULES) if (re.test(t)) return Icon;
  const tally = new Map<LucideIcon, number>();
  for (const l of leaves) if (l.icon !== StickyNote && l.icon !== Hash && l.icon !== Globe) tally.set(l.icon, (tally.get(l.icon) ?? 0) + 1);
  return [...tally.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? Folder;
}

export function buildSketch(project: Project, items: Item[], secrets: VaultEntry[], locked: boolean, secretCount: number) {
  const order: string[] = [];
  for (const i of [...items].sort((a, b) => a.position - b.position)) if (!order.includes(i.section)) order.push(i.section);

  const sections: Section[] = [];
  const looseImages: Item[] = [];
  order.forEach((sec) => {
    const list = items.filter((i) => i.section === sec).sort((a, b) => Number(b.pinned) - Number(a.pinned) || a.position - b.position);
    const notes = list.filter((i) => i.type !== "image");
    const images = list.filter((i) => i.type === "image");
    looseImages.push(...images);
    if (!notes.length) return;
    const leaves = notes.flatMap(itemLeaves);
    const links = leaves.filter((l) => l.kind === "link").length;
    const title = sec || (order.filter(Boolean).length ? "General" : "Notes & links");
    sections.push({
      key: "s:" + sec,
      title,
      color: PALETTE[sections.length % PALETTE.length],
      icon: sectionIcon(title, leaves),
      leaves: leaves.slice(0, MAX_LEAVES),
      images: [],
      more: Math.max(0, leaves.length - MAX_LEAVES),
      // Link-heavy, flat sections read best as a tile diagram (middle column), like the sample's container blocks.
      diagram: links >= 2 && links / leaves.length >= 0.6 && leaves.every((l) => l.depth === 0) && leaves.length <= 9,
    });
  });
  // Keep both columns populated.
  if (sections.length > 1 && sections.every((s) => s.diagram)) sections[sections.length - 1].diagram = false;
  if (sections.length > 1 && !sections.some((s) => s.diagram)) {
    const best = [...sections].sort((a, b) => b.leaves.filter((l) => l.href).length - a.leaves.filter((l) => l.href).length)[0];
    if (best.leaves.some((l) => l.href) && best.leaves.length <= 9 && best.leaves.every((l) => l.depth === 0)) best.diagram = true;
  }

  const allLeaves = sections.flatMap((s) => s.leaves);
  const pinned = items.filter((i) => i.pinned && i.type !== "image").flatMap((i) => itemLeaves(i).slice(0, 1));
  const keyLinks = (pinned.length ? pinned : allLeaves.filter((l) => l.kind === "link")).slice(0, 6);

  const domains = new Map<string, number>();
  for (const l of allLeaves) if (l.href) domains.set(host(l.href), (domains.get(host(l.href)) ?? 0) + 1);
  const topDomains = [...domains.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const hidden = allLeaves.filter((l) => l.kind === "secret").length;
  const stats = {
    links: allLeaves.filter((l) => l.kind === "link").length,
    notes: allLeaves.filter((l) => l.kind === "text" || l.kind === "code").length,
    images: items.filter((i) => i.type === "image").length,
    secrets: secretCount,
  };

  const credentials = locked
    ? []
    : secrets.map((s) => ({
        title: s.title,
        sub: s.kind === "note" ? "secure note" : s.username ? `user: ${s.username}` : "password only",
        icon: guessIcon(`${s.title} ${s.url}`) ?? KeyRound,
      }));

  // Auto-written conclusion (the sample's "Kết luận" cloud).
  const parts: string[] = [];
  parts.push(
    `${project.name} keeps ${stats.links} link${stats.links === 1 ? "" : "s"} and ${stats.notes} note${stats.notes === 1 ? "" : "s"}${stats.images ? `, plus ${stats.images} screenshot${stats.images === 1 ? "" : "s"}` : ""} across ${sections.length} section${sections.length === 1 ? "" : "s"}.`,
  );
  if (topDomains[0]) parts.push(`Most work happens on ${topDomains[0][0]}${topDomains[1] ? ` and ${topDomains[1][0]}` : ""}.`);
  if (pinned.length) parts.push(`Start with the pinned ${pinned[0].label ?? "link"}.`);
  if (hidden) parts.push(`${hidden} secret-looking value${hidden === 1 ? " is" : "s are"} sitting in plain notes — move ${hidden === 1 ? "it" : "them"} to the vault.`);
  else if (secretCount) parts.push(`${secretCount} credential${secretCount === 1 ? " is" : "s are"} safely encrypted in the vault.`);

  // Balance the two content columns: move trailing text sections to the middle while the left runs long.
  const left = sections.filter((s) => !s.diagram);
  const middle = sections.filter((s) => s.diagram);
  const moved: Section[] = [];
  const weightText = (x: Section) => 2.5 + x.leaves.length;
  const weightDiagram = (x: Section) => 3 + Math.ceil(x.leaves.length / 2) * 2.6;
  let lw = left.reduce((a, x) => a + weightText(x), 0);
  let mw = middle.reduce((a, x) => a + weightDiagram(x), 0) + (looseImages.length ? 8 : 0) + (sections.length > 1 ? 7 : 0);
  while (left.length > 1) {
    const last = left[left.length - 1];
    if (lw - weightText(last) < mw + weightText(last)) break;
    left.pop();
    moved.unshift(last);
    lw -= weightText(last);
    mw += weightText(last);
  }

  return {
    left,
    middle,
    moved,
    sections,
    looseImages,
    keyLinks,
    keyIsPinned: pinned.length > 0,
    credentials,
    topDomains,
    hidden,
    stats,
    summary: parts.join(" "),
    updated: items.reduce((m, i) => (i.updatedAt > m ? i.updatedAt : m), ""),
  };
}

/* ================================================================== */
/* Modal                                                               */
/* ================================================================== */

const ZOOMS = [0.6, 0.75, 0.9, 1, 1.15, 1.3];

export function SketchMindmap({
  open,
  onClose,
  project,
  items,
  secrets,
  locked,
  secretCount,
}: {
  open: boolean;
  onClose: () => void;
  project: Project;
  items: Item[];
  secrets: VaultEntry[];
  locked: boolean;
  secretCount: number;
}) {
  const sk = useMemo(() => buildSketch(project, items, secrets, locked, secretCount), [project, items, secrets, locked, secretCount]);
  const [zoom, setZoom] = useState(1);
  const [lightbox, setLightbox] = useState<Item | null>(null);
  const [exporting, setExporting] = useState(false);
  const sheetRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (lightbox) setLightbox(null);
        else onClose();
        return;
      }
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.key === "=" || e.key === "+") {
        e.preventDefault();
        setZoom((z) => ZOOMS[Math.min(ZOOMS.length - 1, ZOOMS.indexOf(z) + 1)]);
      } else if (e.key === "-") {
        e.preventDefault();
        setZoom((z) => ZOOMS[Math.max(0, ZOOMS.indexOf(z) - 1)]);
      }
    };
    window.addEventListener("keydown", onKey);
    // Lock the page behind the sheet; only the sheet's own scroller moves.
    const html = document.documentElement;
    const prev = [document.body.style.overflow, html.style.overflow];
    document.body.style.overflow = "hidden";
    html.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev[0];
      html.style.overflow = prev[1];
    };
  }, [open, onClose, lightbox]);

  async function exportPng() {
    if (!sheetRef.current) return;
    setExporting(true);
    try {
      const { toPng } = await import("html-to-image");
      const url = await toPng(sheetRef.current, {
        pixelRatio: 2,
        backgroundColor: "#f8f4ea",
        // html-to-image drops the paper's grain background-image (and with it the colour) — paint flat paper.
        style: { zoom: "1", animation: "none", backgroundImage: "none", backgroundColor: "#f8f4ea" },
        filter: (node) => !(node instanceof HTMLElement && node.dataset.noexport !== undefined),
      });
      const a = document.createElement("a");
      a.href = url;
      a.download = `${project.name.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase()}-sketch.png`;
      a.click();
    } finally {
      setExporting(false);
    }
  }

  if (!open) return null;
  const total = items.length + secretCount;
  const statLine = [
    sk.stats.links && `${sk.stats.links} link${sk.stats.links > 1 ? "s" : ""}`,
    sk.stats.notes && `${sk.stats.notes} note${sk.stats.notes > 1 ? "s" : ""}`,
    sk.stats.images && `${sk.stats.images} image${sk.stats.images > 1 ? "s" : ""}`,
    sk.stats.secrets && `${sk.stats.secrets} secret${sk.stats.secrets > 1 ? "s" : ""}`,
  ].filter(Boolean) as string[];
  const hasMiddle = sk.middle.length > 0 || sk.moved.length > 0 || sk.looseImages.length > 0 || sk.sections.length > 1;
  const leftNumbers = sk.left.map((_, i) => i + 1);
  const midNumbers = sk.middle.map((_, i) => sk.left.length + i + 1);
  const movedNumbers = sk.moved.map((_, i) => sk.left.length + sk.middle.length + i + 1);

  return createPortal(
    // Full-screen sheet; only the inner area scrolls.
    <div className="paper fixed inset-0 z-50 flex flex-col overscroll-none" role="dialog" aria-modal aria-label={`Sketch of ${project.name}`}>
      <svg width="0" height="0" className="absolute" aria-hidden>
        <filter id="sketchy">
          <feTurbulence type="fractalNoise" baseFrequency="0.025" numOctaves="3" seed="7" />
          <feDisplacementMap in="SourceGraphic" scale="3" />
        </filter>
      </svg>

      {/* Toolbar */}
      <div className="flex shrink-0 items-center gap-2 border-b border-dashed border-ink/20 px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] font-sans text-ink sm:px-5">
        <PenLine size={16} className="shrink-0" />
        <span className="text-[14px] font-semibold">Sketch mode</span>
        <span className="hidden truncate text-[12.5px] text-ink-muted md:inline">· auto-drawn from {total} item{total === 1 ? "" : "s"} in {project.name}</span>
        <div className="ml-auto flex items-center gap-0.5">
          <TbBtn label="Zoom out" onClick={() => setZoom((z) => ZOOMS[Math.max(0, ZOOMS.indexOf(z) - 1)])}><Minus size={15} /></TbBtn>
          <button onClick={() => setZoom(1)} className="hidden h-8 w-12 rounded-full text-[12px] tabular-nums text-ink-muted hover:bg-black/5 sm:block">{Math.round(zoom * 100)}%</button>
          <TbBtn label="Zoom in" onClick={() => setZoom((z) => ZOOMS[Math.min(ZOOMS.length - 1, ZOOMS.indexOf(z) + 1)])}><Plus size={15} /></TbBtn>
          <span className="mx-1 h-5 w-px bg-ink/15" />
          <button onClick={exportPng} disabled={exporting || total === 0} className="press flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium hover:bg-black/5 disabled:opacity-40">
            {exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} <span className="hidden sm:inline">PNG</span>
          </button>
          <TbBtn label="Close sketch" onClick={onClose}><X size={18} /></TbBtn>
        </div>
      </div>

      <div className="scroll-thin min-h-0 flex-1 overflow-auto overscroll-contain">
        <article ref={sheetRef} style={{ zoom }} className="paper animate-pop mx-auto max-w-[1560px] px-5 pb-10 pt-6 !shadow-none sm:px-10 sm:pt-8">
          {total === 0 ? (
            <Empty />
          ) : (
            <div className="grid gap-x-10 gap-y-8 xl:grid-cols-[minmax(0,1fr)_minmax(300px,0.34fr)]">
              {/* ===== Main: header + two columns ===== */}
              <div className="min-w-0">
                <header className="mb-8 flex flex-wrap items-start gap-x-6 gap-y-3">
                  <div className="sketch-box thick pencil-fill relative -rotate-2 px-6 py-3 [--mk:#fde68a] [--sk:#1f2937]">
                    <h2 className="flex items-center gap-3 font-marker font-normal text-[32px] font-semibold leading-[1.1] text-[#1e293b] sm:text-[40px]">
                      <ProjectIcon value={project.icon} size={34} strokeWidth={1.7} style={{ filter: "url(#sketchy)" }} />
                      {project.name}
                    </h2>
                  </div>
                  <div className="flex min-w-0 flex-1 items-start gap-2 pt-1">
                    <CurvedArrow className="mt-6 hidden h-10 w-16 shrink-0 -scale-y-100 sm:block" />
                    <p className="max-w-[460px] font-hand text-[20px] leading-snug text-[#334155]">
                      {project.description || `Everything for ${project.name} — links, notes and screenshots on one page.`}
                    </p>
                    <BooksAndCoffee className="ml-auto hidden h-[76px] w-[140px] shrink-0 lg:block" />
                  </div>
                </header>

                <div className={clsx("grid gap-x-10 gap-y-8", hasMiddle && "lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.2fr)]")}>
                  {/* Left: numbered text sections */}
                  <div className="min-w-0 space-y-7">
                    {sk.left.map((s, i) => <NumberedSection key={s.key} s={s} n={leftNumbers[i]} onImage={setLightbox} />)}
                  </div>

                  {/* Middle: tile diagrams, screenshots, project map */}
                  {hasMiddle && (
                    <div className="min-w-0 space-y-8">
                      {sk.middle.length > 0 && (
                        <div className={clsx("grid gap-5", sk.middle.length > 1 && "md:grid-cols-2")}>
                          {sk.middle.map((s, i) => <DiagramGroup key={s.key} s={s} n={midNumbers[i]} />)}
                        </div>
                      )}
                      {sk.looseImages.length > 0 && <Screens images={sk.looseImages} onImage={setLightbox} />}
                      {sk.moved.map((s, i) => <NumberedSection key={s.key} s={s} n={movedNumbers[i]} onImage={setLightbox} />)}
                      <ProjectMap project={project} sections={sk.sections} credentials={secretCount} />
                    </div>
                  )}
                </div>
              </div>

              {/* ===== Right column: boxes ===== */}
              <aside className="min-w-0 space-y-8 xl:pt-2">
                {sk.keyLinks.length > 0 && (
                  <div className="sketch-box thick double relative rotate-[0.6deg] bg-[#fffdf7] px-5 pb-4 pt-5 [--sk:#1f2937]">
                    <PaperClip className="absolute -top-6 right-6 h-14 w-7 rotate-[12deg]" />
                    <h3 className="mb-3 font-marker font-normal text-[22px] text-[#1e293b]">
                      <span className="pencil [--mk:#fde68a]">{sk.keyIsPinned ? "Pinned" : "Key links"}</span>
                    </h3>
                    <ul className="space-y-2.5">
                      {sk.keyLinks.map((l, i) => (
                        <li key={i} className="flex items-start gap-2.5 font-hand text-[17px] leading-snug text-ink">
                          <CheckBox className="mt-0.5 h-5 w-5 shrink-0" />
                          <LeafBody leaf={l} />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {secretCount > 0 && (
                  <div className="sketch-box relative -rotate-[0.5deg] bg-[#fffbeb]/80 px-5 pb-4 pt-4 [--sk:#92400e]">
                    <Padlock className="absolute -right-2 -top-4 h-11 w-10 rotate-[10deg]" />
                    <h3 className="mb-2 font-marker font-normal text-[20px] text-[#1e293b]">
                      <span className="pencil [--mk:#fed7aa]">Credentials</span>
                    </h3>
                    {locked ? (
                      <p className="font-hand text-[16.5px] text-ink-muted">{secretCount} secret{secretCount > 1 ? "s" : ""} in the vault — unlock to see names.</p>
                    ) : (
                      <ul className="space-y-1.5">
                        {sk.credentials.map((c, i) => (
                          <li key={i} className="flex items-start gap-2 font-hand text-[16.5px] leading-snug text-ink">
                            <IconDot icon={c.icon} color="#b45309" />
                            <span><b className="font-marker font-normal text-[15.5px] font-normal">{c.title}</b> <span className="text-ink-muted">· {c.sub}</span></span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                <div className="sketch-box relative rotate-[0.4deg] px-5 pb-4 pt-4 [--sk:#1f2937]">
                  <Target className="absolute -right-3 -top-7 h-16 w-16" />
                  <h3 className="mb-2.5 font-marker font-normal text-[22px] text-[#1e293b]">
                    <span className="pencil [--mk:#fecaca]">Insights</span>
                  </h3>
                  <ul className="space-y-1.5 font-hand text-[16.5px] leading-snug text-ink">
                    {statLine.map((s) => (
                      <li key={s} className="flex items-start gap-2"><Tick className="mt-0.5 h-4 w-4 shrink-0" /> {s}</li>
                    ))}
                    {sk.topDomains.length > 0 && (
                      <li className="flex items-start gap-2">
                        <Tick className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>Most used: {sk.topDomains.map(([d, c]) => `${d} (${c})`).join(", ")}</span>
                      </li>
                    )}
                    {sk.hidden > 0 && (
                      <li className="flex items-start gap-2 text-[#c2410c]">
                        <Warn className="mt-0.5 h-4 w-[18px] shrink-0" /> {sk.hidden} secret-looking value{sk.hidden > 1 ? "s" : ""} hidden from this sketch
                      </li>
                    )}
                  </ul>
                </div>

                <div className="relative px-[17%] pb-[19%] pt-[17%]">
                  <CloudShape className="absolute inset-0 h-full w-full" fill="#fffdf8" />
                  <Bulb className="absolute -right-1 -top-3 h-14 w-12 rotate-[10deg]" />
                  <h3 className="relative mb-1.5 text-center font-marker font-normal text-[24px] text-[#1e293b]">
                    <span className="pencil [--mk:#c7d2fe]">Summary</span>
                  </h3>
                  <p className="relative text-center font-hand text-[15px] leading-snug text-ink">{sk.summary}</p>
                </div>
              </aside>
            </div>
          )}

          <footer className="mt-10 flex flex-wrap items-center justify-between gap-2 font-hand text-[15px] text-ink-muted/80">
            <span className="flex items-center gap-1.5"><Lock size={13} /> Passwords and secret-looking values are never drawn.</span>
            <span>
              sketched {new Date().toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
              {sk.updated && ` · last edit ${new Date(sk.updated).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`}
            </span>
          </footer>
        </article>
      </div>

      {lightbox && (
        <div className="animate-fade fixed inset-0 z-[60] flex flex-col bg-black/80 backdrop-blur-xl" onClick={() => setLightbox(null)}>
          <div className="flex items-center gap-2 p-3 text-white">
            <span className="truncate font-hand text-[18px]">{lightbox.label || "Screenshot"}</span>
            <button onClick={() => setLightbox(null)} className="ml-auto grid h-10 w-10 place-items-center rounded-full hover:bg-white/10" aria-label="Close"><X size={20} /></button>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center p-4">
            <img src={`/api/files/${lightbox.content}`} alt={lightbox.label} className="max-h-full max-w-full rounded-lg object-contain" onClick={(e) => e.stopPropagation()} />
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}

/* ================================================================== */
/* Pieces                                                              */
/* ================================================================== */

function Empty() {
  return (
    <div className="flex flex-col items-center gap-3 py-24 text-center font-hand text-[24px] text-ink-muted">
      <BooksAndCoffee className="h-20 w-36" />
      Nothing to sketch yet — add a few links or notes first.
    </div>
  );
}

function TbBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} aria-label={label} title={label} className="press grid h-8 w-8 place-items-center rounded-full hover:bg-black/5">
      {children}
    </button>
  );
}

function NumberBadge({ n }: { n: number }) {
  return (
    <span className="relative grid h-8 w-8 shrink-0 place-items-center">
      <svg viewBox="0 0 32 32" className="absolute inset-0" aria-hidden>
        <g filter="url(#sketchy)">
          <circle cx="16" cy="16" r="13" fill="#3b6fd8" stroke="#1e3a8a" strokeWidth="1.8" />
        </g>
      </svg>
      <span className="relative font-marker font-normal text-[16px] font-semibold text-white">{n}</span>
    </span>
  );
}

function IconDot({ icon, color }: { icon: LucideIcon; color: string }) {
  return (
    <span className="mt-[2px] grid h-[20px] w-[20px] shrink-0 place-items-center rounded-[52%_48%_55%_45%/47%_55%_45%_53%] border-[1.4px] bg-white/80" style={{ borderColor: color }}>
      <DoodleIcon icon={icon} size={11} color={color} strokeWidth={2.3} />
    </span>
  );
}

/** Left column: "1  Title" with pencil highlight, bullets, orange arrow callouts. */
function NumberedSection({ s, n, onImage }: { s: Section; n: number; onImage: (i: Item) => void }) {
  return (
    <section className="sketch-pop" style={{ animationDelay: `${0.05 * n}s` }}>
      <h3 className="mb-2 flex items-center gap-2.5">
        <NumberBadge n={n} />
        <span className="min-w-0 font-marker font-normal text-[20px] font-semibold leading-tight text-[#1e293b]">
          <span className="pencil" style={{ ["--mk" as string]: s.color.mk }}>{s.title}</span>
        </span>
        <DoodleIcon icon={s.icon} size={22} color={s.color.ink} strokeWidth={1.6} className="ml-1 shrink-0 opacity-80" />
      </h3>
      <ul className="space-y-1 pl-1">
        {s.leaves.map((l, i) => <LeafRow key={i} leaf={l} color={s.color.ink} />)}
      </ul>
      {s.more > 0 && <p className="mt-1 pl-6 font-hand text-[15px] text-ink-muted">+ {s.more} more…</p>}
      {s.images.length > 0 && <Polaroids images={s.images} onImage={onImage} />}
    </section>
  );
}

function LeafRow({ leaf: l, color }: { leaf: Leaf; color: string }) {
  const [copied, setCopied] = useState(false);
  if (l.kind === "heading") {
    return (
      <li className={clsx("flex items-center gap-2 pt-1.5", l.depth && "pl-5")}>
        <DoodleIcon icon={l.icon} size={15} color={color} />
        <span className="font-marker font-normal text-[15px] font-semibold uppercase tracking-wide text-[#1e293b] underline decoration-wavy decoration-1 underline-offset-4" style={{ textDecorationColor: color }}>
          {l.text}
        </span>
      </li>
    );
  }
  const callout = l.arrow || l.kind === "secret";
  return (
    <li className={clsx("group/leaf relative flex items-start gap-2 font-hand text-[17px] leading-[1.3] text-ink", l.depth && "ml-[7px] border-l border-dashed border-ink/25 pl-4")}>
      {callout ? (
        <SmallArrow className="mt-[5px] h-3 w-6 shrink-0" color={l.kind === "secret" ? "#dc2626" : "#ea580c"} />
      ) : (
        <span className="mt-[8px] h-[6px] w-[6px] shrink-0 rounded-full bg-[#1f2937]" />
      )}
      <span className={clsx("min-w-0 flex-1", callout && "pencil [--mk:#fed7aa]")}>
        <LeafBody leaf={l} />
      </span>
      {l.copy && (
        <button
          data-noexport
          onClick={async () => {
            await navigator.clipboard.writeText(l.copy!).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 1200);
          }}
          className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-ink-muted opacity-0 transition hover:bg-black/5 group-hover/leaf:opacity-100"
          aria-label="Copy"
        >
          {copied ? <Check size={13} /> : <Copy size={12} />}
        </button>
      )}
    </li>
  );
}

function LeafBody({ leaf: l }: { leaf: Leaf }) {
  return (
    <span className={clsx("break-words", l.arrow && "text-[#c2410c]", l.kind === "secret" && "text-[#b91c1c]")}>
      {l.label && <span className="mr-1.5 font-marker font-normal text-[16px] text-[#1e293b]">{l.label}:</span>}
      {l.href ? (
        <a href={l.href} target="_blank" rel="noopener noreferrer" title={l.href} className="hand-link">{l.text}</a>
      ) : l.kind === "code" ? (
        <code className="rounded bg-emerald-600/10 px-1 font-mono text-[12.5px]">{l.text}</code>
      ) : (
        l.text
      )}
    </span>
  );
}

/** Middle column: dashed group, pencil-highlighted header, icon tiles (the sample's container blocks). */
function DiagramGroup({ s, n }: { s: Section; n: number }) {
  return (
    <section className="sketch-box dashed sketch-pop relative px-3.5 pb-3.5 pt-3" style={{ ["--sk" as string]: s.color.ink, animationDelay: `${0.05 * n}s` }}>
      <h3 className="mb-3 flex items-center justify-center gap-2 text-center">
        <NumberBadge n={n} />
        <span className="font-marker font-normal text-[18px] text-[#1e293b]">
          <span className="pencil" style={{ ["--mk" as string]: s.color.mk }}>{s.title}</span>
        </span>
      </h3>
      <div className="grid grid-cols-2 gap-2.5">
        {s.leaves.map((l, i) => (
          <a
            key={i}
            href={l.href}
            target={l.href ? "_blank" : undefined}
            rel="noopener noreferrer"
            title={l.href ?? l.text}
            className="sketch-box pencil-fill flex min-w-0 flex-col items-center gap-1 rounded-md px-2 pb-2 pt-2.5 text-center transition hover:-translate-y-0.5"
            style={{ ["--mk" as string]: s.color.mk, ["--sk" as string]: "#1f2937" }}
          >
            <span className="grid h-9 w-9 place-items-center rounded-[10px_12px_9px_13px] border-[1.5px] border-[#1f2937]/70 bg-white/85">
              <DoodleIcon icon={l.icon} size={18} color={s.color.ink} strokeWidth={2} />
            </span>
            <span className="w-full truncate font-marker font-normal text-[13.5px] font-semibold leading-tight text-[#1e293b]">{l.label ?? (l.href ? host(l.href) : l.text)}</span>
            <span className="w-full truncate font-hand text-[13px] leading-none text-ink-muted">{l.href ? host(l.href) : l.kind === "secret" ? "hidden" : clip(l.text, 22)}</span>
          </a>
        ))}
      </div>
      {s.more > 0 && <p className="mt-2 text-center font-hand text-[14px] text-ink-muted">+ {s.more} more</p>}
      <div className="mt-2.5 flex items-center justify-center gap-1.5 rounded-md border-[1.5px] border-[#1f2937]/60 bg-[#e5e7eb]/70 py-1 font-hand text-[14px] text-ink">
        <DoodleIcon icon={s.icon} size={14} /> {s.leaves.length} item{s.leaves.length === 1 ? "" : "s"}
      </div>
    </section>
  );
}

function Polaroids({ images, onImage }: { images: Item[]; onImage: (i: Item) => void }) {
  return (
    <div className="grid grid-cols-3 gap-x-3 gap-y-4 pt-4">
      {images.map((img, i) => (
        <button key={img.id} onClick={() => onImage(img)} style={{ rotate: `${[-2, 1.5, 1, -1.5, 2][i % 5]}deg` }} className="tape relative bg-white p-1.5 pb-0.5 text-left shadow-[0_6px_14px_-6px_rgba(0,0,0,0.35)] transition hover:z-10 hover:scale-[1.04]">
          <img src={`/api/files/${img.content}`} alt={img.label} loading="lazy" className="aspect-[4/3] w-full object-cover" />
          <span className="block truncate px-0.5 py-0.5 text-center font-hand text-[13px] text-ink">{img.label || "screenshot"}</span>
        </button>
      ))}
    </div>
  );
}

/** First screenshot inside a hand-drawn laptop (like the sample's laptop), the rest as polaroids. */
function Screens({ images, onImage }: { images: Item[]; onImage: (i: Item) => void }) {
  const [first, ...rest] = images;
  return (
    <div className="flex flex-wrap items-end gap-6">
      <button onClick={() => onImage(first)} className="relative w-[260px] shrink-0 transition hover:-translate-y-0.5" title={first.label || "Screenshot"}>
        <LaptopFrame className="h-auto w-full" />
        <img src={`/api/files/${first.content}`} alt={first.label} className="absolute left-[13.5%] top-[8.5%] h-[67%] w-[73%] rounded-[2px] object-cover" />
        <span className="mt-1 block text-center font-hand text-[15px] text-ink">{first.label || "screenshot"}</span>
      </button>
      {rest.length > 0 && (
        <div className="min-w-[180px] flex-1">
          <Polaroids images={rest} onImage={onImage} />
        </div>
      )}
    </div>
  );
}

/** The sample's "TOSE" tree: a cloud root with hand-drawn lines down to each section box. */
function ProjectMap({ project, sections, credentials }: { project: Project; sections: Section[]; credentials: number }) {
  const nodes = [
    ...sections.map((s) => {
      const count = s.leaves.filter((l) => l.kind !== "heading").length + s.images.length;
      return { key: s.key, title: s.title, sub: `${count} item${count === 1 ? "" : "s"}`, icon: s.icon, color: s.color };
    }),
    ...(credentials ? [{ key: "cred", title: "Credentials", sub: `${credentials} in vault`, icon: Lock as LucideIcon, color: { ink: "#b45309", mk: "#fde68a" } }] : []),
  ];
  if (nodes.length < 2) return null;
  const rows: (typeof nodes)[] = [];
  for (let i = 0; i < nodes.length; i += 4) rows.push(nodes.slice(i, i + 4));
  const line = "bg-[#1f2937]";
  return (
    <section>
      <h3 className="mb-2 font-marker font-normal text-[18px] text-[#1e293b]">
        <span className="pencil [--mk:#fde68a]">Project map</span>
      </h3>
      <div className="flex flex-col items-center">
        <div className="relative grid h-[70px] min-w-[180px] place-items-center px-9">
          <CloudShape className="absolute inset-0 h-full w-full" fill="#ffffff" />
          <span className="relative flex items-center gap-1.5 font-marker font-normal text-[18px] text-[#1e293b]">
            <ProjectIcon value={project.icon} size={16} style={{ filter: "url(#sketchy)" }} /> {project.name}
          </span>
        </div>
        {rows.map((row, r) => (
          <div key={r} className="w-full">
            <div className={clsx("mx-auto h-5 w-[2px]", line)} />
            <div className="relative grid gap-3" style={{ gridTemplateColumns: `repeat(${row.length}, minmax(0, 1fr))` }}>
              {row.length > 1 && <div className={clsx("absolute top-0 h-[2px]", line)} style={{ left: `${50 / row.length}%`, right: `${50 / row.length}%` }} />}
              {row.map((node) => (
                <div key={node.key} className="flex min-w-0 flex-col items-center">
                  <div className={clsx("h-3.5 w-[2px]", line)} />
                  <svg viewBox="0 0 10 6" className="-mt-[1px] mb-0.5 h-2 w-3" aria-hidden>
                    <path d="M1 1 L5 5 L9 1" fill="none" stroke="#1f2937" strokeWidth="1.6" strokeLinecap="round" />
                  </svg>
                  <div className="sketch-box pencil-fill w-full px-2 py-1.5 text-center" style={{ ["--mk" as string]: node.color.mk, ["--sk" as string]: node.color.ink }}>
                    <div className="flex items-center justify-center gap-1 font-marker font-normal text-[13.5px] font-semibold leading-tight text-[#1e293b]">
                      <DoodleIcon icon={node.icon} size={13} color={node.color.ink} /> <span className="truncate">{node.title}</span>
                    </div>
                    <div className="font-hand text-[13px] leading-tight text-ink-muted">({node.sub})</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
