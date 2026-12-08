"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import useSWR, { mutate } from "swr";
import clsx from "clsx";
import { Ellipsis, FileSpreadsheet, FileText, ListTodo, Users, Image as ImageIcon, KeyRound, Layers, Link2, PenLine, Pencil, Pin, PinOff, Plus, Trash2, Upload, UploadCloud } from "lucide-react";
import { Button, Empty, MenuItem, Modal, Popover } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { useVault } from "@/components/vault-context";
import { SecretDialog, useVaultEntries } from "@/components/vault";
import { ProjectDialog } from "@/components/project-dialog";
import { ImportDialog } from "@/components/project/import-dialog";
import { Composer, type Draft } from "@/components/project/composer";
import { SketchMindmap } from "@/components/project/sketch-mindmap";
import { AutoCleanDialog } from "@/components/notes/auto-clean-dialog";
import { ShareDialog } from "@/components/notes/share-dialog";
import { NoteList } from "@/components/notes/note-list";
import { LinkPanel } from "@/components/links/link-list";
import { NoteDetail } from "@/components/notes/note-detail";
import { buildNotes, noteTitle, secretRef, type GroupBy, type NoteRef } from "@/components/notes/model";
import { api, type Item, type Project, type Secret, type VaultEntry } from "@/lib/api";
import { encryptJson } from "@/lib/crypto";
import { openAllLocks } from "@/lib/inline-lock";
import { stripMarkup } from "@/lib/markdown";
import { useVaultGate } from "@/components/notes/vault-gate";
import { shrinkImage } from "@/lib/image";
import { ProjectIcon, projectTile } from "@/components/project-icon";
import { SharePeopleDialog } from "@/components/notes/share-dialog";
import { TaskBoard } from "@/components/tasks/task-board";
import { TaskImportDialog } from "@/components/tasks/task-import";
import { setQuery } from "@/lib/nav";
import { projectTasksKey, useToday } from "@/components/tasks/use-tasks";
import { dueGroup, type Task } from "@/lib/tasks";

type Full = Project & { items: Item[] };
type Tab = "all" | "link" | "text" | "image" | "secret" | "tasks";

export default function ProjectPage() {
  return (
    <Suspense>
      <Workspace />
    </Suspense>
  );
}

function useIsDesktop() {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const on = () => setDesktop(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return desktop;
}

function Workspace() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const search = useSearchParams();
  const toast = useToast();
  const { key } = useVault();
  const desktop = useIsDesktop();
  const url = `/api/projects/${id}`;
  const { data: project, error } = useSWR<Full>(url);
  const { entries, records, locked } = useVaultEntries();

  const [groupBy, setGroupBy] = useState<GroupBy>("section");
  const tab: Tab = (search.get("tab") as Tab) || "all";
  const setTab = (t: Tab) => setQuery(t === "all" ? `/projects/${id}` : `/projects/${id}?tab=${t}`);
  const { data: taskData } = useSWR<{ tasks: Task[]; shareCount: number }>(projectTasksKey(id));
  const today = useToday();
  const openTasks = taskData?.tasks.filter((t) => t.status !== "done") ?? [];
  const overdue = openTasks.some((t) => dueGroup(t, today) === "overdue");
  const [sharingTasks, setSharingTasks] = useState(false);
  const [importingTasks, setImportingTasks] = useState(false);
  const [menu, setMenu] = useState(false);
  const [adding, setAdding] = useState(false);
  const [cleaning, setCleaning] = useState<Item | null>(null);
  const [sharing, setSharing] = useState<Item | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [editingProject, setEditingProject] = useState(false);
  const [confirm, setConfirm] = useState<null | { kind: "project" } | { kind: "note"; note: NoteRef } | { kind: "lock"; item: Item; now: { label: string; content: string } }>(null);
  const lockGate = useVaultGate("Unlock to lock this note");
  const [secretDialog, setSecretDialog] = useState<{ entry?: VaultEntry; initial?: Partial<Secret> } | null>(null);
  const [importing, setImporting] = useState(false);
  const [sketchOpen, setSketchOpen] = useState(false);
  const [dragging, setDragging] = useState(false);

  // "N" opens the Add modal when you're not typing somewhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key.toLowerCase() !== "n" || e.metaKey || e.ctrlKey || e.altKey || t.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(t.tagName)) return;
      e.preventDefault();
      // On the Tasks tab "N" jumps to the quick-add field instead.
      const quick = document.querySelector<HTMLInputElement>('input[aria-label="New task"]');
      if (quick) quick.focus();
      else setAdding(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    try {
      const g = localStorage.getItem("pn:groupBy");
      if (g === "date" || g === "section") setGroupBy(g);
    } catch {}
  }, []);
  const changeGroupBy = (g: GroupBy) => {
    setGroupBy(g);
    try {
      localStorage.setItem("pn:groupBy", g);
    } catch {}
  };

  const items = useMemo(() => project?.items ?? [], [project]);
  const notes = useMemo(() => buildNotes(items, records, entries, id), [items, records, entries, id]);
  const sections = useMemo(() => Array.from(new Set(items.map((i) => i.section))).filter(Boolean).sort(), [items]);
  const secrets = useMemo(() => entries?.filter((e) => e.projectId === id) ?? [], [entries, id]);

  const shown = useMemo(
    () =>
      notes.filter((n) => {
        if (tab === "all") return true;
        if (tab === "secret") return n.kind === "secret";
        if (n.kind === "secret") return false;
        return tab === "text" ? n.item.type === "text" || n.item.type === "code" : n.item.type === tab;
      }),
    [notes, tab],
  );
  const links = useMemo(() => items.filter((i) => i.type === "link"), [items]);
  // in the All tab the links are one "Links" entry (opens the link list on the right), not separate notes
  const listNotes = useMemo(() => (tab === "all" ? shown.filter((n) => !(n.kind === "item" && n.item.type === "link")) : shown), [shown, tab]);
  const counts = {
    all: notes.length,
    link: items.filter((i) => i.type === "link").length,
    text: items.filter((i) => i.type === "text" || i.type === "code").length,
    image: items.filter((i) => i.type === "image").length,
    secret: notes.filter((n) => n.kind === "secret").length,
    tasks: openTasks.length,
  };

  const selectedId = search.get("n");
  const linksOpen = selectedId === "links";
  const selected = notes.find((n) => n.id === selectedId) ?? null;

  const select = useCallback(
    (nid: string | null, opts?: { fresh?: boolean }) => {
      setFresh(opts?.fresh ? nid : null);
      const t = new URLSearchParams(window.location.search).get("tab");
      const qs = new URLSearchParams();
      if (t && t !== "tasks") qs.set("tab", t);
      if (nid) qs.set("n", nid);
      setQuery(`/projects/${id}${qs.size ? `?${qs}` : ""}`);
    },
    [id],
  );
  const selectTask = useCallback(
    (tid: string | null) => setQuery(`/projects/${id}?tab=tasks${tid ? `&t=${encodeURIComponent(tid)}` : ""}`),
    [id],
  );

  // Desktop behaves like Notes: something is always selected.
  useEffect(() => {
    // links open in the browser, not in the editor: start on the first note that isn't one
    if (tab === "tasks" || tab === "link" || !desktop || !project || selected || linksOpen) return;
    const first = shown.find((n) => !(n.kind === "item" && n.item.type === "link"));
    if (first) select(first.id);
  }, [tab, desktop, project, selected, linksOpen, shown, select]);

  // Notes discards a brand-new note you leave empty.
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const prevSelected = useRef<string | null>(null);
  useEffect(() => {
    const prev = prevSelected.current;
    prevSelected.current = selectedId;
    if (!prev || prev === selectedId || prev.startsWith("v:")) return;
    const t = setTimeout(() => {
      const it = itemsRef.current.find((i) => i.id === prev);
      if (it && it.type === "text" && !it.label.trim() && !it.content.trim()) {
        mutate(url, (d?: Full) => d && { ...d, items: d.items.filter((i) => i.id !== prev) }, false);
        api(`/api/items/${prev}`, { method: "DELETE" }).finally(() => mutate("/api/projects"));
      }
    }, 400);
    return () => clearTimeout(t);
  }, [selectedId, url]);

  if (error) {
    return (
      <div className="p-8">
        <Empty icon={<Layers size={22} />} title="Project not found">It may have been deleted on another device.</Empty>
      </div>
    );
  }
  if (!project) return <div className="grid h-[60vh] place-items-center text-faint">Loading…</div>;

  const refresh = () => {
    mutate(url);
    mutate("/api/projects");
    mutate("/api/links");
  };

  async function addItem(d: Draft) {
    try {
      const it = await api<Item>(`${url}/items`, { method: "POST", json: d });
      await mutate(url, (x?: Full) => x && { ...x, items: [...x.items, it] }, false);
      mutate("/api/projects");
      select(it.id);
    } catch (e) {
      toast((e as Error).message, "error");
      throw e;
    }
  }

  async function compose() {
    try {
      const it = await api<Item>(`${url}/items`, { method: "POST", json: { type: "text", content: "", label: "" } });
      await mutate(url, (d?: Full) => d && { ...d, items: [...d.items, it] }, false);
      select(it.id, { fresh: true });
      mutate("/api/projects");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  async function saveItem(item: Item, patch: Partial<Item>) {
    const now = new Date().toISOString();
    mutate(url, (d?: Full) => d && { ...d, items: d.items.map((i) => (i.id === item.id ? { ...i, ...patch, updatedAt: now } : i)) }, false);
    try {
      await api(`/api/items/${item.id}`, { method: "PATCH", json: patch });
    } catch (e) {
      toast((e as Error).message, "error");
    }
    mutate("/api/projects");
  }

  async function attach(files: File[], section?: string) {
    let last: string | null = null;
    for (const f of files) {
      try {
        const fd = new FormData();
        fd.append("file", await shrinkImage(f));
        const { id: fileId } = await api<{ id: string }>("/api/files", { method: "POST", body: fd });
        const name = f.name && f.name !== "image.png" ? f.name.replace(/\.[^.]+$/, "") : "";
        const it = await api<Item>(`${url}/items`, { method: "POST", json: { type: "image", content: fileId, label: name, section: section ?? selected?.section ?? "" } });
        last = it.id;
      } catch (e) {
        toast((e as Error).message, "error");
      }
    }
    await mutate(url);
    mutate("/api/projects");
    if (last) select(last);
    toast(files.length > 1 ? `${files.length} images added` : "Image added");
  }

  async function removeNote(n: NoteRef) {
    const idx = notes.findIndex((x) => x.id === n.id);
    const next = notes[idx + 1] ?? notes[idx - 1] ?? null;
    if (n.kind === "item") {
      mutate(url, (d?: Full) => d && { ...d, items: d.items.filter((i) => i.id !== n.id) }, false);
      await api(`/api/items/${n.id}`, { method: "DELETE" }).catch((e) => toast(e.message, "error"));
    } else {
      await api(`/api/vault/${n.record.id}`, { method: "DELETE" }).catch((e) => toast(e.message, "error"));
      mutate("/api/vault");
    }
    refresh();
    select(desktop ? next?.id ?? null : null);
    toast("Note deleted");
  }

  /** Lock whole note: it moves into the vault as a locked note (encrypted with the vault key), then the item goes. */
  async function lockNote(item: Item, now: { label: string; content: string }, confirmed = false) {
    if (!confirmed && item._count?.shares) return setConfirm({ kind: "lock", item, now });
    const k = await lockGate.need();
    if (!k) return;
    try {
      const notes = await openAllLocks(k, now.content);
      const title = now.label.trim() || stripMarkup(notes).trim().split("\n")[0]?.trim().slice(0, 80) || "Locked note";
      const data = await encryptJson(k, { kind: "note", title, username: "", password: "", url: "", notes });
      const rec = await api<{ id: string }>("/api/vault", { method: "POST", json: { data, projectId: id } });
      await mutate("/api/vault");
      mutate(url, (d?: Full) => d && { ...d, items: d.items.filter((i) => i.id !== item.id) }, false);
      await api(`/api/items/${item.id}`, { method: "DELETE" });
      refresh();
      select(secretRef(rec.id));
      toast("Note locked — open it with your password or Touch ID");
    } catch (e) {
      toast((e as Error).message, "error");
      refresh();
    }
  }

  /** Remove the lock from a locked note: it becomes an ordinary note again. */
  async function unlockNote(entry: VaultEntry) {
    try {
      const it = await api<Item>(`${url}/items`, { method: "POST", json: { type: "text", label: entry.title, content: entry.notes, section: "" } });
      await api(`/api/vault/${entry.id}`, { method: "DELETE" });
      mutate("/api/vault");
      await mutate(url);
      mutate("/api/projects");
      select(it.id);
      toast("Lock removed");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  }

  async function deleteProject() {
    await api(url, { method: "DELETE" });
    mutate("/api/projects");
    mutate("/api/vault");
    router.replace("/projects");
  }

  async function importRows(rows: Parameters<React.ComponentProps<typeof ImportDialog>["onImport"]>[0]) {
    let skipped = 0;
    for (const r of rows) {
      if (r.secret) {
        if (!key) {
          skipped++;
          continue;
        }
        const data = await encryptJson(key, { title: r.label || "Secret", username: "", password: r.content, url: "", notes: r.section ? `Section: ${r.section}` : "" });
        await api("/api/vault", { method: "POST", json: { data, projectId: id } });
      } else {
        await api(`${url}/items`, { method: "POST", json: { type: r.type, label: r.label, content: r.content, section: r.section } });
      }
    }
    refresh();
    mutate("/api/vault");
    toast(`Imported ${rows.length - skipped} notes${skipped ? ` · ${skipped} secrets skipped` : ""}`);
  }

  // On phones the editor is a full-screen sheet. It's portalled to <body> because the glass
  // window's backdrop-filter would otherwise trap position:fixed inside it.
  const detailPane = (
    <section className={clsx("min-h-0", desktop ? "bg-pane" : "fixed inset-0 z-[35] bg-pane-solid pt-[env(safe-area-inset-top)]")}>
      {linksOpen ? (
        <LinkPanel links={links} projectId={id} onBack={() => select(null)} />
      ) : (
      <NoteDetail
        note={selected}
        projectName={project.name}
        sections={sections}
        fresh={!!selected && fresh === selected.id}
        onBack={() => select(null)}
        onSave={saveItem}
        onDelete={(n) => setConfirm({ kind: "note", note: n })}
        onNewSecret={() => setSecretDialog({})}
        onAttach={(files) => attach(files)}
        onEditSecret={(entry) => setSecretDialog({ entry })}
        onAutoClean={(it) => setCleaning(it)}
        onShare={(it) => setSharing(it)}
        onLockNote={(it, now) => void lockNote(it, now)}
        onUnlockNote={(e) => void unlockNote(e)}
      />
      )}
    </section>
  );
  const TABS: { id: Tab; label: string; icon: typeof Layers }[] = [
    { id: "all", label: "All", icon: Layers },
    { id: "link", label: "Links", icon: Link2 },
    { id: "text", label: "Notes", icon: FileText },
    { id: "image", label: "Images", icon: ImageIcon },
    { id: "secret", label: "Secrets", icon: KeyRound },
    { id: "tasks", label: "Tasks", icon: ListTodo },
  ];

  return (
    <div
      className="relative flex flex-col gap-2 px-3 py-2.5 sm:px-4 md:h-[calc(100dvh-61px)] lg:h-dvh lg:py-2.5 lg:pl-2.5 lg:pr-2.5"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => e.currentTarget === e.target && setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith("image/"));
        if (files.length) attach(files);
      }}
    >
      {dragging && (
        <div className="glass-strong pointer-events-none fixed inset-0 z-40 m-3 flex items-center justify-center rounded-[20px] !border-2 !border-dashed !border-fg/40">
          <div className="flex flex-col items-center gap-2 font-medium">
            <UploadCloud size={32} /> Drop images to add them
          </div>
        </div>
      )}

      {/* One-row header: project · type tabs · Add / Sketch / more. Everything else is note space. */}
      <header className="glass relative z-20 flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1.5 rounded-[14px] px-2 py-1.5 md:flex-nowrap">
        <div className={clsx("grid h-8 w-8 shrink-0 place-items-center rounded-[9px]", projectTile(project.color))}>
          <ProjectIcon value={project.icon} color={project.color} size={17} />
        </div>
        <div className="min-w-0 max-w-[260px] flex-1 md:flex-none">
          <h1 className="truncate text-[15px] font-semibold leading-tight tracking-[-0.01em]">{project.name}</h1>
          {project.description ? (
            <p className="truncate text-[12px] leading-tight text-muted">{project.description}</p>
          ) : (
            <button onClick={() => setEditingProject(true)} className="block text-[12px] leading-tight text-faint hover:text-muted">Add a description…</button>
          )}
        </div>

        <nav className="scroll-thin order-last -mx-1 flex w-full gap-0.5 overflow-x-auto px-1 md:order-none md:mx-0 md:ml-2 md:w-auto md:min-w-0 md:flex-1 md:border-l md:border-line md:pl-3">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={clsx(
                "press flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-medium",
                tab === t.id ? "bg-accent text-on-accent" : "text-muted hover:bg-fg/[0.06] hover:text-fg",
              )}
            >
              <t.icon size={13} /> {t.label}
              <span className={clsx("text-[11px]", tab === t.id ? "opacity-70" : "text-faint")}>{counts[t.id]}</span>
              {t.id === "tasks" && overdue && <span title="Overdue tasks" className="-ml-0.5 h-1.5 w-1.5 rounded-full bg-danger" />}
            </button>
          ))}
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-1">
          {tab === "tasks" && (
            <Button size="sm" onClick={() => setImportingTasks(true)} title="Import tasks from Google Sheets, .xlsx or .csv" className="max-sm:!w-8 max-sm:!px-0">
              <FileSpreadsheet size={14} /> <span className="hidden lg:inline">Import</span>
            </Button>
          )}
          {tab === "tasks" && (
            <Button size="sm" onClick={() => setSharingTasks(true)} title="Share this task list (view only)" className="max-sm:!w-8 max-sm:!px-0">
              <Users size={14} /> <span className="hidden lg:inline">{taskData?.shareCount ? `Shared · ${taskData.shareCount}` : "Share tasks"}</span>
            </Button>
          )}
          <Button size="sm" variant="primary" onClick={() => setAdding(true)} title="Add a link, note, code or image (N)">
            <Plus size={15} /> <span className="hidden sm:inline">Add</span>
          </Button>
          <Button size="sm" onClick={() => setSketchOpen(true)} title="Turn this project into a sketch" className="max-sm:!w-8 max-sm:!px-0">
            <PenLine size={14} /> <span className="hidden lg:inline">Sketch</span>
          </Button>
          <div className="relative">
            <Button variant="ghost" size="icon" onClick={() => setMenu((m) => !m)} aria-label="Project options"><Ellipsis size={17} /></Button>
            <Popover open={menu} onClose={() => setMenu(false)} className="right-0 top-10 w-48">
              <MenuItem icon={Pencil} onClick={() => { setMenu(false); setEditingProject(true); }}>Edit project</MenuItem>
              <MenuItem icon={Upload} onClick={() => { setMenu(false); setImporting(true); }}>Bulk import…</MenuItem>
              <MenuItem icon={project.pinned ? PinOff : Pin} onClick={async () => { setMenu(false); await api(url, { method: "PATCH", json: { pinned: !project.pinned } }); refresh(); }}>{project.pinned ? "Unpin" : "Pin to top"}</MenuItem>
              <MenuItem icon={Trash2} danger onClick={() => { setMenu(false); setConfirm({ kind: "project" }); }}>Delete project</MenuItem>
            </Popover>
          </div>
        </div>
      </header>

      {/* Quick add lives in a modal now */}
      <Modal open={adding} onClose={() => setAdding(false)} title="Add to project" wide>
        <Composer
          inModal
          sections={sections}
          onAdd={async (d) => {
            await addItem(d);
            setAdding(false);
          }}
          onImages={(files, section) => {
            setAdding(false);
            attach(files, section);
          }}
          onSecret={(initial) => {
            setAdding(false);
            setSecretDialog({ initial });
          }}
          onImport={() => {
            setAdding(false);
            setImporting(true);
          }}
        />
      </Modal>

      {tab === "link" ? (
        // Links tab: the link list across the whole window
        <div className="glass min-h-[60vh] overflow-hidden rounded-[16px] md:min-h-0 md:flex-1">
          <LinkPanel links={links} projectId={id} />
        </div>
      ) : tab === "tasks" ? (
        <TaskBoard
          tasks={taskData?.tasks}
          projectId={id}
          selectedId={search.get("t")}
          onSelect={selectTask}
        />
      ) : (
      /* Notes window — macOS Notes main area, fills the remaining height */
      <div className="glass grid min-h-[60vh] grid-cols-[minmax(0,1fr)] overflow-hidden rounded-[16px] md:min-h-0 md:flex-1 md:grid-cols-[minmax(260px,320px)_minmax(0,1fr)] md:nolist:grid-cols-[minmax(0,1fr)]">
        <section className="min-h-0 border-line md:border-r md:nolist:hidden">
          <NoteList
            notes={listNotes}
            links={tab === "all" ? links : undefined}
            linksActive={linksOpen}
            onOpenLinks={() => select("links")}
            selectedId={selected?.id ?? null}
            onSelect={(nid) => select(nid)}
            onCompose={compose}
            groupBy={groupBy}
            onGroupBy={changeGroupBy}
          />
        </section>
        {desktop && detailPane}
      </div>
      )}

      {tab !== "tasks" && tab !== "link" && !desktop && (selected || linksOpen) && createPortal(detailPane, document.body)}
      <TaskImportDialog open={importingTasks} onClose={() => setImportingTasks(false)} projectId={id} tasks={taskData?.tasks} />
      <SharePeopleDialog
        open={sharingTasks}
        onClose={() => setSharingTasks(false)}
        title={`Share “${project.name}” tasks`}
        intro="People you add see every task of this project — status, due dates, checklists, notes and files — under “Shared with me”. View only. Linked notes show their title only. What you share is encrypted for them — Stash can’t read it."
        endpoint={sharingTasks ? `/api/projects/${id}/task-shares` : null}
        onChanged={() => mutate(projectTasksKey(id))}
      />
      <ShareDialog open={!!sharing} onClose={() => setSharing(null)} item={sharing ? items.find((i) => i.id === sharing.id) ?? sharing : null} projectUrl={url} />
      <AutoCleanDialog
        open={!!cleaning}
        onClose={() => setCleaning(null)}
        item={cleaning}
        projectId={id}
        onDone={(firstId, deleted) => {
          if (firstId) select(firstId);
          else if (deleted) select(null);
        }}
      />
      <SketchMindmap open={sketchOpen} onClose={() => setSketchOpen(false)} project={project} items={items} secrets={secrets} locked={locked} secretCount={notes.filter((n) => n.kind === "secret").length} />
      <ProjectDialog open={editingProject} onClose={() => setEditingProject(false)} project={project} />
      <SecretDialog open={!!secretDialog} onClose={() => setSecretDialog(null)} entry={secretDialog?.entry} initial={secretDialog?.initial} defaultProjectId={id} />
      <ImportDialog open={importing} onClose={() => setImporting(false)} onImport={importRows} vaultUnlocked={!!key} />

      {lockGate.gate}
      <Modal open={confirm?.kind === "lock"} onClose={() => setConfirm(null)} title="Lock this shared note?">
        <p className="text-sm text-muted">
          A locked note lives in your vault and can&apos;t be shared, so the people it&apos;s shared with will lose access to it.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button onClick={() => setConfirm(null)}>Cancel</Button>
          <Button
            variant="primary"
            onClick={() => {
              const c = confirm;
              setConfirm(null);
              if (c?.kind === "lock") void lockNote(c.item, c.now, true);
            }}
          >
            Lock note
          </Button>
        </div>
      </Modal>
      <Modal open={!!confirm && confirm.kind !== "lock"} onClose={() => setConfirm(null)} title={confirm?.kind === "project" ? "Delete project?" : "Delete note?"}>
        <p className="text-sm text-muted">
          {confirm?.kind === "project"
            ? `“${project.name}” and all its notes and images will be deleted on every device. Secrets stay in your vault.`
            : confirm?.kind === "note"
              ? `“${noteTitle(confirm.note)}” will be deleted on every device.`
              : ""}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Button onClick={() => setConfirm(null)}>Cancel</Button>
          <Button
            variant="danger"
            onClick={() => {
              const c = confirm;
              setConfirm(null);
              if (c?.kind === "project") deleteProject();
              else if (c?.kind === "note") removeNote(c.note);
            }}
          >
            Delete
          </Button>
        </div>
      </Modal>
    </div>
  );
}
