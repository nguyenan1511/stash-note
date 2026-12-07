"use client";

import { memo, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { CalendarDays, CornerDownLeft, ListFilter, Paperclip, PenLine, Plus, Search, X } from "lucide-react";
import { MenuItem, Popover } from "../ui/primitives";
import { ProjectIcon } from "../project-icon";
import { PriorityDot, StatusCircle, TagPill } from "./task-bits";
import {
  PRIORITY_META, STATUS_META, TASK_PRIORITY, TASK_STATUS, dueLabel, nextStatus, parseQuickTask, type Task, type TaskPriority, type TaskStatus,
} from "@/lib/tasks";

type Filters = { priority: TaskPriority[]; tag: string | null; project: string | null };
const NO_FILTERS: Filters = { priority: [], tag: null, project: null };
type Quick = ReturnType<typeof parseQuickTask>;

const COLUMN_TINT: Record<TaskStatus, string> = {
  todo: "bg-fg/[0.025]",
  doing: "bg-blue-500/[0.05]",
  done: "bg-emerald-500/[0.05]",
};

/** Kanban: To do · In progress · Done. Drag a card to another column to change its status, or within a column to reorder. */
export function TaskKanban({
  tasks,
  today,
  selectedId,
  onOpen,
  onMove,
  onQuickAdd,
  readOnly,
  showProject,
  emptyHint,
}: {
  tasks: Task[];
  today: string;
  selectedId: string | null;
  onOpen: (id: string) => void;
  onMove?: (t: Task, status: TaskStatus, position: number) => void;
  onQuickAdd?: (status: TaskStatus, q: Quick) => void;
  readOnly?: boolean;
  showProject?: boolean;
  emptyHint?: React.ReactNode;
}) {
  const [q, setQ] = useState("");
  const [menu, setMenu] = useState(false);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [drag, setDragState] = useState<string | null>(null);
  const dragRef = useRef<string | null>(null);
  const [drop, setDrop] = useState<{ status: TaskStatus; index: number } | null>(null);
  const setDrag = (id: string | null) => {
    dragRef.current = id;
    setDragState(id);
    if (!id) setDrop(null);
  };

  const allTags = useMemo(() => [...new Set(tasks.flatMap((t) => t.tags))].sort(), [tasks]);
  // The cross-project Tasks page can narrow the board to one project (the ones that have open tasks, A→Z).
  const projects = useMemo(() => {
    if (!showProject) return [];
    const byId = new Map<string, NonNullable<Task["project"]>>();
    for (const t of tasks) if (t.project && !byId.has(t.project.id)) byId.set(t.project.id, t.project);
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [tasks, showProject]);
  const filterProject = projects.find((p) => p.id === filters.project) ?? null;
  const filtering = filters.priority.length > 0 || !!filters.tag || !!filterProject;

  const columns = useMemo(() => {
    const s = q.trim().toLowerCase();
    const shown = tasks.filter(
      (t) =>
        (!s || t.title.toLowerCase().includes(s) || t.tags.some((g) => g.includes(s)) || t.notes.toLowerCase().includes(s) || t.project?.name.toLowerCase().includes(s)) &&
        (!filters.priority.length || filters.priority.includes(t.priority)) &&
        (!filters.tag || t.tags.includes(filters.tag)) &&
        (!filters.project || t.projectId === filters.project),
    );
    return TASK_STATUS.map((status) => ({
      status,
      list: shown.filter((t) => t.status === status).sort((a, b) => a.position - b.position || b.createdAt.localeCompare(a.createdAt)),
    }));
  }, [tasks, q, filters]);

  /** Position that puts a card at `index` of `list` (the dragged card itself excluded). */
  const positionAt = (list: Task[], index: number) => {
    const rest = list.filter((t) => t.id !== dragRef.current);
    const before = rest[index - 1];
    const after = rest[index];
    if (before && after) return (before.position + after.position) / 2;
    if (after) return after.position - 1;
    if (before) return before.position + 1;
    return 0;
  };

  const onColumnDragOver = (e: React.DragEvent, status: TaskStatus) => {
    if (!dragRef.current) return;
    e.preventDefault();
    // insertion index from the pointer vs the cards' vertical middles
    const cards = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>("[data-card]")].filter((el) => el.dataset.card !== dragRef.current);
    let index = cards.length;
    for (let i = 0; i < cards.length; i++) {
      const r = cards[i].getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2) {
        index = i;
        break;
      }
    }
    if (drop?.status !== status || drop.index !== index) setDrop({ status, index });
  };

  const onColumnDrop = (e: React.DragEvent, status: TaskStatus, list: Task[]) => {
    e.preventDefault();
    const t = tasks.find((x) => x.id === dragRef.current);
    const index = drop?.status === status ? drop.index : list.length;
    setDrag(null);
    if (!t || !onMove) return;
    const position = positionAt(list, index);
    if (t.status === status && Math.abs(position - t.position) < 1e-9) return;
    onMove(t, status, position);
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-1 border-b border-line px-2 py-2">
        <div className="relative min-w-0 max-w-[360px] flex-1">
          <Search size={14} className="absolute left-2.5 top-2.5 text-faint" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={`Search ${tasks.length} tasks`}
            className="h-[34px] w-full rounded-[9px] bg-fg/[0.06] pl-8 pr-2 text-[14px] outline-none placeholder:text-faint focus:ring-2 focus:ring-fg/15 md:h-8 md:text-[13.5px]"
          />
        </div>
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenu((m) => !m)}
            aria-label="Filter tasks"
            title="Filter"
            className={clsx("press flex h-9 items-center gap-1.5 rounded-[8px] px-2 text-[13px] hover:bg-fg/[0.07] md:h-8", filtering ? "bg-fg/[0.08] text-fg" : "text-muted")}
          >
            <ListFilter size={16} /> <span className="hidden sm:inline">Filter</span>
          </button>
          <Popover open={menu} onClose={() => setMenu(false)} className="left-0 top-10 w-56">
            {projects.length > 1 && (
              <>
                <div className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold text-faint">Project</div>
                <div className="scroll-thin max-h-44 overflow-y-auto">
                  {projects.map((p) => (
                    <MenuItem key={p.id} checked={filters.project === p.id} onClick={() => setFilters((f) => ({ ...f, project: f.project === p.id ? null : p.id }))}>
                      <span className="flex min-w-0 items-center gap-2">
                        <ProjectIcon value={p.icon} color={p.color} size={14} /> <span className="truncate">{p.name}</span>
                      </span>
                    </MenuItem>
                  ))}
                </div>
              </>
            )}
            <div className={clsx("px-2.5 pb-1 text-[11px] font-semibold text-faint", projects.length > 1 ? "pt-2" : "pt-1.5")}>Priority</div>
            {TASK_PRIORITY.slice().reverse().map((p) => (
              <MenuItem
                key={p}
                checked={filters.priority.includes(p)}
                onClick={() => setFilters((f) => ({ ...f, priority: f.priority.includes(p) ? f.priority.filter((x) => x !== p) : [...f.priority, p] }))}
              >
                <span className="flex items-center gap-2">
                  <PriorityDot p={p} /> {PRIORITY_META[p].label}
                </span>
              </MenuItem>
            ))}
            {allTags.length > 0 && (
              <>
                <div className="px-2.5 pb-1 pt-2 text-[11px] font-semibold text-faint">Tag</div>
                <div className="scroll-thin max-h-44 overflow-y-auto">
                  {allTags.map((t) => (
                    <MenuItem key={t} checked={filters.tag === t} onClick={() => setFilters((f) => ({ ...f, tag: f.tag === t ? null : t }))}>
                      <TagPill tag={t} size="sm" />
                    </MenuItem>
                  ))}
                </div>
              </>
            )}
            {filtering && (
              <>
                <div className="my-1 h-px bg-line" />
                <MenuItem onClick={() => setFilters(NO_FILTERS)}>
                  <span className="text-muted">Clear filters</span>
                </MenuItem>
              </>
            )}
          </Popover>
        </div>
        {filtering && (
          <span className="flex min-w-0 flex-wrap items-center gap-1">
            {filterProject && (
              <span className="flex h-6 max-w-[180px] items-center gap-1.5 rounded-full bg-fg/[0.06] px-2 text-[12px]">
                <ProjectIcon value={filterProject.icon} color={filterProject.color} size={12} /> <span className="truncate">{filterProject.name}</span>
              </span>
            )}
            {filters.priority.map((p) => (
              <span key={p} className="flex h-6 items-center gap-1 rounded-full bg-fg/[0.06] px-2 text-[12px]">
                <PriorityDot p={p} /> {PRIORITY_META[p].label}
              </span>
            ))}
            {filters.tag && <TagPill tag={filters.tag} size="sm" />}
            <button type="button" aria-label="Clear filters" onClick={() => setFilters(NO_FILTERS)} className="grid h-6 w-6 place-items-center rounded-full text-faint hover:bg-fg/[0.06] hover:text-fg">
              <X size={13} />
            </button>
          </span>
        )}
      </div>

      {tasks.length === 0 && emptyHint && <div className="border-b border-line px-4 py-3 text-center text-[13px] text-faint">{emptyHint}</div>}

      <div className="scroll-thin flex min-h-0 flex-1 snap-x snap-mandatory gap-2.5 overflow-x-auto p-2.5 md:grid md:snap-none md:grid-cols-3 md:overflow-x-visible">
        {columns.map(({ status, list }) => (
          <Column
            key={status}
            status={status}
            list={list}
            today={today}
            selectedId={selectedId}
            onOpen={onOpen}
            onCycle={readOnly || !onMove ? undefined : (t) => onMove(t, nextStatus(t.status), t.position)}
            readOnly={readOnly}
            showProject={showProject}
            dragging={drag}
            dropIndex={drop?.status === status ? drop.index : null}
            onDragStart={setDrag}
            onDragEnd={() => setDrag(null)}
            onDragOver={(e) => onColumnDragOver(e, status)}
            onDragLeave={(e) => !(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node) && setDrop(null)}
            onDrop={(e) => onColumnDrop(e, status, list)}
            onQuickAdd={onQuickAdd ? (qa) => onQuickAdd(status, qa) : undefined}
          />
        ))}
      </div>
    </div>
  );
}

function Column({
  status,
  list,
  today,
  selectedId,
  onOpen,
  onCycle,
  readOnly,
  showProject,
  dragging,
  dropIndex,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
  onQuickAdd,
}: {
  status: TaskStatus;
  list: Task[];
  today: string;
  selectedId: string | null;
  onOpen: (id: string) => void;
  onCycle?: (t: Task) => void;
  readOnly?: boolean;
  showProject?: boolean;
  dragging: string | null;
  dropIndex: number | null;
  onDragStart: (id: string) => void;
  onDragEnd: () => void;
  onDragOver: (e: React.DragEvent) => void;
  onDragLeave: (e: React.DragEvent) => void;
  onDrop: (e: React.DragEvent) => void;
  onQuickAdd?: (q: Quick) => void;
}) {
  const [adding, setAdding] = useState(status === "todo");
  const [text, setText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const visible = list.filter((t) => t.id !== dragging);
  const preview = text.trim() ? parseQuickTask(text, today) : null;

  return (
    <section
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={clsx("flex min-h-0 w-[82vw] max-w-[360px] shrink-0 snap-start flex-col rounded-[12px] md:w-auto md:max-w-none", COLUMN_TINT[status])}
    >
      <header className="flex items-center gap-2 px-3 pb-1.5 pt-2.5">
        <StatusCircle status={status} size={15} />
        <h3 className="text-[13px] font-semibold">{STATUS_META[status].label}</h3>
        <span className="text-[12px] tabular-nums text-faint">{list.length}</span>
        {onQuickAdd && !readOnly && (
          <button
            type="button"
            onClick={() => {
              // toggles; it never collapses on blur (that would shift the cards under the pointer mid-click)
              if (adding && status !== "todo") return setAdding(false);
              setAdding(true);
              setTimeout(() => inputRef.current?.focus(), 0);
            }}
            aria-label={`Add task to ${STATUS_META[status].label}`}
            title="Add task"
            className="press ml-auto grid h-7 w-7 place-items-center rounded-[7px] text-faint hover:bg-fg/[0.07] hover:text-fg"
          >
            <Plus size={15} />
          </button>
        )}
      </header>

      {onQuickAdd && !readOnly && adding && (
        <form
          className="px-2 pb-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = parseQuickTask(text, today);
            if (!parsed.title) return;
            onQuickAdd(parsed);
            setText("");
          }}
        >
          <div className="relative">
            <input
              ref={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setText("");
                  if (status !== "todo") setAdding(false);
                  (e.target as HTMLInputElement).blur();
                }
              }}
              placeholder={status === "todo" ? "New task…  !high  #tag  ^fri" : "New task…"}
              aria-label={status === "todo" ? "New task" : `New task in ${STATUS_META[status].label}`}
              className="h-9 w-full rounded-[9px] bg-elevated px-3 pr-8 text-[13.5px] shadow-[0_1px_2px_rgba(0,0,0,0.06)] outline-none ring-1 ring-line placeholder:text-faint focus:ring-fg/30"
            />
            {text.trim() && <CornerDownLeft size={14} className="pointer-events-none absolute right-2.5 top-[11px] text-faint" />}
          </div>
          {preview && (preview.priority || preview.dueDate || preview.tags.length > 0) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1 px-0.5 text-[11.5px] text-muted">
              {preview.priority && (
                <span className="flex items-center gap-1 rounded-full bg-fg/[0.06] px-2 py-0.5">
                  <PriorityDot p={preview.priority} /> {PRIORITY_META[preview.priority].label}
                </span>
              )}
              {preview.dueDate && <span className="rounded-full bg-fg/[0.06] px-2 py-0.5">Due {dueLabel(preview.dueDate, today).text}</span>}
              {preview.tags.map((t) => (
                <TagPill key={t} tag={t} size="sm" />
              ))}
            </div>
          )}
        </form>
      )}

      <div className="scroll-thin min-h-[80px] flex-1 space-y-1.5 overflow-y-auto px-2 pb-2.5">
        {visible.map((t, i) => (
          <div key={t.id}>
            {dropIndex === i && <DropLine />}
            <Card
              t={t}
              today={today}
              selected={t.id === selectedId}
              onOpen={onOpen}
              onCycle={onCycle}
              showProject={showProject}
              draggable={!readOnly && !!onCycle}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
            />
          </div>
        ))}
        {dropIndex !== null && dropIndex >= visible.length && <DropLine />}
        {list.length === 0 && dropIndex === null && <p className="rounded-[9px] border border-dashed border-line px-3 py-5 text-center text-[12.5px] text-faint">{readOnly || !onCycle ? "No tasks" : "Drop tasks here"}</p>}
      </div>
    </section>
  );
}

const DropLine = () => <div className="my-0.5 h-[3px] rounded-full bg-blue-500" />;

/** Memoised card: re-renders only when its task, selection or "today" changes. */
const Card = memo(CardImpl, (a, b) => a.t === b.t && a.selected === b.selected && a.today === b.today && a.showProject === b.showProject && a.draggable === b.draggable && !!a.onCycle === !!b.onCycle);

function CardImpl({
  t,
  today,
  selected,
  onOpen,
  onCycle,
  showProject,
  draggable,
  onDragStart,
  onDragEnd,
}: {
  t: Task;
  today: string;
  selected: boolean;
  onOpen: (id: string) => void;
  onCycle?: (t: Task) => void;
  showProject?: boolean;
  draggable: boolean;
  onDragStart: (id: string) => void;
  onDragEnd: () => void;
}) {
  const done = t.status === "done";
  const due = t.dueDate ? dueLabel(t.dueDate, today, done) : null;
  return (
    <div
      data-card={t.id}
      role="button"
      tabIndex={0}
      onClick={() => onOpen(t.id)}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && e.target === e.currentTarget && (e.preventDefault(), onOpen(t.id))}
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", t.id);
        onDragStart(t.id);
      }}
      onDragEnd={onDragEnd}
      className={clsx(
        // borderless card: surface colour + soft shadow only (no outline, no focus ring)
        "group cursor-pointer rounded-[10px] bg-elevated p-2.5 shadow-[0_1px_3px_rgba(0,0,0,0.08)] outline-none transition-[box-shadow,background-color] hover:shadow-[0_6px_16px_-8px_rgba(0,0,0,0.3)] focus-visible:bg-[color-mix(in_srgb,var(--elevated),var(--fg)_7%)]",
        // selected: no border — a slightly lighter surface + lift
        selected && "!bg-[color-mix(in_srgb,var(--elevated),var(--fg)_7%)] !shadow-[0_10px_24px_-12px_rgba(0,0,0,0.5)]",
        draggable && "active:cursor-grabbing",
      )}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          disabled={!onCycle}
          onClick={(e) => {
            e.stopPropagation();
            onCycle?.(t);
          }}
          title={onCycle ? (t.status === "todo" ? "Start" : t.status === "doing" ? "Mark done" : "Reopen") : undefined}
          aria-label={`Status: ${t.status}`}
          className="press -m-0.5 mt-[-1px] rounded-full p-0.5 enabled:hover:bg-fg/[0.07] disabled:cursor-pointer"
        >
          <StatusCircle status={t.status} size={16} />
        </button>
        <span className={clsx("line-clamp-3 min-w-0 flex-1 text-[13.5px] leading-snug", done ? "text-faint line-through" : "font-medium")}>
          {t.externalId && <span className="mr-1 font-normal tabular-nums text-faint">#{t.externalId}</span>}
          {t.title}
        </span>
      </div>
      {(t.tags.length > 0 || due || t.priority === "high" || t.priority === "urgent" || t.resources.length > 0 || t.drawingAt || (showProject && t.project)) && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-6 text-[11.5px]">
          {!done && (t.priority === "high" || t.priority === "urgent") && (
            <span className="flex items-center gap-1 font-medium" style={{ color: PRIORITY_META[t.priority].dot }}>
              <PriorityDot p={t.priority} /> {PRIORITY_META[t.priority].label}
            </span>
          )}
          {due && (
            <span className={clsx("flex items-center gap-1", due.tone === "red" ? "font-medium text-danger" : due.tone === "orange" ? "font-medium text-orange-600 dark:text-orange-400" : "text-muted")}>
              <CalendarDays size={11} /> {due.text}
            </span>
          )}
          {t.resources.length > 0 && (
            <span className="flex items-center gap-0.5 text-muted">
              <Paperclip size={11} /> {t.resources.length}
            </span>
          )}
          {t.drawingAt && (
            <span title="Has a sketch" className="flex items-center text-muted">
              <PenLine size={11} />
            </span>
          )}
          {t.tags.map((g) => (
            <TagPill key={g} tag={g} size="sm" />
          ))}
          {showProject && t.project && (
            <span className="flex min-w-0 items-center gap-1 text-faint">
              <ProjectIcon value={t.project.icon} color={t.project.color} size={11} /> <span className="truncate">{t.project.name}</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
