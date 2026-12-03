"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import useSWR, { mutate } from "swr";
import clsx from "clsx";
import { Check, Eye, Loader2, PenLine, Trash2 } from "lucide-react";
import { Button, Modal } from "../ui/primitives";
import { useToast } from "../ui/toast";
import { api } from "@/lib/api";
import { useAppDark } from "@/lib/shiki";
import type { Task } from "@/lib/tasks";
import { OPEN_TASKS_KEY, projectTasksKey } from "./use-tasks";
import type { Scene } from "./excalidraw-canvas";

const Canvas = dynamic(() => import("./excalidraw-canvas"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center text-[13px] text-faint">
      <span className="flex items-center gap-2">
        <Loader2 size={16} className="animate-spin" /> Loading whiteboard…
      </span>
    </div>
  ),
});

type Drawing = { data: string; preview: string; updatedAt: string } | null;

/** "Sketch" section of the task panel: thumbnail (or an empty state) that opens the Excalidraw editor. */
export function SketchSection({ task, readOnly }: { task: Task; readOnly?: boolean }) {
  const key = task.drawingAt ? `/api/tasks/${task.id}/drawing` : null;
  const { data: drawing, isLoading } = useSWR<Drawing>(key, { refreshInterval: 0, revalidateOnFocus: false });
  const [open, setOpen] = useState(false);
  // never open the editor before an existing sketch has loaded — its first autosave would overwrite it
  const ready = !task.drawingAt || drawing !== undefined;
  const openEditor = () => ready && setOpen(true);

  if (readOnly && !task.drawingAt) return null;
  const preview = drawing?.preview;
  return (
    <section>
      <div className="mb-2 flex items-center gap-2">
        <PenLine size={15} className="text-faint" />
        <h3 className="text-[13.5px] font-semibold text-fg/80">Sketch</h3>
        {task.drawingAt && !readOnly && (
          <button type="button" disabled={!ready} onClick={openEditor} className="ml-auto flex h-7 items-center gap-1 rounded-[7px] px-2 text-[12.5px] text-muted hover:bg-fg/[0.06] hover:text-fg">
            <PenLine size={13} /> Edit
          </button>
        )}
      </div>
      {task.drawingAt ? (
        <button
          type="button"
          disabled={!ready}
          onClick={openEditor}
          aria-label={readOnly ? "View sketch" : "Edit sketch"}
          className="group relative block w-full overflow-hidden rounded-[10px] bg-white shadow-[0_1px_3px_rgba(0,0,0,0.1)] transition hover:shadow-[0_6px_16px_-8px_rgba(0,0,0,0.35)]"
        >
          {preview ? (
            // SVG rendered by the owner's browser — shown via <img>, so nothing in it can run
            <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(preview)}`} alt="Sketch preview" className="mx-auto max-h-[260px] w-auto max-w-full object-contain p-2" />
          ) : (
            <div className="grid h-32 place-items-center text-[12.5px] text-neutral-500">{isLoading ? "Loading preview…" : "Open sketch"}</div>
          )}
          <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-medium text-white opacity-0 transition group-hover:opacity-100">
            {readOnly ? <><Eye size={11} /> View</> : <><PenLine size={11} /> Edit</>}
          </span>
        </button>
      ) : (
        <button
          type="button"
          onClick={openEditor}
          className="flex w-full items-center gap-2 rounded-[8px] px-2 py-2 text-left text-[13px] text-faint hover:bg-fg/[0.04] hover:text-muted"
        >
          Draw a diagram, wireframe or flow with Excalidraw.
        </button>
      )}
      {open && <SketchEditor task={task} initial={drawing ?? null} readOnly={readOnly} onClose={() => setOpen(false)} />}
    </section>
  );
}

/** Full-screen Excalidraw. Autosaves ~1.2 s after you stop drawing, and once more when closed. */
function SketchEditor({ task, initial, readOnly, onClose }: { task: Task; initial: Drawing; readOnly?: boolean; onClose: () => void }) {
  const dark = useAppDark();
  const toast = useToast();
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [confirmClear, setConfirmClear] = useState(false);
  const pending = useRef<null | (() => Promise<void>)>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [scene] = useState<Scene | null>(() => {
    try {
      return initial ? (JSON.parse(initial.data) as Scene) : null;
    } catch {
      return null;
    }
  });

  const refreshLists = useCallback(() => {
    mutate(projectTasksKey(task.projectId));
    mutate(OPEN_TASKS_KEY);
    mutate(`/api/tasks/${task.id}/drawing`);
  }, [task.id, task.projectId]);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    const run = pending.current;
    pending.current = null;
    if (run) await run();
  }, []);

  const onChange = useCallback<NonNullable<React.ComponentProps<typeof Canvas>["onChange"]>>(
    (elements, files, bg) => {
      pending.current = async () => {
        setState("saving");
        try {
          const { snapshot } = await import("./excalidraw-canvas");
          const snap = await snapshot(elements, files, bg);
          if (!elements.some((e) => !e.isDeleted)) await api(`/api/tasks/${task.id}/drawing`, { method: "DELETE" });
          else await api(`/api/tasks/${task.id}/drawing`, { method: "PUT", json: { data: snap.data, preview: snap.preview } });
          setState("saved");
        } catch (e) {
          setState("error");
          toast((e as Error).message, "error");
        }
      };
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, 1200);
    },
    [flush, task.id, toast],
  );

  const close = useCallback(async () => {
    await flush();
    refreshLists();
    onClose();
  }, [flush, onClose, refreshLists]);

  // Esc is Excalidraw's own (deselect / close menus); closing is the Done button. Save if the tab is closed.
  useEffect(() => {
    const before = (e: BeforeUnloadEvent) => {
      if (pending.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", before);
    return () => window.removeEventListener("beforeunload", before);
  }, []);

  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Sketch" className="fixed inset-0 z-[60] flex flex-col bg-pane-solid">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-3 pt-[env(safe-area-inset-top)]">
        <PenLine size={16} className="text-faint" />
        <span className="min-w-0 truncate text-[14px] font-semibold">{task.title}</span>
        <span className="shrink-0 text-[12px] text-faint">· Sketch{readOnly ? " · view only" : ""}</span>
        <span className={clsx("ml-auto text-[12px]", state === "error" ? "text-danger" : "text-faint")}>
          {state === "saving" ? "Saving…" : state === "saved" ? "Saved" : state === "error" ? "Not saved" : ""}
        </span>
        {!readOnly && task.drawingAt && (
          <button type="button" onClick={() => setConfirmClear(true)} aria-label="Delete sketch" title="Delete sketch" className="grid h-8 w-8 place-items-center rounded-[8px] text-muted hover:bg-danger/10 hover:text-danger">
            <Trash2 size={16} />
          </button>
        )}
        <Button size="sm" variant="primary" onClick={close}>
          <Check size={15} /> Done
        </Button>
      </div>
      <div className="min-h-0 flex-1">
        <Canvas initial={scene} dark={dark} readOnly={readOnly} onChange={readOnly ? undefined : onChange} />
      </div>
      <Modal open={confirmClear} onClose={() => setConfirmClear(false)} title="Delete sketch?">
        <p className="text-sm text-muted">The drawing on “{task.title}” will be deleted on every device.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button onClick={() => setConfirmClear(false)}>Cancel</Button>
          <Button
            variant="danger"
            onClick={async () => {
              setConfirmClear(false);
              pending.current = null;
              await api(`/api/tasks/${task.id}/drawing`, { method: "DELETE" }).catch((e) => toast(e.message, "error"));
              refreshLists();
              onClose();
            }}
          >
            Delete
          </Button>
        </div>
      </Modal>
    </div>,
    document.body,
  );
}
