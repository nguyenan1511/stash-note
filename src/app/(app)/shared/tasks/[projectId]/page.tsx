"use client";

import { Suspense, useCallback } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import useSWR from "swr";
import { setQuery } from "@/lib/nav";
import { ChevronLeft, Eye } from "lucide-react";
import { PageFrame } from "@/components/page-frame";
import { ProjectIcon } from "@/components/project-icon";
import { TaskBoard } from "@/components/tasks/task-board";
import type { Task } from "@/lib/tasks";

type Shared = { project: { id: string; name: string; icon: string }; owner: string; tasks: Task[] };

export default function SharedTasksPage() {
  return (
    <Suspense>
      <SharedTasks />
    </Suspense>
  );
}

/** A task list someone shared with me — read only. */
function SharedTasks() {
  const { projectId } = useParams<{ projectId: string }>();
  const search = useSearchParams();
  const { data, error } = useSWR<Shared>(`/api/shared/tasks/${projectId}`);
  const select = useCallback(
    (id: string | null) => setQuery(`/shared/tasks/${projectId}${id ? `?t=${encodeURIComponent(id)}` : ""}`),
    [projectId],
  );
  if (error || (data && !data.project))
    return (
      <div className="grid h-dvh place-items-center p-6 text-center text-[14px] text-muted">
        <div>
          <p>{error ? (error as Error).message : "This shared list can't be decrypted on this device."}</p>
          <Link href="/shared" className="mt-3 inline-block font-semibold text-fg hover:underline">Back to Shared with me</Link>
        </div>
      </div>
    );
  const open = data?.tasks.filter((t) => t.status !== "done").length ?? 0;
  return (
    <PageFrame
      bare
      icon={data ? <ProjectIcon value={data.project.icon} size={16} /> : <Eye size={16} />}
      title={data ? `${data.project.name} · tasks` : "Shared tasks"}
      subtitle={data ? <>Shared by <b className="text-fg">{data.owner}</b> · {open} open · view only</> : "Loading…"}
      actions={
        <Link href="/shared" className="flex h-8 items-center gap-1 rounded-full px-3 text-[13px] text-muted hover:bg-fg/[0.06] hover:text-fg">
          <ChevronLeft size={15} /> Shared with me
        </Link>
      }
    >
      <TaskBoard tasks={data?.tasks} selectedId={search.get("t")} onSelect={select} readOnly sharedNoteHref={(itemId) => `/shared?n=${itemId}`} emptyHint="No tasks in this list yet." />
    </PageFrame>
  );
}
