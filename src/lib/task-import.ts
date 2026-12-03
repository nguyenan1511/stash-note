import { z } from "zod";
import { LIMITS, TASK_PRIORITY, TASK_STATUS, type TaskPriority, type TaskStatus } from "./tasks";

/**
 * Importing tasks from a spreadsheet (Google Sheets link → CSV, or an uploaded .xlsx / .csv).
 * Everything here is pure so it runs in the browser (preview) and is easy to test.
 */

export type Grid = string[][];
export const IMPORT_MAX_ROWS = 2000;

/** RFC 4180 CSV: quoted fields, "" escapes, newlines inside quotes, CRLF. */
export function parseCsv(text: string): Grid {
  const rows: Grid = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return tidy(rows);
}

/** Cells from an .xlsx reader → strings. */
export function gridFromCells(rows: unknown[][]): Grid {
  return tidy(
    rows.map((r) =>
      r.map((v) => {
        if (v == null) return "";
        if (v instanceof Date) return v.toISOString().slice(0, 10);
        return String(v);
      }),
    ),
  );
}

/** Trim cells, drop fully empty rows, make every row the same width (no trailing empty columns). */
function tidy(rows: Grid): Grid {
  const clean = rows.map((r) => r.map((c) => c.replace(/\r\n?/g, "\n").trim())).filter((r) => r.some(Boolean));
  const width = clean.reduce((w, r) => Math.max(w, r.reduceRight((last, c, i) => (last < 0 && c ? i : last), -1) + 1), 0);
  return clean.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? ""));
}

export const colLetter = (i: number): string => (i >= 26 ? colLetter(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));

// ---------- values ----------

const STATUS_WORDS: Record<string, TaskStatus | "resolve"> = {
  open: "todo", reopen: "todo", "re-open": "todo", "re open": "todo", todo: "todo", "to do": "todo", new: "todo", pending: "todo", backlog: "todo", "not started": "todo",
  progress: "doing", "in progress": "doing", inprogress: "doing", doing: "doing", testing: "doing", test: "doing", review: "doing", "in review": "doing", blocked: "doing", wip: "doing",
  resolve: "resolve", resolved: "resolve",
  done: "done", closed: "done", close: "done", fixed: "done", complete: "done", completed: "done", finished: "done",
};
const statusKey = (v: string) => v.trim().toLowerCase().replace(/\s+/g, " ");
export const isStatusWord = (v: string) => statusKey(v) in STATUS_WORDS;

/** "Re-Open" → todo, "Progress" → doing, "Resolve" → doing (fixed, waiting to be checked), "Done" → done. */
export function mapStatus(v: string): TaskStatus | null {
  if (!v.trim()) return null;
  const s = STATUS_WORDS[statusKey(v)];
  if (!s) return null;
  return s === "resolve" ? "doing" : s;
}

const PRIORITY_RE = /^(ưu tiên|uu tien|priority|prio|p)\s*[:#-]?\s*(\d)$/i;
const PRIORITY_WORDS: Record<string, TaskPriority> = {
  urgent: "urgent", gấp: "urgent", critical: "urgent", blocker: "urgent", highest: "urgent",
  high: "high", cao: "high", medium: "medium", normal: "medium", "trung bình": "medium", low: "low", thấp: "low", lowest: "low",
};
export const isPriorityWord = (v: string) => PRIORITY_RE.test(v.trim()) || v.trim().toLowerCase() in PRIORITY_WORDS;

/** "Ưu tiên 1" / "P1" → high, 2 → medium, 3+ → low, 0 → urgent; also high / medium / low / urgent words. */
export function mapPriority(v: string): TaskPriority | null {
  const t = v.trim();
  const m = t.match(PRIORITY_RE);
  if (m) {
    const n = Number(m[2]);
    return n === 0 ? "urgent" : n === 1 ? "high" : n === 2 ? "medium" : "low";
  }
  return PRIORITY_WORDS[t.toLowerCase()] ?? null;
}

// ---------- columns ----------

export const FIELDS = ["id", "title", "description", "priority", "status", "note", "tag"] as const;
export type Field = (typeof FIELDS)[number];
export type Mapping = Record<Field, number>; // column index, -1 = not used

export const FIELD_META: Record<Field, { label: string; hint: string }> = {
  id: { label: "#", hint: "Row number — re-importing updates the task with the same #" },
  title: { label: "Title", hint: "Required. Empty → first line of the description" },
  description: { label: "Description", hint: "Goes into the task notes" },
  priority: { label: "Priority", hint: "Ưu tiên 1 → High, 2 → Medium, 3 → Low" },
  status: { label: "Status", hint: "Open / Re-Open → To do · Progress / Resolve → Doing · Done → Done" },
  note: { label: "Note", hint: "Added to the task notes" },
  tag: { label: "Tag", hint: "e.g. a “Màn hình” / screen column — becomes a tag" },
};

/** Header row = the first row, unless it already looks like data (an integer "#" cell or a status / priority value). */
export function guessHasHeader(grid: Grid) {
  const first = grid[0];
  if (!first) return false;
  return !first.some((c) => /^\d+$/.test(c) || isStatusWord(c) || isPriorityWord(c));
}

type ColStats = { count: number; ints: number; statuses: number; priorities: number; avgLen: number };
function stats(grid: Grid, start: number): ColStats[] {
  const width = grid[0]?.length ?? 0;
  return Array.from({ length: width }, (_, c) => {
    const vals = grid.slice(start).map((r) => r[c]).filter(Boolean);
    const n = vals.length || 1;
    return {
      count: vals.length,
      ints: vals.filter((v) => /^\d+(\.0+)?$/.test(v)).length / n,
      statuses: vals.filter(isStatusWord).length / n,
      priorities: vals.filter(isPriorityWord).length / n,
      avgLen: vals.reduce((s, v) => s + v.length, 0) / n,
    };
  });
}

/** Columns whose values are mostly status words (e.g. one per person). */
export function statusColumns(grid: Grid, hasHeader: boolean) {
  const st = stats(grid, hasHeader ? 1 : 0);
  const head = hasHeader ? grid[0] : [];
  return st.map((s, i) => (s.count && s.statuses >= 0.6) || /^(status|trạng thái|tình trạng)$/i.test(head[i] ?? "") ? i : -1).filter((i) => i >= 0);
}

/** Best guess for each field from header names and the values underneath. */
export function guessMapping(grid: Grid, hasHeader: boolean, preferredStatusHeader?: string): Mapping {
  const st = stats(grid, hasHeader ? 1 : 0);
  const head = (hasHeader ? grid[0] : []).map((h) => h?.toLowerCase() ?? "");
  const used = new Set<number>();
  const pick = (pred: (i: number) => boolean) => {
    const i = st.findIndex((_, j) => !used.has(j) && pred(j));
    if (i >= 0) used.add(i);
    return i;
  };
  const byHeader = (re: RegExp) => pick((i) => re.test(head[i] ?? ""));

  const idH = byHeader(/^(#|id|no\.?|stt|số|ticket|key)$/);
  const id = idH >= 0 ? idH : pick((i) => st[i].count > 0 && st[i].ints >= 0.8);
  const priority = (() => {
    const h = byHeader(/ưu tiên|priority|độ ưu|prio/);
    return h >= 0 ? h : pick((i) => st[i].count > 0 && st[i].priorities >= 0.6);
  })();
  const statusCols = statusColumns(grid, hasHeader).filter((i) => !used.has(i));
  const pref = preferredStatusHeader?.toLowerCase();
  const status = statusCols.find((i) => pref && head[i] === pref) ?? statusCols[0] ?? -1;
  statusCols.forEach((i) => used.add(i));
  const note = byHeader(/^(note|notes|ghi chú|comment|comments|feedback)$/);
  const tag = byHeader(/màn hình|screen|module|category|tag|nhãn|loại|feature|page/);
  const title = (() => {
    const h = byHeader(/title|tiêu đề|task|tên|summary|issue|công việc|việc|subject/);
    return h >= 0 ? h : pick((i) => st[i].count > 0 && st[i].ints < 0.5);
  })();
  const description = (() => {
    const h = byHeader(/desc|mô tả|detail|chi tiết|nội dung|content/);
    return h >= 0 ? h : pick((i) => st[i].count > 0 && st[i].ints < 0.5 && i > title);
  })();
  return { id, title, description, priority, status, note, tag };
}

// ---------- rows ----------

export type ImportRow = {
  externalId: string | null;
  title: string;
  notes: string;
  status: TaskStatus | null;
  priority: TaskPriority | null;
  tags: string[];
};
export type PreviewRow = ImportRow & { sheetRow: number; rawStatus: string; rawPriority: string };
export type Skipped = { sheetRow: number; reason: string };

const splitTags = (v: string) =>
  [...new Set(v.split(/[,;\n/|]+/).map((t) => t.trim().toLowerCase().replace(/\s+/g, "-").slice(0, LIMITS.tag)).filter(Boolean))].slice(0, LIMITS.tags);

/** Grid + mapping → tasks to import. `others` = other status columns, kept as a line in the notes. */
export function buildRows(grid: Grid, hasHeader: boolean, m: Mapping): { rows: PreviewRow[]; skipped: Skipped[] } {
  const head = hasHeader ? grid[0] : [];
  const others = statusColumns(grid, hasHeader).filter((i) => i !== m.status);
  const cell = (r: string[], i: number) => (i >= 0 ? (r[i] ?? "") : "");
  const rows: PreviewRow[] = [];
  const skipped: Skipped[] = [];
  const seen = new Set<string>();
  grid.forEach((r, idx) => {
    if (hasHeader && idx === 0) return;
    const sheetRow = idx + 1;
    const externalId = cell(r, m.id).replace(/\.0+$/, "").slice(0, 60) || null;
    const desc = cell(r, m.description);
    let title = cell(r, m.title).replace(/\s*\n\s*/g, " ");
    let longTitle = "";
    if (!title) title = desc.split("\n").find((l) => l.trim())?.trim() ?? "";
    if (!title) return skipped.push({ sheetRow, reason: "No title" });
    if (externalId && seen.has(externalId)) return skipped.push({ sheetRow, reason: `# ${externalId} appears twice` });
    if (externalId) seen.add(externalId);
    if (title.length > LIMITS.title) {
      longTitle = title;
      title = title.slice(0, LIMITS.title - 1).trimEnd() + "…";
    }
    const note = cell(r, m.note);
    const otherStatus = others
      .filter((i) => r[i])
      .map((i) => `${head[i] || colLetter(i)}: ${r[i]}`)
      .join(" · ");
    const notes = [longTitle, desc, note && `Note:\n${note}`, otherStatus && `Status in sheet — ${otherStatus}`].filter(Boolean).join("\n\n").slice(0, LIMITS.notes);
    const rawStatus = cell(r, m.status);
    const rawPriority = cell(r, m.priority);
    rows.push({
      sheetRow,
      externalId,
      title,
      notes,
      status: m.status >= 0 ? mapStatus(rawStatus) : null, // blank / unknown → new tasks start in To do; existing ones keep theirs
      priority: m.priority >= 0 ? mapPriority(rawPriority) : null,
      tags: m.tag >= 0 ? splitTags(cell(r, m.tag)) : [],
      rawStatus,
      rawPriority,
    });
  });
  return { rows: rows.slice(0, IMPORT_MAX_ROWS), skipped };
}

// ---------- links ----------

/** A Google Sheets link → its spreadsheet id and tab (gid). */
export function parseSheetUrl(input: string): { id: string; gid: string | null } | null {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return null;
  }
  if (u.hostname !== "docs.google.com") return null;
  const m = u.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,100})(\/|$)/);
  if (!m) return null;
  const gid = (u.hash.match(/gid=(\d{1,12})/) ?? u.search.match(/gid=(\d{1,12})/))?.[1] ?? null;
  return { id: m[1], gid };
}

// ---------- API ----------

export const importInput = z.object({
  rows: z
    .array(
      z.object({
        externalId: z.string().trim().max(60).nullable(),
        title: z.string().trim().min(1).max(LIMITS.title),
        notes: z.string().max(LIMITS.notes),
        status: z.enum(TASK_STATUS).nullable(),
        priority: z.enum(TASK_PRIORITY).nullable(),
        tags: z.array(z.string().trim().toLowerCase().min(1).max(LIMITS.tag)).max(LIMITS.tags),
      }),
    )
    .min(1, "Nothing to import")
    .max(IMPORT_MAX_ROWS, `Up to ${IMPORT_MAX_ROWS} rows at a time`),
});
export type ImportResult = { created: number; updated: number; unchanged: number };
