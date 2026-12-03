"use client";

import { useEffect, useMemo, useState } from "react";
import useSWR, { mutate } from "swr";
import clsx from "clsx";
import { AlertTriangle, ChevronDown, ExternalLink, FileText, FolderKanban, Keyboard, ListTodo, Pencil, Plus, Trash2 } from "lucide-react";
import { Button, Field, Input, Modal } from "./ui/primitives";
import { useToast } from "./ui/toast";
import { ProjectIcon } from "./project-icon";
import { api, type Me, type Project } from "@/lib/api";
import {
  comboFromEvent,
  comboId,
  comboProblem,
  formatCombo,
  isMac,
  MAX_SHORTCUTS,
  newShortcutId,
  PAGES,
  urlSchema,
  type Combo,
  type PageKey,
  type Shortcut,
  type ShortcutTarget,
} from "@/lib/shortcuts";

export function Kbd({ combo }: { combo: Combo }) {
  const [text, setText] = useState("");
  useEffect(() => setText(formatCombo(combo)), [combo]); // platform is only known on the client
  return <kbd className="inline-flex h-7 min-w-[2.5rem] items-center justify-center rounded-[7px] bg-fg/[0.07] px-2 font-sans text-[13px] font-semibold tracking-wide shadow-[inset_0_-1px_0_var(--line)]">{text || "…"}</kbd>;
}

/** Settings → Keyboard shortcuts: jump to a project, a page or any link with your own keys. */
export function ShortcutSettings({ className }: { className?: string }) {
  const { data: me } = useSWR<Me>("/api/me", { refreshInterval: 0 });
  const { data: projects } = useSWR<Project[]>("/api/projects");
  const toast = useToast();
  const [editing, setEditing] = useState<Shortcut | "new" | null>(null);
  const list = me?.shortcuts ?? [];

  async function save(next: Shortcut[]) {
    if (!me) return;
    mutate("/api/me", { ...me, shortcuts: next }, { revalidate: false });
    try {
      await api("/api/me", { method: "PATCH", json: { shortcuts: next } });
    } catch (e) {
      toast((e as Error).message, "error");
    }
    mutate("/api/me");
  }

  return (
    <section className={className}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-[16px] font-semibold tracking-[-0.01em]">
            <Keyboard size={16} /> Keyboard shortcuts
          </h2>
          <p className="mt-1 text-[13px] text-muted">Jump straight to a project, a page or any link. Saved to your account, so they work on every computer you sign in on.</p>
        </div>
        <Button size="sm" variant="primary" onClick={() => setEditing("new")} disabled={!me || list.length >= MAX_SHORTCUTS}>
          <Plus size={15} /> Add shortcut
        </Button>
      </div>

      {list.length ? (
        <ul className="mt-4 divide-y divide-line overflow-hidden rounded-[12px] bg-fg/[0.025]">
          {list.map((s) => (
            <li key={s.id} className="group flex items-center gap-3 px-3 py-2.5">
              <Kbd combo={s.combo} />
              <TargetLine s={s} projects={projects} />
              <div className="ml-auto flex shrink-0 gap-0.5 opacity-70 transition group-hover:opacity-100">
                <button type="button" onClick={() => setEditing(s)} aria-label="Edit shortcut" title="Edit" className="grid h-8 w-8 place-items-center rounded-[8px] text-muted hover:bg-fg/[0.06] hover:text-fg">
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => save(list.filter((x) => x.id !== s.id))}
                  aria-label="Delete shortcut"
                  title="Delete"
                  className="grid h-8 w-8 place-items-center rounded-[8px] text-muted hover:bg-danger/10 hover:text-danger"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <button
          type="button"
          onClick={() => setEditing("new")}
          disabled={!me}
          className="mt-4 flex w-full items-center gap-3 rounded-[12px] bg-fg/[0.025] px-4 py-4 text-left text-[13px] text-faint hover:bg-fg/[0.045] hover:text-muted"
        >
          <Keyboard size={18} className="shrink-0" />
          <span>No shortcuts yet. Example: <b className="font-semibold text-muted">⌘⇧M</b> → open your main project, <b className="font-semibold text-muted">⌥T</b> → Tasks.</span>
        </button>
      )}

      {editing && (
        <ShortcutDialog
          initial={editing === "new" ? null : editing}
          others={list.filter((x) => editing === "new" || x.id !== editing.id)}
          projects={projects ?? []}
          onClose={() => setEditing(null)}
          onSave={(s) => {
            save(editing === "new" ? [...list, s] : list.map((x) => (x.id === s.id ? s : x)));
            setEditing(null);
          }}
        />
      )}
    </section>
  );
}

function TargetLine({ s, projects }: { s: Shortcut; projects?: Project[] }) {
  const t = s.target;
  let icon: React.ReactNode;
  let text: React.ReactNode;
  let missing = false;
  if (t.type === "project") {
    const p = projects?.find((x) => x.id === t.projectId);
    missing = !!projects && !p;
    icon = p ? <ProjectIcon value={p.icon} size={15} /> : <FolderKanban size={15} />;
    text = (
      <>
        {p?.name ?? (missing ? "Deleted project" : "Project")}
        <span className="text-faint"> · {t.tab === "tasks" ? "Tasks" : "Notes"}</span>
      </>
    );
  } else if (t.type === "page") {
    icon = <FileText size={15} />;
    text = PAGES[t.page].label;
  } else {
    icon = <ExternalLink size={15} />;
    text = <span className="font-mono text-[12.5px]">{t.url.replace(/^https?:\/\//, "")}</span>;
  }
  return (
    <div className="min-w-0 flex-1">
      <div className={clsx("flex min-w-0 items-center gap-2 text-[14px]", missing && "text-danger")}>
        <span className="shrink-0 text-faint">{icon}</span>
        <span className="truncate">{text}</span>
      </div>
      {s.label && <p className="truncate pl-[23px] text-[12px] text-faint">{s.label}</p>}
    </div>
  );
}

function Select({ className, ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className={clsx("relative", className)}>
      <select
        {...props}
        className="h-11 w-full appearance-none rounded-[11px] border border-line bg-panel px-3.5 pr-9 text-[16px] outline-none transition focus:border-accent focus:ring-4 focus:ring-accent/15 sm:text-[15px]"
      />
      <ChevronDown size={15} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-faint" />
    </div>
  );
}

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: React.ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-[11px] bg-fg/[0.06] p-1" role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={clsx(
            "flex h-8 flex-1 items-center justify-center gap-1.5 rounded-[8px] text-[13px] font-medium transition",
            value === o.value ? "bg-panel text-fg shadow-[0_1px_3px_rgba(0,0,0,0.12)]" : "text-muted hover:text-fg",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function ShortcutDialog({
  initial,
  others,
  projects,
  onClose,
  onSave,
}: {
  initial: Shortcut | null;
  others: Shortcut[];
  projects: Project[];
  onClose: () => void;
  onSave: (s: Shortcut) => void;
}) {
  const [combo, setCombo] = useState<Combo | null>(initial?.combo ?? null);
  const [recording, setRecording] = useState(!initial);
  const [kind, setKind] = useState<ShortcutTarget["type"]>(initial?.target.type ?? "project");
  const [projectId, setProjectId] = useState(initial?.target.type === "project" ? initial.target.projectId : (projects[0]?.id ?? ""));
  const [tab, setTab] = useState<"notes" | "tasks">(initial?.target.type === "project" ? initial.target.tab : "notes");
  const [page, setPage] = useState<PageKey>(initial?.target.type === "page" ? initial.target.page : "tasks");
  const [url, setUrl] = useState(initial?.target.type === "url" ? initial.target.url : "");
  const [label, setLabel] = useState(initial?.label ?? "");
  const [triedSave, setTriedSave] = useState(false);
  const mac = useMemo(() => isMac(), []);

  useEffect(() => {
    if (!projectId && projects[0]) setProjectId(projects[0].id);
  }, [projects, projectId]);

  const problem = combo ? comboProblem(combo, mac) : null;
  const clash = combo ? others.find((o) => comboId(o.combo) === comboId(combo)) : undefined;
  const urlCheck = kind === "url" ? urlSchema.safeParse(url) : null;
  const target: ShortcutTarget | null =
    kind === "project" ? (projectId ? { type: "project", projectId, tab } : null) : kind === "page" ? { type: "page", page } : urlCheck?.success ? { type: "url", url: urlCheck.data } : null;
  const canSave = !!combo && problem?.level !== "block" && !clash && !!target;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTriedSave(true);
    if (!canSave || !combo || !target) return;
    onSave({ id: initial?.id ?? newShortcutId(), combo, target, label: label.trim().slice(0, 60) });
  };

  return (
    <Modal open onClose={onClose} title={initial ? "Edit shortcut" : "New shortcut"}>
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <span className="text-[13px] font-semibold text-muted">Keys</span>
          <button
            type="button"
            data-shortcut-recorder
            autoFocus={!initial}
            onFocus={() => setRecording(true)}
            onBlur={() => setRecording(false)}
            onClick={() => setRecording(true)}
            onKeyDown={(e) => {
              const bare = !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey;
              if (bare && (e.key === "Escape" || e.key === "Tab")) return; // close the dialog / move focus as usual
              e.preventDefault();
              e.stopPropagation();
              if (bare && (e.key === "Backspace" || e.key === "Delete")) return setCombo(null);
              const c = comboFromEvent(e, mac);
              if (c) {
                setCombo(c);
                (e.currentTarget as HTMLButtonElement).blur();
              }
            }}
            className={clsx(
              "flex h-14 w-full items-center justify-center gap-2 rounded-[11px] border text-[15px] outline-none transition",
              recording ? "border-accent bg-accent/[0.06] ring-4 ring-accent/15" : "border-line bg-panel hover:border-fg/25",
            )}
          >
            {recording ? (
              <span className="animate-pulse text-muted">Press the keys you want…</span>
            ) : combo ? (
              <>
                <Kbd combo={combo} /> <span className="text-[12.5px] text-faint">· click to change</span>
              </>
            ) : (
              <span className="text-faint">Click, then press the keys</span>
            )}
          </button>
          {combo && (problem || clash) ? (
            <p className={clsx("flex items-start gap-1.5 text-[12.5px]", problem?.level === "warn" && !clash ? "text-orange-600 dark:text-orange-400" : "text-danger")}>
              <AlertTriangle size={13} className="mt-0.5 shrink-0" />
              {clash ? `${formatCombo(combo, mac)} is already used by another shortcut` : problem!.message}
            </p>
          ) : (
            <p className="text-xs text-faint">Use {mac ? "⌘, ⌥ or ⌃" : "Ctrl or Alt"} with a letter or number, e.g. {mac ? "⌘⇧M, ⌥1 or ⌃⌘P" : "Ctrl+Shift+M or Alt+1"}.</p>
          )}
        </div>

        <div className="space-y-1.5">
          <span className="text-[13px] font-semibold text-muted">Goes to</span>
          <Segmented
            value={kind}
            onChange={setKind}
            options={[
              { value: "project", label: <><FolderKanban size={14} /> Project</> },
              { value: "page", label: <><FileText size={14} /> Page</> },
              { value: "url", label: <><ExternalLink size={14} /> Link</> },
            ]}
          />
        </div>

        {kind === "project" &&
          (projects.length ? (
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_170px]">
              <Select aria-label="Project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
              <Segmented
                value={tab}
                onChange={setTab}
                options={[
                  { value: "notes", label: "Notes" },
                  { value: "tasks", label: <><ListTodo size={14} /> Tasks</> },
                ]}
              />
            </div>
          ) : (
            <p className="text-[13px] text-faint">You don&apos;t have any projects yet.</p>
          ))}

        {kind === "page" && (
          <Select aria-label="Page" value={page} onChange={(e) => setPage(e.target.value as PageKey)}>
            {(Object.keys(PAGES) as PageKey[]).map((k) => (
              <option key={k} value={k}>
                {PAGES[k].label}
              </option>
            ))}
          </Select>
        )}

        {kind === "url" && (
          <Field label="URL" hint={urlCheck && !urlCheck.success && (triedSave || url) ? <span className="text-danger">{urlCheck.error.issues[0]?.message}</span> : "Other websites open in a new tab. A path like /tasks stays in Stash."}>
            <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://github.com/…" inputMode="url" autoCapitalize="off" spellCheck={false} />
          </Field>
        )}

        <Field label="Name (optional)">
          <Input value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Daily standup board" />
        </Field>

        {triedSave && !combo && <p className="text-[12.5px] text-danger">Press the keys for this shortcut first.</p>}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={triedSave && !canSave}>
            {initial ? "Save" : "Add shortcut"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
