"use client";

import { useState } from "react";
import clsx from "clsx";
import { Code2, Link2, ListFilter, Lock, PanelLeftClose, Search, SquarePen, Users } from "lucide-react";
import { toggleUiPref } from "@/lib/ui-prefs";
import { MenuItem, Popover } from "../ui/primitives";
import { Favicon } from "../link-meta";
import { safeHref } from "@/lib/parse";
import { groupNotes, matches, notePreview, noteTitle, shortDate, type GroupBy, type NoteRef } from "./model";
import { FileImg } from "../file-img";
import type { Item } from "@/lib/api";

export function NoteList({
  notes,
  selectedId,
  onSelect,
  onCompose,
  groupBy,
  onGroupBy,
  links,
  linksActive,
  onOpenLinks,
}: {
  notes: NoteRef[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onCompose: () => void;
  groupBy: GroupBy;
  onGroupBy: (g: GroupBy) => void;
  /** The project's links: shown as one "Links" entry that opens the link list in the right pane. */
  links?: Item[];
  linksActive?: boolean;
  onOpenLinks?: () => void;
}) {
  const [q, setQ] = useState("");
  const [menu, setMenu] = useState(false);
  const filtered = notes.filter((n) => matches(n, q.trim()));
  const groups = groupNotes(filtered, groupBy);

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Toolbar: search · group · compose */}
      <div className="flex items-center gap-1 border-b border-line px-2 py-2">
        <button
          type="button"
          onClick={() => toggleUiPref("nolist", true)}
          title="Hide note list (⌘⇧\\)"
          aria-label="Hide note list"
          className="press hidden h-8 w-8 shrink-0 place-items-center rounded-[8px] text-muted hover:bg-fg/[0.07] hover:text-fg md:grid"
        >
          <PanelLeftClose size={16} />
        </button>
        <div className="relative min-w-0 flex-1">
          <Search size={14} className="absolute left-2.5 top-2.5 text-faint" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={`Search ${notes.length} notes`}
            className="h-8 w-full rounded-[8px] bg-fg/[0.06] pl-8 pr-2 text-[16px] outline-none placeholder:text-faint focus:ring-2 focus:ring-fg/15 md:text-[13px]"
          />
        </div>
        <div className="relative">
          <ToolButton label="Group notes" onClick={() => setMenu((m) => !m)}>
            <ListFilter size={16} />
          </ToolButton>
          <Popover open={menu} onClose={() => setMenu(false)} className="right-0 top-10 w-48">
            <div className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold text-faint">Group by</div>
            <MenuItem checked={groupBy === "date"} onClick={() => { onGroupBy("date"); setMenu(false); }}>Date edited</MenuItem>
            <MenuItem checked={groupBy === "section"} onClick={() => { onGroupBy("section"); setMenu(false); }}>Section</MenuItem>
          </Popover>
        </div>
        <ToolButton label="New note" onClick={onCompose}>
          <SquarePen size={16} />
        </ToolButton>
      </div>

      {/* Groups */}
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-1.5 pb-3">
        {links && onOpenLinks && !q && <LinksEntry links={links} active={!!linksActive} onClick={onOpenLinks} />}
        {groups.length === 0 && !(links?.length && !q) && (
          <p className="px-3 py-10 text-center text-[13px] text-faint">{q ? `No results for “${q}”` : "Nothing here yet."}</p>
        )}
        {groups.map((g) => (
          <section key={g.title}>
            <h2 className="px-2.5 pb-0.5 pt-2.5 text-[11.5px] font-semibold text-faint">{g.title}</h2>
            <ul>
              {g.notes.map((n, i) => (
                <NoteRow key={n.id} note={n} active={n.id === selectedId} last={i === g.notes.length - 1} onClick={() => onSelect(n.id)} />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

function NoteRow({ note, active, last, onClick }: { note: NoteRef; active: boolean; last: boolean; onClick: () => void }) {
  const kind = note.kind === "secret" ? "secret" : note.item.type;
  return (
    <li>
      <button
        onClick={onClick}
        className={clsx(
          "group relative flex w-full items-start gap-2.5 rounded-[8px] px-2.5 py-2 text-left transition-colors",
          active ? "bg-notes-sel" : "hover:bg-fg/[0.04]",
        )}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            {kind === "secret" && <Lock size={12} className="shrink-0 text-fg" />}
            {kind === "link" && note.kind === "item" && (safeHref(note.item.content) ? <Favicon url={safeHref(note.item.content)!} size={14} /> : <Link2 size={12} className="shrink-0 text-faint" />)}
            {kind === "code" && <Code2 size={12} className="shrink-0 text-faint" />}
            <span className="truncate text-[14px] font-semibold leading-snug md:text-[13.5px]">{noteTitle(note)}</span>
            {note.kind === "item" && !!note.item._count?.shares && <Users size={12} className="shrink-0 text-faint" aria-label="Shared" />}
          </div>
          <div className="mt-0.5 flex gap-2 text-[13px] leading-snug md:text-[12.5px]">
            <span className={clsx("shrink-0", active ? "text-fg/80" : "text-fg/70")}>{shortDate(note.updatedAt)}</span>
            <span className={clsx("truncate", active ? "text-fg/60" : "text-faint")}>{notePreview(note)}</span>
          </div>
        </div>
        {note.kind === "item" && note.item.type === "image" && (
          <FileImg id={note.item.content} alt="" loading="lazy" className="h-9 w-9 shrink-0 rounded-[6px] object-cover ring-1 ring-line" />
        )}
        {!active && !last && <span className="pointer-events-none absolute inset-x-2.5 -bottom-px h-px bg-line" />}
      </button>
    </li>
  );
}

export function ToolButton({ label, onClick, children, active, disabled, className }: { label: string; onClick?: () => void; children: React.ReactNode; active?: boolean; disabled?: boolean; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={clsx(
        "press grid h-9 w-9 shrink-0 place-items-center rounded-[8px] text-muted transition hover:bg-fg/[0.07] hover:text-fg disabled:opacity-35 md:h-8 md:w-8",
        active && "bg-fg/[0.08] text-fg",
        className,
      )}
    >
      {children}
    </button>
  );
}


/** One entry for all the project's links: a small stack of their icons and the count. */
function LinksEntry({ links, active, onClick }: { links: Item[]; active: boolean; onClick: () => void }) {
  const icons = links.map((l) => safeHref(l.content)).filter((h): h is string => !!h).slice(0, 4);
  return (
    <div className="pt-2">
      <button
        onClick={onClick}
        className={clsx(
          "flex w-full items-center gap-2.5 rounded-[10px] border px-2.5 py-2 text-left transition-colors",
          active ? "border-transparent bg-notes-sel" : "border-line bg-elevated/60 hover:bg-fg/[0.04]",
        )}
      >
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] bg-accent-soft text-accent">
          <Link2 size={16} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-semibold leading-snug md:text-[13.5px]">Links</span>
          <span className="block truncate text-[12.5px] leading-snug text-faint">{links.length ? `${links.length} saved · click one to open` : "Save links here"}</span>
        </span>
        {icons.length > 0 && (
          <span className="flex shrink-0 -space-x-1.5">
            {icons.map((h, i) => (
              <span key={i} className="grid h-6 w-6 place-items-center rounded-full border-2 border-pane-solid bg-elevated">
                <Favicon url={h} size={12} />
              </span>
            ))}
          </span>
        )}
      </button>
    </div>
  );
}
