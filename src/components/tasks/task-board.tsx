"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import clsx from "clsx";
import { useToast } from "../ui/toast";
import { TaskKanban } from "./task-kanban";
import { TaskDetail } from "./task-detail";
import { useTaskActions, useToday } from "./use-tasks";
import type { Task, TaskStatus } from "@/lib/tasks";

/**
 * Kanban board + a detail panel that slides in from the right (full screen on phones).
 * Used by a project's Tasks tab (owner), the cross-project Tasks page (owner) and shared task lists (read-only).
 */
export function TaskBoard({
  tasks,
  selectedId,
  onSelect,
  projectId,
  readOnly,
  showProject,
  sharedNoteHref,
  emptyHint,
}: {
  tasks: Task[] | undefined;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** set → quick add creates tasks in this project */
  projectId?: string;
  readOnly?: boolean;
  showProject?: boolean;
  sharedNoteHref?: (itemId: string) => string;
  emptyHint?: React.ReactNode;
}) {
  const today = useToday();
  const toast = useToast();
  const { update, create } = useTaskActions();
  const list = useMemo(() => tasks ?? [], [tasks]);
  const allTags = useMemo(() => [...new Set(list.flatMap((t) => t.tags))].sort(), [list]);
  const selected = list.find((t) => t.id === selectedId) ?? null;
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  /** Status + position change; finishing a task offers Undo. */
  const move = useCallback(
    (t: Task, status: TaskStatus, position: number) => {
      const patch: Partial<Task> = {};
      if (status !== t.status) patch.status = status;
      if (position !== t.position) patch.position = position;
      if (!Object.keys(patch).length) return;
      if (status === "done" && t.status !== "done")
        toast(`Done: ${t.title.slice(0, 40)}`, "ok", { label: "Undo", onClick: () => update({ ...t, status: "done" }, { status: t.status, position: t.position }) });
      update(t, patch);
    },
    [toast, update],
  );
  /** Status picked in the detail panel: move the card to the top of its new column. */
  const setStatus = useCallback(
    (t: Task, status: TaskStatus) => {
      const top = Math.min(0, ...list.filter((x) => x.status === status).map((x) => x.position)) - 1;
      move(t, status, top);
    },
    [list, move],
  );

  // Clicking outside the panel closes it (pending edits are saved on unmount). Clicking another card switches to it;
  // menus, dialogs and toasts don't count as "outside".
  useEffect(() => {
    if (!selected) return;
    const onDown = (e: PointerEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el?.isConnected) return;
      if (el.closest('aside[aria-label="Task details"], [data-card], [role="dialog"], [role="menu"], [aria-live]')) return;
      onSelect(null);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [selected, onSelect]);

  // Esc closes the panel (unless you're typing in it or a menu is open).
  useEffect(() => {
    if (!selected) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      // not while typing, and not when a modal is open (its own Esc closes it first)
      if (e.key === "Escape" && !e.defaultPrevented && !/INPUT|TEXTAREA/.test(el.tagName) && !document.querySelector('[aria-modal="true"], [role="menu"]')) onSelect(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, onSelect]);

  return (
    <>
      <div className="glass flex min-h-[70vh] flex-col overflow-hidden rounded-[16px] md:min-h-0 md:flex-1">
        {tasks ? (
          <TaskKanban
            tasks={list}
            today={today}
            selectedId={selectedId}
            onOpen={(id) => onSelect(id === selectedId ? null : id)}
            onMove={readOnly ? undefined : move}
            onQuickAdd={
              readOnly || !projectId
                ? undefined
                : (status, p) => {
                    const top = Math.min(0, ...list.filter((x) => x.status === status).map((x) => x.position)) - 1;
                    create(projectId, { title: p.title, status, priority: p.priority, tags: p.tags, dueDate: p.dueDate ?? null, position: top });
                  }
            }
            readOnly={readOnly}
            showProject={showProject}
            emptyHint={emptyHint}
          />
        ) : (
          <p className="p-6 text-center text-[13px] text-faint">Loading…</p>
        )}
      </div>

      {mounted &&
        selected &&
        createPortal(
          <aside
            className={clsx(
              "animate-pop fixed z-[35] flex flex-col overflow-hidden bg-pane-solid",
              // phones: full screen · desktop: a panel on the right, the board stays usable beside it
              "inset-0 pt-[env(safe-area-inset-top)] md:inset-auto md:bottom-2.5 md:right-2.5 md:top-[68px] md:w-[min(600px,calc(100vw-360px))] md:rounded-[16px] md:pt-0 md:shadow-[0_24px_60px_-20px_rgba(0,0,0,0.45),0_0_0_1px_var(--line)]",
            )}
            aria-label="Task details"
          >
            <TaskDetail
              task={selected}
              today={today}
              allTags={allTags}
              readOnly={readOnly}
              onClose={() => onSelect(null)}
              onStatus={readOnly ? undefined : setStatus}
              sharedNoteHref={sharedNoteHref}
            />
          </aside>,
          document.body,
        )}
    </>
  );
}
