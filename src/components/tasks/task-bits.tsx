"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Check, Plus, X } from "lucide-react";
import { PALETTE } from "@/lib/blocks";
import { useAppDark } from "@/lib/shiki";
import { LIMITS, PRIORITY_META, tagColor, type TaskPriority, type TaskStatus } from "@/lib/tasks";

/**
 * Hand-drawn status marks (same spirit as the sketch mode doodles): a wobbly, slightly open circle;
 * in progress = left half hatched; done = a loose tick over a soft fill.
 */
const RING = "M12.2 3.1c4.9-.2 8.9 3.6 8.8 8.7-.1 5-4 8.9-8.9 9-5 .1-9-3.9-9-8.9C3.2 7.1 6.9 3.4 11.4 3.4";
export function StatusCircle({ status, size = 18 }: { status: TaskStatus; size?: number }) {
  const color = status === "done" ? "#10b981" : status === "doing" ? "#3b82f6" : undefined;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden
      className={clsx("shrink-0", !color && "text-fg/45")}
      style={color ? { color } : undefined}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {status === "done" && <path d={RING} fill="currentColor" fillOpacity={0.16} stroke="none" />}
      <path d={RING} strokeWidth={1.7} />
      {status === "doing" && <path d="M9.6 4.6 5.2 9.8M11.6 5.6 4.6 13.6M11.8 8.6 5.4 16.2M11.9 11.8 7.3 17.6M11.9 15.2 9.6 18.6" strokeWidth={1.5} />}
      {status === "done" && <path d="M7.4 12.6c1 .8 2 1.9 2.9 3.2 1.5-3.1 3.6-5.7 6.4-7.9" strokeWidth={2.1} />}
    </svg>
  );
}

export function PriorityDot({ p, className }: { p: TaskPriority; className?: string }) {
  return <span title={`${PRIORITY_META[p].label} priority`} className={clsx("inline-block h-2 w-2 shrink-0 rounded-full", className)} style={{ background: PRIORITY_META[p].dot }} />;
}

/** Coloured label — the colour comes from the tag's name, so it's the same everywhere. */
export function TagPill({ tag, onRemove, size = "md" }: { tag: string; onRemove?: () => void; size?: "sm" | "md" }) {
  const dark = useAppDark();
  const c = PALETTE[tagColor(tag)];
  return (
    <span
      className={clsx("inline-flex max-w-full items-center gap-0.5 rounded-[5px] font-medium", size === "sm" ? "h-[18px] px-1.5 text-[11px]" : "h-6 px-2 text-[12.5px]", onRemove && "pr-0.5")}
      style={{ background: c.bg[dark ? 1 : 0], color: c.text[dark ? 1 : 0] }}
    >
      <span className="truncate">{tag}</span>
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={`Remove tag ${tag}`} className="grid h-5 w-5 shrink-0 place-items-center rounded-[4px] opacity-60 hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10">
          <X size={11} />
        </button>
      )}
    </span>
  );
}

/** Notion-style multi-select: chosen tags as pills + a dropdown to search, pick or create. */
export function TagPicker({ value, options, onChange, readOnly }: { value: string[]; options: string[]; onChange: (t: string[]) => void; readOnly?: boolean }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);
  useEffect(() => setActive(0), [q, open]);

  if (readOnly) return value.length ? <span className="flex flex-wrap gap-1">{value.map((t) => <TagPill key={t} tag={t} />)}</span> : <span className="text-faint">—</span>;

  const clean = q.trim().replace(/^#/, "").toLowerCase().slice(0, LIMITS.tag);
  const all = [...new Set([...options, ...value])].sort();
  const list = all.filter((t) => !clean || t.includes(clean));
  const canCreate = !!clean && !all.includes(clean);
  const rows: { tag: string; create?: boolean }[] = [...list.map((tag) => ({ tag })), ...(canCreate ? [{ tag: clean, create: true }] : [])];
  const full = value.length >= LIMITS.tags;
  const toggle = (t: string) => {
    if (value.includes(t)) onChange(value.filter((x) => x !== t));
    else if (!full) onChange([...value, t]);
    setQ("");
  };

  return (
    <div ref={ref} className="relative">
      <div className="flex flex-wrap items-center gap-1">
        {value.map((t) => (
          <TagPill key={t} tag={t} onRemove={() => onChange(value.filter((x) => x !== t))} />
        ))}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className={clsx("flex h-6 items-center gap-1 rounded-[5px] px-1.5 text-[12.5px] text-faint hover:bg-fg/[0.06] hover:text-fg", open && "bg-fg/[0.06] text-fg")}
        >
          <Plus size={13} /> {value.length ? "" : "Add tag"}
        </button>
      </div>
      {open && (
        <div className="glass-strong animate-pop absolute left-0 top-8 z-30 w-64 rounded-[12px] p-1">
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(rows.length - 1, a + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(0, a - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                if (rows[active]) toggle(rows[active].tag);
              } else if (e.key === "Escape") {
                e.preventDefault(); // closes the picker only, not the task panel
                setOpen(false);
              }
              else if (e.key === "Backspace" && !q && value.length) onChange(value.slice(0, -1));
            }}
            placeholder={full ? `Up to ${LIMITS.tags} tags` : "Search or create a tag…"}
            aria-label="Search or create a tag"
            className="h-8 w-full rounded-[8px] bg-fg/[0.06] px-2.5 text-[13px] outline-none placeholder:text-faint"
          />
          <div className="scroll-thin mt-1 max-h-56 overflow-y-auto">
            {rows.map((r, i) => (
              <button
                key={(r.create ? "+" : "") + r.tag}
                type="button"
                onMouseEnter={() => setActive(i)}
                onClick={() => toggle(r.tag)}
                disabled={r.create && full}
                className={clsx("flex w-full items-center gap-2 rounded-[7px] px-2 py-1.5 text-left text-[13px] disabled:opacity-50", i === active && "bg-fg/[0.07]")}
              >
                {r.create && <span className="text-muted">Create</span>}
                <TagPill tag={r.tag} size="sm" />
                {value.includes(r.tag) && <Check size={14} className="ml-auto" />}
              </button>
            ))}
            {!rows.length && <p className="px-2 py-2 text-[12.5px] text-faint">Type to create a tag</p>}
          </div>
        </div>
      )}
    </div>
  );
}
