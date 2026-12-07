"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import clsx from "clsx";
import {
  CalendarDays, Check, ChevronLeft, CircleDot, Download, Eye, ExternalLink, File as FileIcon, FileText, Flag, Image as ImageIcon, Link2, Lock, Paperclip, Plus, Search, Tag as TagIcon, Trash2, Upload, X,
} from "lucide-react";
import { Button, Modal, Popover } from "../ui/primitives";
import { useToast } from "../ui/toast";
import { Favicon, hostOf, useLinkMeta } from "../link-meta";
import { LiveEditor } from "../notes/live-editor";
import { ProjectIcon } from "../project-icon";
import { PriorityDot, StatusCircle, TagPicker } from "./task-bits";
import { useTaskActions } from "./use-tasks";
import { SketchSection } from "./task-sketch";
import { api, type Item } from "@/lib/api";
import { shrinkImage } from "@/lib/image";
import { stripMarkup } from "@/lib/markdown";
import {
  LIMITS, PRIORITY_META, STATUS_META, TASK_PRIORITY, TASK_STATUS, addDays, dueLabel, type Task, type TaskResource,
} from "@/lib/tasks";
import { FileImg, FileLink } from "../file-img";

const fmtSize = (n: number) => (n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

export function TaskDetail({
  task,
  today,
  allTags,
  readOnly,
  onClose,
  onStatus,
  sharedNoteHref,
}: {
  task: Task | null;
  today: string;
  allTags: string[];
  readOnly?: boolean;
  onClose?: () => void;
  /** status changes go through the board so "done" gets the Undo toast */
  onStatus?: (t: Task, status: Task["status"]) => void;
  /** viewer: where an openable shared note lives */
  sharedNoteHref?: (itemId: string) => string;
}) {
  if (!task)
    return (
      <div className="grid h-full place-items-center p-10 text-center text-[15px] text-faint">
        <div>
          <StatusCircle status="todo" size={36} />
          <p className="mt-3">No task selected</p>
        </div>
      </div>
    );
  return <Editor key={task.id} task={task} today={today} allTags={allTags} readOnly={readOnly} onClose={onClose} onStatus={onStatus} sharedNoteHref={sharedNoteHref} />;
}

function Editor({
  task,
  today,
  allTags,
  readOnly,
  onClose,
  onStatus,
  sharedNoteHref,
}: {
  task: Task;
  today: string;
  allTags: string[];
  readOnly?: boolean;
  onClose?: () => void;
  onStatus?: (t: Task, status: Task["status"]) => void;
  sharedNoteHref?: (itemId: string) => string;
}) {
  const { update, remove } = useTaskActions();
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes);
  const [saving, setSaving] = useState<"" | "saving" | "saved">("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const pending = useRef<Partial<Task> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const taskRef = useRef(task);
  taskRef.current = task;

  // Text fields autosave after a pause (like notes); everything else saves immediately.
  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    const patch = pending.current;
    pending.current = null;
    if (!patch) return;
    setSaving("saving");
    await update(taskRef.current, patch);
    setSaving("saved");
  }, [update]);
  const queue = (patch: Partial<Task>) => {
    pending.current = { ...pending.current, ...patch };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 600);
  };
  useEffect(() => () => void flush(), [flush]);

  const save = (patch: Partial<Task>) => update(task, patch);
  const setTaskStatus = (s: Task["status"]) => (onStatus ? onStatus(task, s) : save({ status: s }));
  const hasFiles = task.resources.some((r) => r.kind === "file");

  const dueLbl = task.dueDate ? dueLabel(task.dueDate, today, task.status === "done") : null;
  const dueTone = dueLbl?.tone === "red" ? "text-danger" : dueLbl?.tone === "orange" ? "text-orange-600 dark:text-orange-400" : "";

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Top bar */}
      <div className="flex h-12 shrink-0 items-center gap-1 border-b border-line px-2">
        {onClose && (
          <button onClick={onClose} className="press flex h-9 items-center gap-0.5 rounded-[8px] pr-2 text-[16px] font-medium md:hidden">
            <ChevronLeft size={24} /> Board
          </button>
        )}
        {task.project ? (
          <Link href={`/projects/${task.project.id}?tab=tasks&t=${task.id}`} className="flex min-w-0 items-center gap-1.5 rounded-[7px] px-2 py-1 text-[12.5px] text-muted hover:bg-fg/[0.06] hover:text-fg max-md:hidden">
            <ProjectIcon value={task.project.icon} color={task.project.color} size={13} /> <span className="truncate">{task.project.name}</span>
          </Link>
        ) : (
          <span className="flex items-center gap-1.5 px-2 text-[12.5px] text-faint max-md:hidden">
            <StatusCircle status={task.status} size={14} /> {STATUS_META[task.status].label}
          </span>
        )}
        <div className="flex-1" />
        <span className="px-1.5 text-[11.5px] text-faint">{saving === "saving" ? "Saving…" : saving === "saved" ? "Saved" : ""}</span>
        {readOnly && (
          <span className="flex h-7 items-center gap-1.5 rounded-full bg-fg/[0.06] px-2.5 text-[11.5px] text-muted">
            <Eye size={12} /> View only
          </span>
        )}
        {!readOnly && (
          <IconBtn label="Delete task" danger onClick={() => (hasFiles ? setConfirmDelete(true) : remove(task))}>
            <Trash2 size={16} />
          </IconBtn>
        )}
        {onClose && (
          <IconBtn label="Close (Esc)" className="max-md:hidden" onClick={onClose}>
            <X size={17} />
          </IconBtn>
        )}
      </div>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto [overflow-anchor:none]">
        <article className="mx-auto max-w-[680px] px-5 pb-16 pt-6 md:px-8">
          {/* Title */}
          <div className="flex items-start gap-3">
            <button
              type="button"
              disabled={readOnly}
              onClick={() => setTaskStatus(task.status === "done" ? "todo" : "done")}
              aria-label={task.status === "done" ? "Reopen task" : "Mark task done"}
              title={readOnly ? undefined : task.status === "done" ? "Reopen" : "Mark done"}
              className="press mt-[3px] rounded-full enabled:hover:scale-105"
            >
              <StatusCircle status={task.status} size={26} />
            </button>
            <AutoTextarea
              value={title}
              readOnly={readOnly}
              onChange={(v) => {
                const clean = v.replace(/\n/g, " ");
                setTitle(clean);
                if (clean.trim()) queue({ title: clean.trim().slice(0, LIMITS.title) });
              }}
              placeholder="Task title"
              className={clsx("text-[23px] font-bold leading-[1.25] tracking-[-0.02em]", task.status === "done" && "text-muted line-through decoration-2")}
            />
          </div>

          {/* Properties — one row each, the value opens a small menu */}
          <div className="mt-5 space-y-0.5">
            <Prop icon={CircleDot} label="Status">
              <Pick
                readOnly={readOnly}
                value={<><StatusCircle status={task.status} size={15} /> {STATUS_META[task.status].label}</>}
                options={TASK_STATUS.map((s) => ({ key: s, node: <><StatusCircle status={s} size={15} /> {STATUS_META[s].label}</>, active: s === task.status, onPick: () => setTaskStatus(s) }))}
              />
            </Prop>
            <Prop icon={Flag} label="Priority">
              <Pick
                readOnly={readOnly}
                value={<><PriorityDot p={task.priority} /> {PRIORITY_META[task.priority].label}</>}
                options={TASK_PRIORITY.slice().reverse().map((p) => ({ key: p, node: <><PriorityDot p={p} /> {PRIORITY_META[p].label}</>, active: p === task.priority, onPick: () => save({ priority: p }) }))}
              />
            </Prop>
            <Prop icon={CalendarDays} label="Due date">
              <Pick
                readOnly={readOnly}
                value={
                  task.dueDate ? (
                    <span className={clsx("font-medium", dueTone)}>
                      {dueLbl!.tone === "muted" ? dueLbl!.text : `${dueLbl!.text} · ${new Date(task.dueDate + "T00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" })}`}
                    </span>
                  ) : (
                    <span className="text-faint">Empty</span>
                  )
                }
                options={[
                  { key: "today", node: <>Today</>, active: task.dueDate === today, onPick: () => save({ dueDate: today }) },
                  { key: "tomorrow", node: <>Tomorrow</>, active: task.dueDate === addDays(today, 1), onPick: () => save({ dueDate: addDays(today, 1) }) },
                  { key: "week", node: <>Next week</>, active: task.dueDate === addDays(today, 7), onPick: () => save({ dueDate: addDays(today, 7) }) },
                ]}
                footer={(close) => (
                  <>
                    <label className="relative flex w-full cursor-pointer items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-[13px] hover:bg-fg/[0.07]">
                      <CalendarDays size={14} className="text-muted" /> Pick a date…
                      <input
                        type="date"
                        value={task.dueDate ?? ""}
                        onChange={(e) => {
                          save({ dueDate: e.target.value || null });
                          close();
                        }}
                        aria-label="Due date"
                        className="absolute inset-0 cursor-pointer opacity-0"
                      />
                    </label>
                    {task.dueDate && (
                      <button type="button" onClick={() => (save({ dueDate: null }), close())} className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-[13px] text-muted hover:bg-fg/[0.07]">
                        <X size={14} /> Clear date
                      </button>
                    )}
                  </>
                )}
              />
            </Prop>
            <Prop icon={TagIcon} label="Tags" top>
              <div className="px-1 py-1">
                <TagPicker value={task.tags} options={allTags} readOnly={readOnly} onChange={(tags) => save({ tags })} />
              </div>
            </Prop>
          </div>

          <div className="my-6 h-px bg-line" />
          <Resources task={task} readOnly={readOnly} sharedNoteHref={sharedNoteHref} />
          <div className="my-6 h-px bg-line" />
          {(!readOnly || task.drawingAt) && (
            <>
              <SketchSection task={task} readOnly={readOnly} />
              <div className="my-6 h-px bg-line" />
            </>
          )}

          {/* Notes */}
          <section>
            <SectionTitle icon={FileText}>Notes</SectionTitle>
            {readOnly && !notes.trim() ? (
              <p className="text-[13.5px] text-faint">No notes.</p>
            ) : (
              <LiveEditor
                value={notes}
                readOnly={readOnly}
                onChange={(v) => {
                  setNotes(v);
                  queue({ notes: v });
                }}
                placeholder="Add details, decisions, links…"
              />
            )}
          </section>

          <p className="mt-12 text-[11.5px] text-faint">
            Created {new Date(task.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}
            {" · "}Updated {new Date(task.updatedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
            {task.completedAt && ` · Completed ${new Date(task.completedAt).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`}
          </p>
        </article>
      </div>

      <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete task?">
        <p className="text-sm text-muted">“{task.title}” and the files uploaded to it will be deleted on every device. Linked notes are kept.</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button onClick={() => setConfirmDelete(false)}>Cancel</Button>
          <Button
            variant="danger"
            onClick={() => {
              setConfirmDelete(false);
              remove(task);
            }}
          >
            Delete
          </Button>
        </div>
      </Modal>
    </div>
  );
}

function IconBtn({ label, onClick, children, danger, className }: { label: string; onClick: () => void; children: React.ReactNode; danger?: boolean; className?: string }) {
  return (
    <button
      type="button"
      aria-label={label.replace(/ \(.*\)$/, "")}
      title={label}
      onClick={onClick}
      className={clsx("press grid h-8 w-8 place-items-center rounded-[8px] text-muted hover:bg-fg/[0.07]", danger ? "hover:text-danger" : "hover:text-fg", className)}
    >
      {children}
    </button>
  );
}

function SectionTitle({ icon: Icon, children, action }: { icon: typeof FileText; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mb-2 flex items-center gap-2">
      <Icon size={15} className="text-faint" />
      <h3 className="text-[13.5px] font-semibold text-fg/80">{children}</h3>
      {action && <div className="ml-auto">{action}</div>}
    </div>
  );
}

/** One property row: icon + label on the left, the value on the right. */
function Prop({ icon: Icon, label, children, top }: { icon: typeof FileText; label: string; children: React.ReactNode; top?: boolean }) {
  return (
    <div className={clsx("grid min-h-[36px] grid-cols-[124px_minmax(0,1fr)] gap-2", top ? "items-start" : "items-center")}>
      <span className={clsx("flex items-center gap-2 text-[13.5px] text-muted", top && "pt-2")}>
        <Icon size={15} className="text-faint" /> {label}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Value button that opens a small menu of options (read-only: just the value). */
function Pick({
  value,
  options,
  footer,
  readOnly,
}: {
  value: React.ReactNode;
  options: { key: string; node: React.ReactNode; active: boolean; onPick: () => void }[];
  footer?: (close: () => void) => React.ReactNode;
  readOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  if (readOnly) return <span className="flex h-8 items-center gap-2 px-2 text-[13.5px]">{value}</span>;
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={clsx("flex h-8 max-w-full items-center gap-2 rounded-[7px] px-2 text-[13.5px] transition hover:bg-fg/[0.06]", open && "bg-fg/[0.06]")}
      >
        {value}
      </button>
      <Popover open={open} onClose={() => setOpen(false)} className="left-0 top-9 w-52">
        {options.map((o) => (
          <button
            key={o.key}
            type="button"
            onClick={() => {
              o.onPick();
              setOpen(false);
            }}
            className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-[13px] hover:bg-fg/[0.07]"
          >
            {o.node}
            {o.active && <Check size={14} className="ml-auto" />}
          </button>
        ))}
        {footer && (
          <>
            <div className="my-1 h-px bg-line" />
            {footer(() => setOpen(false))}
          </>
        )}
      </Popover>
    </div>
  );
}

function AutoTextarea({ value, onChange, className, placeholder, readOnly }: { value: string; onChange: (v: string) => void; className?: string; placeholder?: string; readOnly?: boolean }) {
  return (
    <div className={clsx("relative min-w-0 flex-1", className)}>
      {/* the hidden copy sizes the box — no height measuring, no jumps */}
      <div aria-hidden className="invisible whitespace-pre-wrap break-words">
        {value || placeholder}
        {"​"}
      </div>
      <textarea
        value={value}
        readOnly={readOnly}
        rows={1}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
        placeholder={placeholder}
        className="absolute inset-0 resize-none overflow-hidden bg-transparent outline-none placeholder:text-faint"
      />
    </div>
  );
}

function Resources({ task, readOnly, sharedNoteHref }: { task: Task; readOnly?: boolean; sharedNoteHref?: (itemId: string) => string }) {
  const { addResource, removeResource } = useTaskActions();
  const toast = useToast();
  const [menu, setMenu] = useState<null | "menu" | "link" | "note">(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  if (readOnly && !task.resources.length) return null;
  const full = task.resources.length >= LIMITS.resources;

  async function upload(files: File[]) {
    setMenu(null);
    setBusy(true);
    for (const f0 of files) {
      try {
        const f = f0.type.startsWith("image/") && f0.type !== "image/svg+xml" ? await shrinkImage(f0) : f0;
        if (f.size > 4 * 1024 * 1024) {
          toast(`${f0.name} is over 4 MB`, "error");
          continue;
        }
        const form = new FormData();
        form.set("attachment", "1");
        form.set("file", f, f0.name);
        const { id } = await api<{ id: string }>("/api/files", { method: "POST", body: form });
        await addResource(task, { kind: "file", fileId: id, label: f0.name.slice(0, 200) });
      } catch (e) {
        toast((e as Error).message, "error");
      }
    }
    setBusy(false);
  }

  return (
    <section
      className={clsx("-mx-2 rounded-[12px] px-2 py-1 transition", over && "bg-fg/[0.04] ring-2 ring-dashed ring-fg/25")}
      onDragOver={(e) => {
        if (readOnly || !e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.stopPropagation();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        if (readOnly || !e.dataTransfer.files.length) return;
        e.preventDefault();
        e.stopPropagation();
        setOver(false);
        upload(Array.from(e.dataTransfer.files));
      }}
    >
      <SectionTitle
        icon={Paperclip}
        action={
          !readOnly && (
            <div className="relative">
              <button
                type="button"
                disabled={full || busy}
                onClick={() => setMenu(menu ? null : "menu")}
                className="flex h-7 items-center gap-1 rounded-[7px] px-2 text-[12.5px] text-muted hover:bg-fg/[0.06] hover:text-fg disabled:opacity-50"
              >
                {busy ? <Upload size={14} className="animate-pulse" /> : <Plus size={14} />} {busy ? "Uploading…" : full ? `Max ${LIMITS.resources}` : "Add"}
              </button>
              <Popover open={menu !== null} onClose={() => setMenu(null)} className="right-0 top-8 w-[300px]">
                {menu === "menu" && (
                  <div className="p-0.5">
                    <MenuRow icon={Link2} label="Paste a link" onClick={() => setMenu("link")} />
                    <MenuRow icon={FileText} label="Pick a note in this project" onClick={() => setMenu("note")} />
                    <MenuRow icon={Upload} label="Upload file or image" hint="max 4 MB" onClick={() => fileRef.current?.click()} />
                  </div>
                )}
                {menu === "link" && (
                  <form
                    className="p-2"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const v = url.trim();
                      const href = /^https?:\/\//i.test(v) ? v : `https://${v}`;
                      if (!v) return;
                      if (await addResource(task, { kind: "link", url: href })) {
                        setUrl("");
                        setMenu(null);
                      }
                    }}
                  >
                    <input autoFocus value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" aria-label="Link URL" className="h-9 w-full rounded-[8px] bg-fg/[0.06] px-3 text-[14px] outline-none" />
                    <div className="mt-2 flex justify-end gap-1.5">
                      <Button size="sm" variant="ghost" type="button" onClick={() => setMenu("menu")}>Back</Button>
                      <Button size="sm" variant="primary" type="submit" disabled={!url.trim()}>Add link</Button>
                    </div>
                  </form>
                )}
                {menu === "note" && <NotePicker projectId={task.projectId} exclude={task.resources.map((r) => r.itemId).filter(Boolean) as string[]} onPick={async (id) => (await addResource(task, { kind: "item", itemId: id })) && setMenu(null)} />}
              </Popover>
              <input
                ref={fileRef}
                type="file"
                multiple
                hidden
                onChange={(e) => {
                  if (e.target.files?.length) upload(Array.from(e.target.files));
                  e.target.value = "";
                }}
              />
            </div>
          )
        }
      >
        Resources {task.resources.length > 0 && <span className="ml-1 font-normal text-faint">{task.resources.length}</span>}
      </SectionTitle>
      {task.resources.length > 0 ? (
        <div className="-mx-2">
          {task.resources.map((r) => (
            <ResourceCard key={r.id} r={r} task={task} readOnly={readOnly} sharedNoteHref={sharedNoteHref} onRemove={() => removeResource(task, r.id)} />
          ))}
        </div>
      ) : (
        <button type="button" onClick={() => setMenu("menu")} className="w-full rounded-[8px] px-2 py-2 text-left text-[13px] text-faint hover:bg-fg/[0.04] hover:text-muted">
          Add a link, a note from this project, or drop a file here.
        </button>
      )}
    </section>
  );
}

function MenuRow({ icon: Icon, label, hint, onClick }: { icon: typeof Link2; label: string; hint?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-2 text-left text-[13.5px] hover:bg-fg/[0.07]">
      <Icon size={15} className="text-muted" /> {label}
      {hint && <span className="ml-auto text-[11.5px] text-faint">{hint}</span>}
    </button>
  );
}

function NotePicker({ projectId, exclude, onPick }: { projectId: string; exclude: string[]; onPick: (id: string) => void }) {
  const { data } = useSWR<{ items: Item[] }>(`/api/projects/${projectId}`);
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const s = q.toLowerCase();
    return (data?.items ?? [])
      .filter((i) => !exclude.includes(i.id))
      .map((i) => ({ i, title: i.label || (i.type === "image" ? "Image" : stripMarkup(i.content).trim().split("\n")[0]) || "Untitled" }))
      .filter(({ title, i }) => !s || title.toLowerCase().includes(s) || i.content.toLowerCase().includes(s))
      .slice(0, 50);
  }, [data, q, exclude]);
  return (
    <div className="p-1">
      <div className="relative m-1">
        <Search size={13} className="absolute left-2 top-2 text-faint" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search notes…" className="h-7 w-full rounded-[7px] bg-fg/[0.06] pl-7 pr-2 text-[13px] outline-none" />
      </div>
      <div className="scroll-thin max-h-64 overflow-y-auto">
        {list.map(({ i, title }) => (
          <button key={i.id} type="button" onClick={() => onPick(i.id)} className="flex w-full items-center gap-2 rounded-[7px] px-2.5 py-1.5 text-left text-[13px] hover:bg-fg/[0.07]">
            {i.type === "link" ? <Favicon url={i.content} size={14} /> : i.type === "image" ? <ImageIcon size={14} className="text-muted" /> : <FileText size={14} className="text-muted" />}
            <span className="truncate">{title}</span>
          </button>
        ))}
        {!data && <p className="px-2.5 py-2 text-[12.5px] text-faint">Loading…</p>}
        {data && list.length === 0 && <p className="px-2.5 py-2 text-[12.5px] text-faint">No notes to add.</p>}
      </div>
    </div>
  );
}

function ResourceCard({ r, task, readOnly, sharedNoteHref, onRemove }: { r: TaskResource; task: Task; readOnly?: boolean; sharedNoteHref?: (itemId: string) => string; onRemove: () => void }) {
  const linkUrl = r.kind === "link" ? r.url : r.kind === "item" && r.item?.type === "link" ? r.item.content.trim() : null;
  const { data: meta } = useLinkMeta(r.kind === "link" ? r.url : null);
  const isImage = r.kind === "file" && !!r.file?.mime.startsWith("image/") && r.file.mime !== "image/svg+xml";

  let icon: React.ReactNode;
  let title: string;
  let sub: string;
  let href: string | null = null;
  let external = false;
  let download: string | undefined;
  if (r.kind === "link") {
    icon = <Favicon url={r.url} size={18} />;
    title = r.label || meta?.title || hostOf(r.url);
    sub = hostOf(r.url);
    href = r.url;
    external = true;
  } else if (r.kind === "item") {
    icon = r.locked ? <Lock size={16} className="text-faint" /> : linkUrl ? <Favicon url={linkUrl} size={18} /> : r.item?.type === "image" ? <ImageIcon size={17} className="text-muted" /> : <FileText size={17} className="text-muted" />;
    title = r.itemTitle ?? (r.item ? r.item.label || (r.item.type === "image" ? "Image" : stripMarkup(r.item.content).trim().split("\n")[0]?.slice(0, 80)) || "Untitled" : "Note");
    sub = r.locked ? "Note · not shared with you" : "Note in this project";
    href = r.locked || !r.itemId ? null : sharedNoteHref ? sharedNoteHref(r.itemId) : `/projects/${task.projectId}?n=${r.itemId}`;
  } else {
    icon = isImage && r.fileId ? <FileImg id={r.fileId} alt="" className="h-8 w-8 rounded-[6px] object-cover" /> : <FileIcon size={17} className="text-muted" />;
    title = r.label || "File";
    sub = r.file ? fmtSize(r.file.size) : "File";
    href = r.fileId ? `file:${r.fileId}` : null;
    external = isImage;
    download = isImage ? undefined : r.label || "file";
  }
  const body = (
    <>
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[6px] bg-fg/[0.05]">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-[13.5px] font-medium">{title}</span>
          <span className="shrink-0 truncate text-[12px] text-faint">{sub}</span>
        </span>
      </span>
      {href && (download ? <Download size={14} className="shrink-0 text-faint" /> : external ? <ExternalLink size={14} className="shrink-0 text-faint" /> : null)}
    </>
  );
  const cls = "flex h-11 min-w-0 flex-1 items-center gap-2.5 px-2";
  return (
    <div className={clsx("group flex items-center rounded-[8px] transition hover:bg-fg/[0.045]", r.locked && "opacity-70")} title={r.locked ? "The owner hasn't shared this note with you" : undefined}>
      {!href ? (
        <div className={cls}>{body}</div>
      ) : href.startsWith("file:") ? (
        <FileLink id={href.slice(5)} name={download} className={cls}>
          {body}
        </FileLink>
      ) : external || download ? (
        <a href={href} target={download ? undefined : "_blank"} rel="noopener noreferrer" download={download} className={cls}>
          {body}
        </a>
      ) : (
        <Link href={href} className={cls}>
          {body}
        </Link>
      )}
      {!readOnly && (
        <button type="button" aria-label="Remove resource" onClick={onRemove} className="mr-1 grid h-7 w-7 shrink-0 place-items-center rounded-full text-faint opacity-0 hover:bg-fg/[0.07] hover:text-fg focus:opacity-100 group-hover:opacity-100 max-md:opacity-100">
          <X size={14} />
        </button>
      )}
    </div>
  );
}
