"use client";

import { useMemo, useRef, useState } from "react";
import { mutate } from "swr";
import clsx from "clsx";
import { ArrowLeft, FileSpreadsheet, Link2, Loader2, Upload } from "lucide-react";
import { Button, Input, Modal } from "../ui/primitives";
import { useToast } from "../ui/toast";
import { api } from "@/lib/api";
import {
  buildRows,
  colLetter,
  FIELD_META,
  FIELDS,
  gridFromCells,
  guessHasHeader,
  guessMapping,
  parseCsv,
  statusColumns,
  type Field,
  type Grid,
  type ImportResult,
  type ImportRow,
  type Mapping,
} from "@/lib/task-import";
import { PRIORITY_META, STATUS_META, type Task } from "@/lib/tasks";
import { OPEN_TASKS_KEY, projectTasksKey } from "./use-tasks";
import { PriorityDot, StatusCircle, TagPill } from "./task-bits";
import { Select } from "@/components/ui/select";

type Source = { name: string; sheets: { name: string; grid: Grid }[]; sheet: number };
const PREF_KEY = (projectId: string) => `stash:import:${projectId}`;
const MAX_FILE = 10_000_000;

function loadPref(projectId: string): { statusHeader?: string } {
  try {
    return JSON.parse(localStorage.getItem(PREF_KEY(projectId)) ?? "{}");
  } catch {
    return {};
  }
}

/** Import tasks from a Google Sheets link or an .xlsx / .csv file: pick the source → check the columns → import. */
export function TaskImportDialog({ open, onClose, projectId, tasks }: { open: boolean; onClose: () => void; projectId: string; tasks: Task[] | undefined }) {
  const [source, setSource] = useState<Source | null>(null);
  const close = () => {
    setSource(null);
    onClose();
  };
  return (
    <Modal open={open} onClose={close} title={source ? "Check the columns" : "Import tasks from a sheet"} wide>
      {source ? (
        <MapStep source={source} setSource={setSource} projectId={projectId} tasks={tasks ?? []} onDone={close} />
      ) : (
        <SourceStep onLoaded={setSource} />
      )}
    </Modal>
  );
}

function SourceStep({ onLoaded }: { onLoaded: (s: Source) => void }) {
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState<"link" | "file" | null>(null);
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function fromLink(e: React.FormEvent) {
    e.preventDefault();
    if (!link.trim()) return;
    setBusy("link");
    setError("");
    try {
      const r = await api<{ csv: string }>(`/api/import/google-sheet?url=${encodeURIComponent(link.trim())}`);
      const grid = parseCsv(r.csv);
      if (!grid.length) throw new Error("That sheet is empty");
      onLoaded({ name: "Google Sheet", sheets: [{ name: "", grid }], sheet: 0 });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function fromFile(file: File | undefined) {
    if (!file) return;
    setError("");
    if (file.size > MAX_FILE) return setError("That file is too big (max 10 MB)");
    setBusy("file");
    try {
      let sheets: Source["sheets"];
      if (/\.csv$/i.test(file.name) || file.type === "text/csv") {
        sheets = [{ name: "", grid: parseCsv(await file.text()) }];
      } else if (/\.xlsx$/i.test(file.name)) {
        const { default: readXlsx } = await import("read-excel-file/browser");
        const all = await readXlsx(file);
        sheets = all.map((s) => ({ name: s.sheet, grid: gridFromCells(s.data as unknown[][]) })).filter((s) => s.grid.length);
      } else {
        throw new Error("Use an .xlsx or .csv file (Google Sheets: File → Download → Microsoft Excel)");
      }
      if (!sheets.length || !sheets.some((s) => s.grid.length)) throw new Error("That file has no rows");
      onLoaded({ name: file.name, sheets, sheet: 0 });
    } catch (err) {
      setError((err as Error).message || "Couldn't read that file");
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={fromLink} className="space-y-1.5">
        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-muted">
          <Link2 size={14} /> Google Sheets link
        </span>
        <div className="flex gap-2">
          <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" inputMode="url" autoCapitalize="off" spellCheck={false} />
          <Button type="submit" variant="primary" loading={busy === "link"} disabled={!link.trim() || !!busy} className="shrink-0">
            Load
          </Button>
        </div>
        <p className="text-xs text-faint">The sheet must be shared as “Anyone with the link → Viewer”. The tab in the link is the one imported.</p>
      </form>

      <div className="flex items-center gap-3 text-[12px] text-faint">
        <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
      </div>

      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          fromFile(e.dataTransfer.files[0]);
        }}
        className={clsx(
          "flex cursor-pointer flex-col items-center gap-2 rounded-[14px] border-2 border-dashed px-4 py-7 text-center transition",
          drag ? "border-accent bg-accent/[0.06]" : "border-line hover:border-fg/25 hover:bg-fg/[0.02]",
        )}
      >
        {busy === "file" ? <Loader2 size={22} className="animate-spin text-faint" /> : <Upload size={22} className="text-faint" />}
        <span className="text-[14px] font-medium">Drop an .xlsx or .csv file, or click to choose</span>
        <span className="text-xs text-faint">Private sheet? In Google Sheets: File → Download → Microsoft Excel (.xlsx)</span>
        <input ref={fileRef} type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" onChange={(e) => fromFile(e.target.files?.[0])} />
      </label>

      {error && <p className="rounded-lg bg-danger/10 px-3 py-2 text-[13px] text-danger">{error}</p>}
    </div>
  );
}

function MapStep({ source, setSource, projectId, tasks, onDone }: { source: Source; setSource: (s: Source | null) => void; projectId: string; tasks: Task[]; onDone: () => void }) {
  const toast = useToast();
  const grid = source.sheets[source.sheet].grid;
  const [hasHeader, setHasHeader] = useState(() => guessHasHeader(grid));
  const [mapping, setMapping] = useState<Mapping>(() => guessMapping(grid, guessHasHeader(grid), loadPref(projectId).statusHeader));
  const [busy, setBusy] = useState(false);

  const reset = (g: Grid, header: boolean) => {
    setHasHeader(header);
    setMapping(guessMapping(g, header, loadPref(projectId).statusHeader));
  };

  const head = hasHeader ? grid[0] : [];
  const width = grid[0]?.length ?? 0;
  const colName = (i: number) => (head[i] ? `${colLetter(i)} · ${head[i].replace(/\s+/g, " ").slice(0, 28)}` : `Column ${colLetter(i)}`);
  const statusCols = useMemo(() => statusColumns(grid, hasHeader), [grid, hasHeader]);
  const { rows, skipped } = useMemo(() => buildRows(grid, hasHeader, mapping), [grid, hasHeader, mapping]);
  const existing = useMemo(() => new Set(tasks.map((t) => t.externalId).filter(Boolean)), [tasks]);
  const updates = rows.filter((r) => r.externalId && existing.has(r.externalId)).length;
  const others = statusCols.filter((i) => i !== mapping.status);

  async function run() {
    setBusy(true);
    try {
      // Titles and notes are encrypted on the server, so the comparison with existing tasks happens here:
      // a row whose "#" matches a task updates it (tags are merged), unchanged rows aren't sent at all.
      const byExt = new Map(tasks.filter((t) => t.externalId).map((t) => [t.externalId!, t]));
      const seen = new Set<string>();
      let unchanged = 0;
      const send: (Pick<ImportRow, "externalId" | "title" | "notes" | "status" | "priority" | "tags"> & { id?: string })[] = [];
      for (const r of rows) {
        if (r.externalId) {
          if (seen.has(r.externalId)) continue;
          seen.add(r.externalId);
        }
        const tags = [...new Set(r.tags.map((t) => t.trim().toLowerCase()).filter(Boolean))];
        const old = r.externalId ? byExt.get(r.externalId) : undefined;
        if (!old) {
          send.push({ externalId: r.externalId, title: r.title, notes: r.notes, status: r.status, priority: r.priority, tags });
          continue;
        }
        const merged = [...new Set([...old.tags, ...tags])].slice(0, 10);
        const same =
          r.title === old.title &&
          r.notes === old.notes &&
          (!r.priority || r.priority === old.priority) &&
          (!r.status || r.status === old.status) &&
          merged.length === old.tags.length;
        if (same) unchanged++;
        else send.push({ id: old.id, externalId: r.externalId, title: r.title, notes: r.notes, status: r.status, priority: r.priority, tags: merged });
      }
      const res = send.length
        ? await api<ImportResult>(`/api/projects/${projectId}/tasks/import`, { method: "POST", json: { rows: send } })
        : { created: 0, updated: 0, unchanged: 0 };
      res.unchanged = unchanged;
      try {
        if (mapping.status >= 0 && head[mapping.status]) localStorage.setItem(PREF_KEY(projectId), JSON.stringify({ statusHeader: head[mapping.status].toLowerCase() }));
      } catch {}
      mutate(projectTasksKey(projectId));
      mutate(OPEN_TASKS_KEY);
      const parts = [res.created && `${res.created} new`, res.updated && `${res.updated} updated`, res.unchanged && `${res.unchanged} unchanged`].filter(Boolean);
      toast(`Imported — ${parts.join(", ") || "nothing changed"}`);
      onDone();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <button type="button" onClick={() => setSource(null)} className="flex h-8 items-center gap-1 rounded-[8px] px-2 text-muted hover:bg-fg/[0.06] hover:text-fg">
          <ArrowLeft size={14} /> Change
        </button>
        <FileSpreadsheet size={15} className="text-emerald-600" />
        <span className="min-w-0 truncate font-medium">{source.name}</span>
        {source.sheets.length > 1 && (
          <Select
            size="sm"
            aria-label="Sheet"
            value={String(source.sheet)}
            onChange={(v) => {
              const sheet = Number(v);
              setSource({ ...source, sheet });
              const g = source.sheets[sheet].grid;
              reset(g, guessHasHeader(g));
            }}
            className="!w-44"
            options={source.sheets.map((s, i) => ({ value: String(i), label: s.name }))}
          />
        )}
        <label className="ml-auto flex cursor-pointer items-center gap-2 text-muted">
          <input type="checkbox" checked={hasHeader} onChange={(e) => reset(grid, e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
          First row is headers
        </label>
      </div>

      <div className="grid gap-x-3 gap-y-2.5 sm:grid-cols-2">
        {FIELDS.map((f: Field) => (
          <label key={f} className="block">
            <span className="mb-1 flex items-baseline gap-1.5 text-[12.5px] font-semibold text-muted">
              {FIELD_META[f].label}
              <span className="truncate text-[11.5px] font-normal text-faint">{FIELD_META[f].hint}</span>
            </span>
            <Select
              size="sm"
              value={String(mapping[f])}
              onChange={(v) => setMapping({ ...mapping, [f]: Number(v) })}
              aria-label={FIELD_META[f].label}
              options={[{ value: "-1", label: "— Not used —", text: "not used" }, ...Array.from({ length: width }, (_, i) => ({ value: String(i), label: colName(i) }))]}
            />
          </label>
        ))}
      </div>
      {others.length > 0 && mapping.status >= 0 && (
        <p className="text-[12.5px] text-faint">
          Other status columns ({others.map((i) => head[i] || colLetter(i)).join(", ")}) are written into each task&apos;s notes.
        </p>
      )}

      <div>
        <div className="mb-1.5 flex flex-wrap items-center gap-1.5 text-[12.5px]">
          <span className="rounded-full bg-emerald-500/12 px-2 py-0.5 font-medium text-emerald-700 dark:text-emerald-400">{rows.length - updates} new</span>
          {updates > 0 && <span className="rounded-full bg-blue-500/12 px-2 py-0.5 font-medium text-blue-700 dark:text-blue-400">{updates} update existing</span>}
          {skipped.length > 0 && (
            <span title={skipped.map((s) => `Row ${s.sheetRow}: ${s.reason}`).join("\n")} className="rounded-full bg-fg/[0.07] px-2 py-0.5 text-muted">
              {skipped.length} skipped
            </span>
          )}
          {mapping.id < 0 && <span className="text-orange-600 dark:text-orange-400">No # column — importing again will add duplicates</span>}
        </div>
        <div className="scroll-thin max-h-[38vh] overflow-auto rounded-[12px] bg-fg/[0.025]">
          <table className="w-full text-left text-[13px]">
            <thead className="sticky top-0 bg-pane-solid text-[11.5px] font-semibold text-faint">
              <tr>
                <th className="px-2.5 py-2">#</th>
                <th className="px-2 py-2">Title</th>
                <th className="px-2 py-2">Status</th>
                <th className="hidden px-2 py-2 sm:table-cell">Priority</th>
                <th className="hidden px-2 py-2 sm:table-cell">Tags</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.slice(0, 100).map((r) => {
                const update = !!r.externalId && existing.has(r.externalId);
                const status = r.status ?? "todo";
                return (
                  <tr key={r.sheetRow} className="align-top">
                    <td className="whitespace-nowrap px-2.5 py-2 tabular-nums text-faint">
                      {r.externalId ?? "—"}
                      {update && <span className="ml-1 rounded bg-blue-500/12 px-1 text-[10.5px] font-semibold text-blue-700 dark:text-blue-400">upd</span>}
                    </td>
                    <td className="max-w-[260px] px-2 py-2">
                      <span className="line-clamp-2">{r.title}</span>
                    </td>
                    <td className="whitespace-nowrap px-2 py-2">
                      <span className="flex items-center gap-1.5" title={r.rawStatus ? `Sheet: ${r.rawStatus}` : undefined}>
                        <StatusCircle status={status} size={15} /> {STATUS_META[status].label}
                      </span>
                    </td>
                    <td className="hidden whitespace-nowrap px-2 py-2 sm:table-cell">
                      <span className="flex items-center gap-1.5">
                        <PriorityDot p={r.priority ?? "medium"} /> {PRIORITY_META[r.priority ?? "medium"].label}
                      </span>
                    </td>
                    <td className="hidden px-2 py-2 sm:table-cell">
                      <span className="flex flex-wrap gap-1">
                        {r.tags.map((t) => (
                          <TagPill key={t} tag={t} size="sm" />
                        ))}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!rows.length && <p className="px-3 py-6 text-center text-[13px] text-faint">No rows to import — pick the Title column.</p>}
          {rows.length > 100 && <p className="px-3 py-2 text-center text-[12px] text-faint">…and {rows.length - 100} more</p>}
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <Button onClick={onDone}>Cancel</Button>
        <Button variant="primary" onClick={run} loading={busy} disabled={!rows.length}>
          Import {rows.length} task{rows.length === 1 ? "" : "s"}
        </Button>
      </div>
    </div>
  );
}

