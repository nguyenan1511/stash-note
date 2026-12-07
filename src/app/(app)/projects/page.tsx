"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { FolderKanban, FolderPlus, KeyRound, Layers, Pin, Plus } from "lucide-react";
import { Button, Empty } from "@/components/ui/primitives";
import { ProjectDialog } from "@/components/project-dialog";
import { ProjectIcon, projectTile } from "@/components/project-icon";
import clsx from "clsx";
import { FrameSearch, PageFrame } from "@/components/page-frame";
import type { Project } from "@/lib/api";

function ago(d: string) {
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export default function ProjectsPage() {
  const { data: projects, isLoading } = useSWR<Project[]>("/api/projects");
  const [creating, setCreating] = useState(false);
  const [q, setQ] = useState("");

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (projects ?? []).filter((p) => !t || p.name.toLowerCase().includes(t) || p.description.toLowerCase().includes(t));
  }, [projects, q]);
  const totalNotes = (projects ?? []).reduce((n, p) => n + (p._count?.items ?? 0) + (p._count?.vaultItems ?? 0), 0);

  return (
    <PageFrame
      icon={<FolderKanban size={17} />}
      title="All projects"
      subtitle={projects ? `${projects.length} project${projects.length === 1 ? "" : "s"} · ${totalNotes} notes` : "Loading…"}
      toolbar={<FrameSearch value={q} onChange={setQ} placeholder="Search projects" />}
      actions={
        <Button size="sm" variant="primary" onClick={() => setCreating(true)}>
          <Plus size={15} /> <span className="hidden sm:inline">New project</span>
        </Button>
      }
      panelClassName="p-3"
    >
      {isLoading && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {[0, 1, 2].map((i) => <div key={i} className="h-36 animate-pulse rounded-[14px] bg-fg/[0.05]" />)}
        </div>
      )}

      {projects?.length === 0 && (
        <div className="grid h-full place-items-center">
          <Empty icon={<FolderPlus size={22} />} title="Create your first project">
            Group links, notes, screenshots and credentials for each thing you work on.
            <div className="mt-5">
              <Button variant="primary" onClick={() => setCreating(true)}><Plus size={16} /> New project</Button>
            </div>
          </Empty>
        </div>
      )}

      {!!projects?.length && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {list.map((p) => (
            <Link
              key={p.id}
              href={`/projects/${p.id}`}
              className="press group flex flex-col rounded-[14px] border border-line bg-panel p-4 transition hover:-translate-y-0.5 hover:border-fg/20 hover:shadow-[0_8px_24px_-14px_rgba(0,0,0,0.35)]"
            >
              <div className="flex items-center gap-3">
                <div className={clsx("grid h-10 w-10 shrink-0 place-items-center rounded-[11px]", projectTile(p.color))}>
                  <ProjectIcon value={p.icon} color={p.color} size={19} />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="flex items-center gap-1.5 truncate text-[15.5px] font-semibold tracking-[-0.01em]">
                    <span className="truncate">{p.name}</span>
                    {p.pinned && <Pin size={12} className="shrink-0 text-faint" />}
                  </h2>
                  <p className="text-[12px] text-faint">Updated {ago(p.updatedAt)}</p>
                </div>
              </div>
              <p className="mt-3 line-clamp-2 min-h-[2.4rem] text-[13px] leading-snug text-muted">{p.description || "No description"}</p>
              <div className="mt-3 flex items-center gap-3 border-t border-line pt-2.5 text-[12px] text-faint">
                <span className="flex items-center gap-1"><Layers size={12} /> {p._count?.items ?? 0} notes</span>
                <span className="flex items-center gap-1"><KeyRound size={12} /> {p._count?.vaultItems ?? 0} secrets</span>
              </div>
            </Link>
          ))}
          {!q && (
            <button
              onClick={() => setCreating(true)}
              className="press flex min-h-36 flex-col items-center justify-center gap-1.5 rounded-[14px] border-2 border-dashed border-fg/15 text-[14px] font-medium text-muted transition hover:border-fg/40 hover:text-fg"
            >
              <Plus size={18} /> New project
            </button>
          )}
        </div>
      )}
      {!!projects?.length && list.length === 0 && <p className="py-16 text-center text-sm text-muted">No projects match “{q}”.</p>}

      <ProjectDialog open={creating} onClose={() => setCreating(false)} />
    </PageFrame>
  );
}
