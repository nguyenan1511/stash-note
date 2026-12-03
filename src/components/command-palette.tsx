"use client";

import { stripMarkup } from "@/lib/markdown";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { Search, CornerDownLeft, FileText, Link2, Code2, KeyRound, ListTodo } from "lucide-react";
import { StatusCircle } from "./tasks/task-bits";
import type { TaskStatus } from "@/lib/tasks";
import type { Item, Project } from "@/lib/api";
import { ProjectIcon } from "./project-icon";

type Results = {
  projects: Project[];
  items: (Item & { project: Pick<Project, "id" | "name" | "icon"> })[];
  tasks?: { id: string; title: string; status: string; dueDate: string | null; project: Pick<Project, "id" | "name" | "icon"> }[];
};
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
  const { data } = useSWR<Results>(open && debounced ? `/api/search?q=${encodeURIComponent(debounced)}` : null, {
    keepPreviousData: true,
  });

  const rows = useMemo(() => {
    const out: { key: string; icon: React.ReactNode; title: string; sub?: string; go: () => void }[] = [];
    const projects = debounced ? data?.projects ?? [] : (all ?? []).slice(0, 6);
    projects.forEach((p) =>
      out.push({ key: "p" + p.id, icon: <ProjectIcon value={p.icon} size={16} className="text-muted" />, title: p.name, sub: "Project", go: () => router.push(`/projects/${p.id}`) }),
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
    return out;
  }, [data, all, debounced, router]);

  useEffect(() => setActive(0), [debounced]);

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
      <div className="glass-strong animate-pop relative w-full max-w-xl overflow-hidden rounded-[22px]">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search size={18} className="text-faint" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
            placeholder="Search projects, links, notes…"
            className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-faint"
          />
          <kbd className="rounded-md bg-fg/[0.06] px-1.5 py-0.5 text-[11px] text-faint">esc</kbd>
        </div>
        <ul className="scroll-thin max-h-[50vh] overflow-y-auto p-2">
          {debounced && data && data.projects.length === 0 && data.items.length === 0 && (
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
                {i === active && <CornerDownLeft size={14} className="text-faint" />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
