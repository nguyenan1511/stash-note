"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import clsx from "clsx";
import { Link2 } from "lucide-react";
import { Empty } from "@/components/ui/primitives";
import { FrameSearch, PageFrame } from "@/components/page-frame";
import { LinkList, matchLink, sortLinks, type LinkItem } from "@/components/links/link-list";

type Group = "project" | "recent";

/** Every saved link across projects, one click to open. */
export default function LinksPage() {
  const { data, isLoading } = useSWR<LinkItem[]>("/api/links");
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<Group>("project");
  const all = useMemo(() => data ?? [], [data]);

  const groups = useMemo(() => {
    const list = sortLinks(all.filter((l) => matchLink(l, q.trim())));
    if (group === "recent") return [{ title: "", items: list }];
    const by = new Map<string, LinkItem[]>();
    for (const l of list) {
      const k = l.project?.name ?? "Other";
      by.set(k, [...(by.get(k) ?? []), l]);
    }
    return [...by.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { sensitivity: "base" })).map(([title, items]) => ({ title, items }));
  }, [all, q, group]);

  const projects = new Set(all.map((l) => l.projectId)).size;

  return (
    <PageFrame
      icon={<Link2 size={16} />}
      title="Links"
      subtitle={data ? `${all.length} link${all.length === 1 ? "" : "s"} · ${projects} project${projects === 1 ? "" : "s"}` : undefined}
      toolbar={
        all.length > 0 && (
          <>
            <div className="flex shrink-0 rounded-full bg-fg/[0.06] p-0.5 text-[12.5px] font-medium">
              {(
                [
                  ["project", "By project"],
                  ["recent", "Recent"],
                ] as const
              ).map(([id, label]) => (
                <button key={id} onClick={() => setGroup(id)} className={clsx("press h-7 rounded-full px-2.5", group === id ? "bg-accent text-on-accent" : "text-muted hover:text-fg")}>
                  {label}
                </button>
              ))}
            </div>
            <FrameSearch value={q} onChange={setQ} placeholder="Search title, address, project" />
          </>
        )
      }
      panelClassName="py-1"
    >
      {isLoading && !data ? (
        <div className="space-y-1 p-2">{[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-14 animate-pulse rounded-[12px] bg-fg/[0.05]" />)}</div>
      ) : all.length === 0 ? (
        <div className="grid place-items-center px-6 py-16">
          <Empty icon={<Link2 size={22} />} title="No links yet">
            Paste a web address into any project and it shows up here, one click away.
          </Empty>
        </div>
      ) : groups.every((g) => !g.items.length) ? (
        <p className="px-3 py-10 text-center text-[13px] text-faint">No links match “{q}”</p>
      ) : (
        <LinkList groups={groups} showProject={group === "recent"} />
      )}
    </PageFrame>
  );
}
