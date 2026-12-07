"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import useSWR from "swr";
import { setQuery } from "@/lib/nav";
import clsx from "clsx";
import { ChevronLeft, Code2, Eye, Image as ImageIcon, Link2, ListTodo, Users } from "lucide-react";
import Link from "next/link";
import { Empty } from "@/components/ui/primitives";
import { FrameSearch, PageFrame } from "@/components/page-frame";
import { LiveEditor } from "@/components/notes/live-editor";
import { ProjectIcon } from "@/components/project-icon";
import { shortDate, longDate } from "@/components/notes/model";
import { stripMarkup } from "@/lib/markdown";
import type { SharedNote } from "@/lib/api";
import { FileImg } from "@/components/file-img";

export default function SharedPage() {
  return (
    <Suspense>
      <Shared />
    </Suspense>
  );
}

type SharedTaskList = { projectId: string; name: string; icon: string; owner: string; open: number; sharedAt: string };

const title = (n: SharedNote) => n.label || stripMarkup(n.preview ?? "").split("\n")[0] || (n.type === "image" ? "Image" : "Untitled");
const ICON = { link: Link2, code: Code2, image: ImageIcon, text: null } as const;

function Shared() {
  const search = useSearchParams();
  // each is a copy encrypted for me; one this device can't open (no project) is left out
  const { data: allNotes } = useSWR<SharedNote[]>("/api/shared");
  const { data: allLists } = useSWR<SharedTaskList[]>("/api/shared/tasks");
  const list = useMemo(() => allNotes?.filter((n) => n.project), [allNotes]);
  const lists = useMemo(() => allLists?.filter((l) => l.name !== undefined), [allLists]);
  const [q, setQ] = useState("");
  const selectedId = search.get("n");
  const select = (id: string | null) => setQuery(id ? `/shared?n=${id}` : "/shared");

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (list ?? []).filter((n) => !t || [title(n), n.owner, n.project.name, n.preview].some((v) => v?.toLowerCase().includes(t)));
  }, [list, q]);

  // Desktop: open the first note automatically, like the project view.
  useEffect(() => {
    if (!selectedId && shown.length && window.matchMedia("(min-width: 768px)").matches) select(shown[0].id);
  }, [selectedId, shown]);  

  const owners = new Set((list ?? []).map((n) => n.owner)).size;

  return (
    <PageFrame
      icon={<Users size={16} />}
      title="Shared with me"
      subtitle={
        list
          ? `${list.length} note${list.length === 1 ? "" : "s"}${lists?.length ? ` · ${lists.length} task list${lists.length === 1 ? "" : "s"}` : ""} from ${owners} ${owners === 1 ? "person" : "people"} · view only`
          : "Loading…"
      }
      toolbar={<FrameSearch value={q} onChange={setQ} placeholder="Search shared notes" />}
      panelClassName="!overflow-hidden"
    >
      {list && list.length === 0 && lists && lists.length === 0 ? (
        <div className="grid h-full place-items-center p-6">
          <Empty icon={<Users size={22} />} title="Nothing shared with you yet">
            When someone shares a note or a task list with your username, it shows up here.
          </Empty>
        </div>
      ) : (
        <div className="grid h-full grid-cols-[minmax(0,1fr)] md:grid-cols-[minmax(260px,320px)_minmax(0,1fr)]">
          <ul className={clsx("scroll-thin min-h-0 overflow-y-auto border-line p-1.5 md:border-r", selectedId && "max-md:hidden")}>
            {!!lists?.length && (
              <>
                <li className="px-2.5 pb-1 pt-1.5 text-[12px] font-semibold text-faint">Task lists</li>
                {lists
                  .filter((l) => !q.trim() || [l.name, l.owner].some((v) => v.toLowerCase().includes(q.trim().toLowerCase())))
                  .map((l) => (
                    <li key={l.projectId}>
                      <Link href={`/shared/tasks/${l.projectId}`} className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 hover:bg-fg/[0.04]">
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[7px] bg-fg/[0.06]">
                          <ListTodo size={14} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13.5px] font-semibold">{l.name}</span>
                          <span className="block truncate text-[12.5px] text-faint">
                            {l.open} open · from {l.owner}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                {!!shown.length && <li className="px-2.5 pb-1 pt-3 text-[12px] font-semibold text-faint">Notes</li>}
              </>
            )}
            {shown.map((n) => {
              const Icon = ICON[n.type];
              return (
                <li key={n.id}>
                  <button
                    onClick={() => select(n.id)}
                    className={clsx("flex w-full items-start gap-2.5 rounded-[8px] px-2.5 py-2 text-left", n.id === selectedId ? "bg-notes-sel" : "hover:bg-fg/[0.04]")}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        {Icon && <Icon size={12} className="shrink-0 text-faint" />}
                        <span className="truncate text-[13.5px] font-semibold">{title(n)}</span>
                      </span>
                      <span className="mt-0.5 flex gap-2 text-[12.5px]">
                        <span className="shrink-0 text-fg/70">{shortDate(n.sharedAt)}</span>
                        <span className="truncate text-faint">from {n.owner} · {n.project.name}</span>
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
            {list && shown.length === 0 && <li className="px-3 py-10 text-center text-[13px] text-faint">No matches.</li>}
          </ul>
          <section className={clsx("min-h-0 overflow-y-auto bg-pane", !selectedId && "max-md:hidden")}>
            {selectedId ? <SharedView id={selectedId} onBack={() => select(null)} /> : <div className="grid h-full place-items-center text-[14px] text-faint">Select a note</div>}
          </section>
        </div>
      )}
    </PageFrame>
  );
}

function SharedView({ id, onBack }: { id: string; onBack: () => void }) {
  const { data: note, error } = useSWR<SharedNote & { content: string }>(`/api/shared/${id}`);
  if (error) return <p className="p-10 text-center text-[14px] text-muted">{(error as Error).message}</p>;
  if (!note) return <p className="p-10 text-center text-[14px] text-faint">Loading…</p>;
  return (
    <article className="px-4 pb-10 pt-2.5 md:px-5">
      <div className="mb-2 flex items-center gap-2">
        <button onClick={onBack} className="flex items-center text-[14px] font-medium md:hidden">
          <ChevronLeft size={20} /> Back
        </button>
        <span className="mx-auto flex items-center gap-1.5 rounded-full bg-fg/[0.06] px-2.5 py-1 text-[11.5px] text-muted">
          <Eye size={12} /> View only · shared by <b className="text-fg">{note.owner}</b> · <ProjectIcon value={note.project.icon} size={11} /> {note.project.name}
        </span>
      </div>
      <p className="mb-1.5 text-center text-[11.5px] text-faint">{longDate(note.updatedAt)}</p>
      <h1 className="text-[22px] font-bold leading-tight tracking-[-0.02em]">{note.label || "Untitled"}</h1>
      {note.type === "image" ? (
        <FileImg id={note.content} alt={note.label} className="min-h-24 mt-3 max-h-[70vh] w-full rounded-[10px] object-contain ring-1 ring-line" />
      ) : (
        <LiveEditor value={note.content} onChange={() => {}} readOnly wholeCode={note.type === "code"} />
      )}
    </article>
  );
}
