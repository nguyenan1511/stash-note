"use client";

import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { ArrowDownAZ, ClipboardPaste, Clock, Plus, SquareTerminal } from "lucide-react";
import { Button, Empty } from "@/components/ui/primitives";
import { FrameSearch, PageFrame } from "@/components/page-frame";
import { CommandDialog, CommandRow, KIND_ICON, PasteDialog, QuickAddCommand, useCommands } from "@/components/commands";
import { KIND_META, KINDS, type Command, type CommandKind } from "@/lib/commands";

type Filter = "all" | CommandKind;
type Sort = "name" | "recent";

function loadSort(): Sort {
  try {
    return localStorage.getItem("stash:commands:sort") === "recent" ? "recent" : "name";
  } catch {
    return "name";
  }
}

export default function CommandsPage() {
  const { data, isLoading } = useCommands();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSortState] = useState<Sort>("name");
  useEffect(() => setSortState(loadSort()), []);
  const [paste, setPaste] = useState(false);
  const [edit, setEdit] = useState<{ command?: Command } | null>(null);
  const setSort = (s: Sort) => {
    setSortState(s);
    try {
      localStorage.setItem("stash:commands:sort", s);
    } catch {}
  };

  const all = useMemo(() => data ?? [], [data]);
  const counts = useMemo(() => Object.fromEntries(KINDS.map((k) => [k, all.filter((c) => c.kind === k).length])) as Record<CommandKind, number>, [all]);

  const groups = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = all
      .filter((c) => filter === "all" || c.kind === filter)
      .filter((c) => !term || [c.name, c.command, c.note].some((v) => v.toLowerCase().includes(term)))
      .sort((a, b) =>
        sort === "recent"
          ? (b.copiedAt ?? b.createdAt).localeCompare(a.copiedAt ?? a.createdAt)
          : a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" }),
      );
    const out: { title: string; kind?: CommandKind; items: Command[] }[] = [];
    const pinned = list.filter((c) => c.pinned);
    if (pinned.length) out.push({ title: "Pinned", items: pinned });
    for (const k of KINDS) {
      const items = list.filter((c) => !c.pinned && c.kind === k);
      if (items.length) out.push({ title: KIND_META[k].plural, kind: k, items });
    }
    return out;
  }, [all, q, filter, sort]);
  const shown = groups.reduce((n, g) => n + g.items.length, 0);

  const subtitle = data
    ? KINDS.filter((k) => counts[k]).map((k) => `${counts[k]} ${(counts[k] === 1 ? KIND_META[k].label : KIND_META[k].plural).toLowerCase()}`).join(" · ") || "Click any command to copy it"
    : undefined;

  return (
    <PageFrame
      icon={<SquareTerminal size={16} />}
      title="Commands"
      subtitle={subtitle}
      toolbar={
        all.length > 0 && (
          <>
            <div className="scroll-thin flex shrink-0 overflow-x-auto rounded-full bg-fg/[0.06] p-0.5 text-[12.5px] font-medium">
              {(["all", ...KINDS] as const).map((id) => (
                <button
                  key={id}
                  onClick={() => setFilter(id)}
                  className={clsx("press flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5", filter === id ? "bg-accent text-on-accent" : "text-muted hover:text-fg")}
                >
                  {id === "all" ? "All" : KIND_META[id].plural}
                  <span className={clsx("text-[11px]", filter === id ? "opacity-70" : "text-faint")}>{id === "all" ? all.length : counts[id]}</span>
                </button>
              ))}
            </div>
            <FrameSearch value={q} onChange={setQ} placeholder="Search name, command, note" />
            <button
              onClick={() => setSort(sort === "name" ? "recent" : "name")}
              title={sort === "name" ? "Sorted A–Z · switch to recently copied" : "Sorted by recently copied · switch to A–Z"}
              className="press hidden h-8 shrink-0 items-center gap-1.5 rounded-[8px] px-2 text-[12.5px] text-muted hover:bg-fg/[0.06] hover:text-fg sm:flex"
            >
              {sort === "name" ? <ArrowDownAZ size={14} /> : <Clock size={14} />}
              {sort === "name" ? "A–Z" : "Recent"}
            </button>
          </>
        )
      }
      actions={
        <>
          <Button size="sm" onClick={() => setPaste(true)} title="Paste a list of commands" className="max-sm:!w-8 max-sm:!px-0">
            <ClipboardPaste size={14} /> <span className="hidden sm:inline">Paste list</span>
          </Button>
          <Button size="sm" variant="primary" onClick={() => setEdit({})}>
            <Plus size={15} /> New
          </Button>
        </>
      }
      panelClassName="p-1.5"
    >
      <div className="-mx-1.5 -mt-1.5 mb-1 border-b border-line">
        <QuickAddCommand onPasteList={() => setPaste(true)} />
      </div>
      {isLoading && !data ? (
        <div className="space-y-1 p-1">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-14 animate-pulse rounded-[12px] bg-fg/[0.05]" />)}</div>
      ) : all.length === 0 ? (
        <div className="grid place-items-center px-6 py-16">
          <Empty icon={<SquareTerminal size={22} />} title="Keep your commands one click away">
            Save Claude session ids (<code className="font-mono">claude --resume …</code>), skills you use often, or any terminal snippet. Type one above, like <code className="font-mono">plugin-claude: claude --resume …</code>, and press Enter — or paste your whole list at once.
            <div className="mt-4 flex justify-center gap-2 text-[13px]">
              <Button size="sm" variant="primary" onClick={() => setPaste(true)}><ClipboardPaste size={14} /> Paste a list</Button>
              <Button size="sm" onClick={() => setEdit({})}><Plus size={14} /> Add one</Button>
            </div>
          </Empty>
        </div>
      ) : (
        <>
          {groups.map((g) => {
            const Icon = g.kind ? KIND_ICON[g.kind] : null;
            return (
              <section key={g.title} className="pb-2">
                <h2 className="sticky top-0 z-[2] flex items-center gap-1.5 bg-pane-solid/80 px-3 pb-1 pt-2.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-faint backdrop-blur">
                  {Icon && <Icon size={12} />} {g.title} <span className="font-normal tabular-nums">{g.items.length}</span>
                </h2>
                <ul>
                  {g.items.map((c) => (
                    <CommandRow key={c.id} c={c} onEdit={() => setEdit({ command: c })} />
                  ))}
                </ul>
              </section>
            );
          })}
          {shown === 0 && <p className="py-16 text-center text-sm text-muted">No matches.</p>}
        </>
      )}
      <PasteDialog open={paste} onClose={() => setPaste(false)} />
      <CommandDialog open={!!edit} onClose={() => setEdit(null)} command={edit?.command} defaultKind={filter === "all" ? undefined : filter} />
    </PageFrame>
  );
}
