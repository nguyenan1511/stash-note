"use client";

import { useState } from "react";
import { mutate } from "swr";
import clsx from "clsx";
import { Check, ChevronLeft, Copy, ExternalLink, Link2, Pencil, Pin, Plus, Trash2 } from "lucide-react";
import { api, type Item, type Project } from "@/lib/api";
import { safeHref } from "@/lib/parse";
import { Favicon, hostOf, useLinkMeta } from "../link-meta";
import { ProjectIcon } from "../project-icon";
import { Button, Modal } from "../ui/primitives";
import { useCopy, useToast } from "../ui/toast";

export type LinkItem = Item & { project?: Pick<Project, "id" | "name" | "icon" | "color"> };

/** "docs.lumen.example.com/api/v2" — host plus a readable path, no scheme, no trailing slash. */
function urlLine(href: string) {
  try {
    const u = new URL(href);
    const path = decodeURIComponent(u.pathname + u.search).replace(/\/$/, "");
    return u.host.replace(/^www\./, "") + path;
  } catch {
    return href;
  }
}

/** Refresh every list a link shows up in. */
export function refreshLinks(projectId?: string) {
  mutate("/api/links");
  if (projectId) mutate(`/api/projects/${projectId}`);
  mutate("/api/projects");
}

/**
 * Links as a plain list: favicon, title, address (and project). One click opens the page in a new tab;
 * copy / edit / delete sit on the right on hover.
 */
export function LinkList({ groups, showProject, showSection = true }: { groups: { title: string; items: LinkItem[] }[]; showProject?: boolean; showSection?: boolean }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<LinkItem | null>(null);
  const toast = useToast();

  return (
    <>
      {groups.map((g) => (
        <section key={g.title || "_"} className="pb-2">
          {g.title && (
            <h2 className="sticky top-0 z-[2] flex items-center gap-1.5 bg-pane-solid/80 px-3 pb-1 pt-2.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-faint backdrop-blur">
              {g.title} <span className="font-normal tabular-nums">{g.items.length}</span>
            </h2>
          )}
          <ul className="px-1.5">
            {g.items.map((l) => (
              editing === l.id ? (
                <LinkEditRow key={l.id} link={l} onClose={() => setEditing(null)} />
              ) : (
                <LinkRow key={l.id} link={l} showProject={showProject} showSection={showSection} onEdit={() => setEditing(l.id)} onDelete={() => setDeleting(l)} />
              )
            ))}
          </ul>
        </section>
      ))}

      <Modal open={!!deleting} onClose={() => setDeleting(null)} title="Delete link?">
        <p className="text-sm text-muted">“{deleting && (deleting.label || urlLine(deleting.content))}” will be deleted on every device.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button onClick={() => setDeleting(null)}>Cancel</Button>
          <Button
            variant="danger"
            onClick={async () => {
              const l = deleting;
              setDeleting(null);
              if (!l) return;
              try {
                await api(`/api/items/${l.id}`, { method: "DELETE" });
                toast("Link deleted");
              } catch (e) {
                toast((e as Error).message, "error");
              }
              refreshLinks(l.projectId);
            }}
          >
            Delete
          </Button>
        </div>
      </Modal>
    </>
  );
}

function LinkRow({ link, showProject, showSection, onEdit, onDelete }: { link: LinkItem; showProject?: boolean; showSection?: boolean; onEdit: () => void; onDelete: () => void }) {
  const href = safeHref(link.content);
  const { data: meta } = useLinkMeta(href);
  const copy = useCopy();
  const [copied, setCopied] = useState(false);
  const title = link.label || meta?.title || (href ? hostOf(href) : link.content);
  // with a label, the page's own title (when previews are on) adds context
  const subtitle = link.label && meta?.title && meta.title !== link.label ? meta.title : "";
  const act = (fn: () => void) => (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    fn();
  };
  const iconBtn = "grid h-8 w-8 place-items-center rounded-[8px] text-faint transition hover:bg-fg/[0.08] hover:text-fg";

  return (
    <li>
      <a
        href={href ?? undefined}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => !href && e.preventDefault()}
        className={clsx(
          "group relative flex items-center gap-3 rounded-[12px] px-2.5 py-2.5 transition-colors hover:bg-fg/[0.045] focus-visible:bg-fg/[0.06] focus-visible:outline-none",
          !href && "cursor-default opacity-70",
        )}
        title={href ?? "Not a valid web address"}
      >
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[11px] border border-line bg-elevated shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
          {href ? <Favicon url={href} size={20} /> : <ExternalLink size={16} className="text-faint" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            {link.pinned && <Pin size={11} className="shrink-0 text-faint" />}
            <span className="truncate text-[14.5px] font-semibold leading-snug">{title}</span>
          </span>
          {subtitle && <span className="block truncate text-[12.5px] leading-snug text-muted">{subtitle}</span>}
          <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12.5px] leading-snug text-faint">
            <span className="truncate">{href ? urlLine(href) : link.content}</span>
            {showProject && link.project && (
              <>
                <span aria-hidden>·</span>
                <span className="flex shrink-0 items-center gap-1 text-muted">
                  <ProjectIcon value={link.project.icon} color={link.project.color} size={11} /> {link.project.name}
                </span>
              </>
            )}
            {showSection && link.section && (
              <span className="hidden shrink-0 rounded-full bg-fg/[0.06] px-1.5 py-px text-[11px] text-muted sm:inline">{link.section}</span>
            )}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-0.5 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-visible:opacity-100">
          <button
            type="button"
            aria-label="Copy link"
            title="Copy link"
            className={iconBtn}
            onClick={act(() => {
              copy(href ?? link.content, "Link copied");
              setCopied(true);
              setTimeout(() => setCopied(false), 1200);
            })}
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
          </button>
          <button type="button" aria-label="Edit link" title="Edit" className={iconBtn} onClick={act(onEdit)}>
            <Pencil size={15} />
          </button>
          <button type="button" aria-label="Delete link" title="Delete" className={clsx(iconBtn, "hover:text-danger")} onClick={act(onDelete)}>
            <Trash2 size={15} />
          </button>
        </span>
        <ExternalLink size={14} className="hidden shrink-0 text-faint md:block md:group-hover:hidden" aria-hidden />
      </a>
    </li>
  );
}

/** Edit a link in place: title, address, section, pin. Enter saves, Esc cancels. */
function LinkEditRow({ link, onClose }: { link: LinkItem; onClose: () => void }) {
  const toast = useToast();
  const [label, setLabel] = useState(link.label);
  const [url, setUrl] = useState(link.content);
  const [section, setSection] = useState(link.section);
  const [pinned, setPinned] = useState(link.pinned);
  const [busy, setBusy] = useState(false);
  const href = safeHref(url.trim());
  const field = "h-9 w-full rounded-[9px] border border-line bg-panel px-2.5 text-[14px] outline-none transition placeholder:text-faint focus:border-accent/50 focus:ring-4 focus:ring-accent/10";

  return (
    <li className="my-1 rounded-[14px] border border-accent/30 bg-elevated p-2.5 shadow-[0_6px_20px_-10px_rgb(0_0_0/0.2)]">
      <form
        onKeyDown={(e) => e.key === "Escape" && onClose()}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!href) return;
          setBusy(true);
          try {
            await api(`/api/items/${link.id}`, { method: "PATCH", json: { type: "link", label: label.trim(), content: url.trim(), section: section.trim(), pinned } });
            refreshLinks(link.projectId);
            toast("Link saved");
            onClose();
          } catch (err) {
            toast((err as Error).message, "error");
          } finally {
            setBusy(false);
          }
        }}
        className="flex items-start gap-3"
      >
        <span className="mt-0.5 grid h-10 w-10 shrink-0 place-items-center rounded-[11px] border border-line bg-panel">
          {href ? <Favicon url={href} size={20} /> : <Link2 size={16} className="text-faint" />}
        </span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Title (optional)" autoFocus className={clsx(field, "font-semibold")} />
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" inputMode="url" className={clsx(field, "text-[13px]", !href && url.trim() && "border-danger/60")} />
          <div className="flex flex-wrap items-center gap-2">
            <input value={section} onChange={(e) => setSection(e.target.value)} placeholder="Section" className={clsx(field, "h-8 !w-44 text-[13px]")} />
            <label className="flex items-center gap-1.5 text-[13px] text-muted">
              <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" /> Pin
            </label>
            <span className="ml-auto flex gap-1.5">
              <Button type="button" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" size="sm" variant="primary" loading={busy} disabled={!href}>
                Save
              </Button>
            </span>
          </div>
        </div>
      </form>
    </li>
  );
}

/**
 * The project's links in the note window's right pane (the "Links" entry of the note list): paste to add,
 * one click opens, edit in place.
 */
export function LinkPanel({ links, projectId, onBack }: { links: LinkItem[]; projectId: string; onBack?: () => void }) {
  const toast = useToast();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const groups = (() => {
    const by = new Map<string, LinkItem[]>();
    for (const l of sortLinks(links)) by.set(l.section, [...(by.get(l.section) ?? []), l]);
    return [...by.entries()]
      .sort((a, b) => (a[0] ? (b[0] ? a[0].localeCompare(b[0]) : -1) : 1))
      .map(([title, items]) => ({ title: title || (by.size > 1 ? "No section" : ""), items }));
  })();

  const add = async () => {
    const parts = draft.split(/\s+/).map((x) => x.trim()).filter(Boolean);
    const urls = parts.map((x) => (/^[a-z][\w+.-]*:\/\//i.test(x) ? x : `https://${x}`)).filter((x) => safeHref(x));
    if (!urls.length) return toast("Paste a web address, like https://example.com", "error");
    setBusy(true);
    try {
      for (const u of urls) await api(`/api/projects/${projectId}/items`, { method: "POST", json: { type: "link", content: u, label: "", section: "" } });
      setDraft("");
      refreshLinks(projectId);
      toast(urls.length > 1 ? `${urls.length} links added` : "Link added");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        {onBack && (
          <button onClick={onBack} className="press -ml-1 grid h-9 w-9 place-items-center rounded-[8px] md:hidden" aria-label="Back">
            <ChevronLeft size={22} />
          </button>
        )}
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] bg-accent-soft text-accent">
          <Link2 size={16} />
        </span>
        <div className="mr-2 leading-tight">
          <div className="text-[15px] font-semibold">Links</div>
          <div className="text-[12px] text-faint">{links.length} saved · click to open</div>
        </div>
        <form
          className="relative ml-auto min-w-0 flex-1 md:max-w-sm"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <Plus size={15} className="pointer-events-none absolute left-2.5 top-2.5 text-faint" />
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={busy}
            placeholder="Paste a link and press Enter"
            className="h-9 w-full rounded-[9px] bg-fg/[0.06] pl-8 pr-2 text-[16px] outline-none placeholder:text-faint focus:ring-2 focus:ring-accent/25 md:text-[13.5px]"
          />
        </form>
      </div>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto py-1">
        {links.length ? (
          <LinkList groups={groups} showSection={false} />
        ) : (
          <p className="px-6 py-16 text-center text-[13.5px] text-faint">No links yet — paste one above.</p>
        )}
      </div>
    </div>
  );
}

/** Sort: pinned first, then newest. */
export const sortLinks = (list: LinkItem[]) => [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));

export function matchLink(l: LinkItem, q: string) {
  if (!q) return true;
  const t = q.toLowerCase();
  return [l.label, l.content, l.section, l.project?.name ?? ""].some((v) => v.toLowerCase().includes(t));
}
