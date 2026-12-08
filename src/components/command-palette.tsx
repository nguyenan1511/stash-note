"use client";

import { stripMarkup } from "@/lib/markdown";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { Search, CornerDownLeft, FileText, Link2, Code2, KeyRound, ListTodo, SquareTerminal, Copy, MonitorPlay } from "lucide-react";
import { CommandText, KIND_ICON, KIND_TONE, useCopyCommand } from "./commands";
import type { Command } from "@/lib/commands";
import { StatusCircle } from "./tasks/task-bits";
import type { TaskStatus } from "@/lib/tasks";
import type { Item, Project } from "@/lib/api";
import { ProjectIcon } from "./project-icon";

type Results = {
  projects: Project[];
  items: (Item & { project: Pick<Project, "id" | "name" | "icon"> })[];
  tasks?: { id: string; title: string; status: string; dueDate: string | null; project: Pick<Project, "id" | "name" | "icon"> }[];
};
type SearchIndex = {
  projects: Project[];
  items: Item[];
  tasks: { id: string; projectId: string; title: string; tags: string[]; status: string; dueDate: string | null }[];
};

function searchIndex(index: SearchIndex | undefined, q: string): Results | undefined {
  if (!index || !q) return undefined;
  const t = q.toLowerCase();
  const has = (...v: (string | null | undefined)[]) => v.some((x) => x?.toLowerCase().includes(t));
  const head = new Map(index.projects.map((p) => [p.id, { id: p.id, name: p.name, icon: p.icon }]));
  const none = { id: "", name: "", icon: "folder" };
  return {
    projects: index.projects.filter((p) => has(p.name, p.description)).slice(0, 8),
    items: index.items.filter((i) => has(i.label, i.content, i.section)).slice(0, 20).map((i) => ({ ...i, project: head.get(i.projectId) ?? none })),
    tasks: index.tasks
      .filter((x) => has(x.title) || x.tags.includes(t))
      .slice(0, 10)
      .map((x) => ({ id: x.id, title: x.title, status: x.status, dueDate: x.dueDate, project: head.get(x.projectId) ?? none })),
  };
}

const ITEM_ICON = { link: Link2, text: FileText, code: Code2, image: FileText };

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [active, setActive] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 150);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => {
    if (open) {
      setQ("");
      setActive(0);
    }
  }, [open]);

  const { data: all } = useSWR<Project[]>(open ? "/api/projects" : null);
  // Everything is encrypted on the server, so search runs here, over the decrypted index (fetched when opened).
  const { data: index } = useSWR<SearchIndex>(open ? "/api/search-index" : null, { revalidateOnFocus: false, dedupingInterval: 30_000 });
  const data = useMemo(() => searchIndex(index, debounced), [index, debounced]);

  // Saved commands are few and already cached by the sidebar — match them here instantly, no server round trip.
  const { data: commands } = useSWR<Command[]>(open ? "/api/commands" : null);
  const copyCommand = useCopyCommand();

  const rows = useMemo(() => {
    const out: { key: string; icon: React.ReactNode; title: string; sub?: React.ReactNode; go: () => void; copy?: boolean }[] = [];
    const term = q.trim().toLowerCase();
    if (term)
      (commands ?? [])
        .filter((c) => [c.name, c.command, c.note].some((v) => v.toLowerCase().includes(term)))
        .sort((a, b) => Number(!a.name.toLowerCase().startsWith(term)) - Number(!b.name.toLowerCase().startsWith(term)))
        .slice(0, 6)
        .forEach((c) => {
          const I = KIND_ICON[c.kind];
          out.push({
            key: "c" + c.id,
            icon: <span className={`grid h-5 w-5 place-items-center rounded-[6px] ${KIND_TONE[c.kind]}`}><I size={12} /></span>,
            title: c.name,
            sub: <CommandText command={c.command} />,
            go: () => void copyCommand(c),
            copy: true,
          });
        });
    const projects = debounced ? data?.projects ?? [] : (all ?? []).slice(0, 6);
    projects.forEach((p) =>
      out.push({ key: "p" + p.id, icon: <ProjectIcon value={p.icon} color={p.color} size={16} className="text-muted" />, title: p.name, sub: "Project", go: () => router.push(`/projects/${p.id}`) }),
    );
    if (debounced)
      (data?.items ?? []).forEach((i) => {
        const I = ITEM_ICON[i.type];
        out.push({
          key: "i" + i.id,
          icon: <I size={16} className="text-muted" />,
          title: i.label || stripMarkup(i.content).trim().slice(0, 80),
          sub: `${i.project.name}${i.label ? " · " + stripMarkup(i.content).trim().slice(0, 60) : ""}`,
          go: () => router.push(`/projects/${i.projectId}?n=${i.id}`),
        });
      });
    if (debounced)
      (data?.tasks ?? []).forEach((t) =>
        out.push({
          key: "t" + t.id,
          icon: <StatusCircle status={t.status as TaskStatus} size={16} />,
          title: t.title,
          sub: `${t.project.name} · Task${t.dueDate ? " · due " + t.dueDate.slice(0, 10) : ""}`,
          go: () => router.push(`/projects/${t.project.id}?tab=tasks&t=${t.id}`),
        }),
      );
    out.push({ key: "tasks", icon: <ListTodo size={16} className="text-muted" />, title: "Open tasks", go: () => router.push("/tasks") });
    out.push({ key: "vault", icon: <KeyRound size={16} className="text-muted" />, title: "Open password vault", go: () => router.push("/vault") });
    out.push({ key: "commands", icon: <SquareTerminal size={16} className="text-muted" />, title: "Open commands", go: () => router.push("/commands") });
    out.push({ key: "watch", icon: <MonitorPlay size={16} className="text-muted" />, title: "Open watch later", go: () => router.push("/watch") });
    return out;
  }, [data, all, debounced, router, q, commands, copyCommand]);

  useEffect(() => setActive(0), [debounced, q]);

  if (!open) return null;

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => Math.min(rows.length - 1, a + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === "Enter" && rows[active]) {
      rows[active].go();
      onClose();
    } else if (e.key === "Escape") onClose();
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center p-3 pt-[12vh]">
      <div className="animate-fade absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={onClose} />
      <div role="dialog" aria-modal="true" aria-label="Search" className="glass-strong animate-pop relative w-full max-w-xl overflow-hidden rounded-[22px]">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search size={18} className="text-faint" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder="Search projects, notes, commands…"
            className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-faint"
          />
          <kbd className="rounded-md bg-fg/[0.06] px-1.5 py-0.5 text-[11px] text-faint">esc</kbd>
        </div>
        <ul className="scroll-thin max-h-[50vh] overflow-y-auto p-2">
          {debounced && data && data.projects.length === 0 && data.items.length === 0 && !rows.some((r) => r.copy) && (
            <li className="px-3 py-6 text-center text-sm text-muted">No results for “{debounced}”</li>
          )}
          {rows.map((r, i) => (
            <li key={r.key}>
              <button
                onMouseEnter={() => setActive(i)}
                onClick={() => {
                  r.go();
                  onClose();
                }}
                className={`flex w-full items-center gap-3 rounded-[11px] px-3 py-2.5 text-left ${i === active ? "bg-accent text-on-accent [&_*]:!text-on-accent" : ""}`}
              >
                <span className="grid w-5 place-items-center">{r.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{r.title}</span>
                  {r.sub && <span className="block truncate text-xs text-muted">{r.sub}</span>}
                </span>
                {i === active &&
                  (r.copy ? (
                    <span className="flex shrink-0 items-center gap-1 text-[11px] font-medium opacity-80"><Copy size={12} /> Copy</span>
                  ) : (
                    <CornerDownLeft size={14} className="text-faint" />
                  ))}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
