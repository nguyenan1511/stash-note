// Project tasks — shared types and pure helpers (client + server). Design: docs/tasks-design.md
import { z } from "zod";

export const TASK_STATUS = ["todo", "doing", "done"] as const;
export const TASK_PRIORITY = ["low", "medium", "high", "urgent"] as const;
export type TaskStatus = (typeof TASK_STATUS)[number];
export type TaskPriority = (typeof TASK_PRIORITY)[number];

export const LIMITS = { title: 200, notes: 50_000, tags: 10, tag: 30, resources: 20 } as const;
export type TaskResource = {
  id: string;
  kind: "link" | "item" | "file";
  url: string;
  label: string;
  itemId: string | null;
  fileId: string | null;
  /** for kind=item: the linked note (null for a viewer who can't open it) */
  item?: { id: string; type: string; label: string; content: string } | null;
  /** for kind=item seen by a viewer: the note's title even when it isn't shared with them */
  itemTitle?: string;
  locked?: boolean;
  file?: { mime: string; size: number } | null;
};
export type Task = {
  id: string;
  projectId: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  /** "YYYY-MM-DD" or null */
  dueDate: string | null;
  notes: string;
  tags: string[];
  position: number;
  completedAt: string | null;
  /** when the Excalidraw sketch was last saved (null = no sketch) */
  drawingAt: string | null;
  /** row "#" when imported from a spreadsheet */
  externalId?: string | null;
  createdAt: string;
  updatedAt: string;
  resources: TaskResource[];
  project?: { id: string; name: string; icon: string; color?: string };
};

// ---------- validation ----------

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD").refine((s) => !Number.isNaN(Date.parse(s + "T00:00:00Z")), "Invalid date");

export const taskInput = z.object({
  title: z.string().trim().min(1, "Title is required").max(LIMITS.title),
  status: z.enum(TASK_STATUS).optional(),
  priority: z.enum(TASK_PRIORITY).optional(),
  dueDate: dateStr.nullable().optional(),
  notes: z.string().max(LIMITS.notes).optional(),
  tags: z.array(z.string().trim().toLowerCase().min(1).max(LIMITS.tag)).max(LIMITS.tags, `At most ${LIMITS.tags} tags`).optional(),
  position: z.number().finite().optional(),
});

export const resourceInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("link"), url: z.string().trim().url().max(2000).refine((u) => /^https?:\/\//i.test(u), "Only http(s) links"), label: z.string().trim().max(120).optional() }),
  z.object({ kind: z.literal("item"), itemId: z.string().min(1).max(40) }),
  z.object({ kind: z.literal("file"), fileId: z.string().min(1).max(40), label: z.string().trim().min(1).max(200) }),
]);

// ---------- dates ----------

/** Local calendar date as YYYY-MM-DD. */
export function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const fromYmd = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (s: string, n: number) => {
  const d = fromYmd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
};
/** Whole days from `today` to `due` (negative = overdue). */
export const daysUntil = (due: string, today: string) => Math.round((fromYmd(due).getTime() - fromYmd(today).getTime()) / 86_400_000);

export type DueGroup = "overdue" | "today" | "week" | "later" | "none" | "done";
export const GROUP_ORDER: DueGroup[] = ["overdue", "today", "week", "later", "none", "done"];
export const GROUP_LABEL: Record<DueGroup, string> = {
  overdue: "Overdue",
  today: "Today",
  week: "Next 7 days",
  later: "Later",
  none: "No date",
  done: "Done",
};

export function dueGroup(t: Pick<Task, "status" | "dueDate">, today: string): DueGroup {
  if (t.status === "done") return "done";
  if (!t.dueDate) return "none";
  const n = daysUntil(t.dueDate, today);
  return n < 0 ? "overdue" : n === 0 ? "today" : n <= 7 ? "week" : "later";
}

/** Short due label + tone for list rows. */
export function dueLabel(due: string, today: string, done = false): { text: string; tone: "red" | "orange" | "muted" } {
  const n = daysUntil(due, today);
  const d = fromYmd(due);
  const sameYear = d.getFullYear() === fromYmd(today).getFullYear();
  const date = d.toLocaleDateString(undefined, { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
  if (done) return { text: date, tone: "muted" };
  if (n < 0) return { text: n === -1 ? "Yesterday" : `${-n} days overdue`, tone: "red" };
  if (n === 0) return { text: "Today", tone: "orange" };
  if (n === 1) return { text: "Tomorrow", tone: "orange" };
  if (n < 7) return { text: d.toLocaleDateString(undefined, { weekday: "short" }) + " · " + date, tone: "muted" };
  return { text: date, tone: "muted" };
}

// ---------- quick-add shorthand ----------

const PRIO: Record<string, TaskPriority> = { low: "low", l: "low", med: "medium", medium: "medium", m: "medium", high: "high", h: "high", cao: "high", urgent: "urgent", u: "urgent", gap: "urgent", "gấp": "urgent", "!": "urgent" };
const WEEKDAY: Record<string, number> = {
  sun: 0, sunday: 0, cn: 0, mon: 1, monday: 1, t2: 1, "thứ2": 1, thu2: 1, tue: 2, tuesday: 2, t3: 2, "thứ3": 2, thu3: 2,
  wed: 3, wednesday: 3, t4: 3, "thứ4": 3, thu4: 3, thu: 4, thursday: 4, t5: 4, "thứ5": 4, thu5: 4,
  fri: 5, friday: 5, t6: 5, "thứ6": 5, thu6: 5, sat: 6, saturday: 6, t7: 6, "thứ7": 6, thu7: 6,
};

/** Resolve a `^when` token to YYYY-MM-DD, or null when it isn't a date we understand. */
export function parseWhen(token: string, today: string): string | null {
  const t = token.toLowerCase();
  if (t === "today" || t === "nay" || t === "homnay" || t === "hômnay") return today;
  if (t === "tomorrow" || t === "tmr" || t === "mai") return addDays(today, 1);
  if (/^\+\d{1,3}d?$/.test(t)) return addDays(today, Number(t.replace(/\D/g, "")));
  if (/^\+\d{1,2}w$/.test(t)) return addDays(today, 7 * Number(t.replace(/\D/g, "")));
  if (t in WEEKDAY) {
    const diff = (WEEKDAY[t] - fromYmd(today).getDay() + 7) % 7 || 7; // next occurrence, never today
    return addDays(today, diff);
  }
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return valid(+m[1], +m[2], +m[3]);
  m = t.match(/^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?$/); // dd/mm[/yyyy] (Vietnamese order)
  if (m) {
    const y0 = fromYmd(today).getFullYear();
    const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : y0;
    const r = valid(y, +m[2], +m[1]);
    // no year given and the date already passed → next year
    return r && !m[3] && r < today ? valid(y0 + 1, +m[2], +m[1]) : r;
  }
  return null;
}
function valid(y: number, mo: number, d: number): string | null {
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d ? ymd(dt) : null;
}

/** "Fix login !high #backend ^fri" → title + priority + tags + due. Unknown tokens stay in the title. */
export function parseQuickTask(input: string, today: string): { title: string; priority?: TaskPriority; tags: string[]; dueDate?: string } {
  const out: { title: string; priority?: TaskPriority; tags: string[]; dueDate?: string } = { title: "", tags: [] };
  const words: string[] = [];
  for (const w of input.trim().split(/\s+/)) {
    if (/^!{1,2}[\p{L}!]*$/u.test(w) && w.length > 1) {
      const key = w === "!!" ? "urgent" : w.slice(1).toLowerCase();
      if (PRIO[key]) {
        out.priority = PRIO[key];
        continue;
      }
    }
    if (/^#[\p{L}\p{N}_-]{1,30}$/u.test(w)) {
      const tag = w.slice(1).toLowerCase();
      if (!out.tags.includes(tag) && out.tags.length < LIMITS.tags) out.tags.push(tag);
      continue;
    }
    if (/^\^\S+$/.test(w)) {
      const d = parseWhen(w.slice(1), today);
      if (d) {
        out.dueDate = d;
        continue;
      }
    }
    words.push(w);
  }
  out.title = words.join(" ").slice(0, LIMITS.title);
  return out;
}

export const PRIORITY_META: Record<TaskPriority, { label: string; dot: string; rank: number }> = {
  urgent: { label: "Urgent", dot: "#ef4444", rank: 0 },
  high: { label: "High", dot: "#f97316", rank: 1 },
  medium: { label: "Medium", dot: "#3b82f6", rank: 2 },
  low: { label: "Low", dot: "#9ca3af", rank: 3 },
};
export const STATUS_META: Record<TaskStatus, { label: string }> = { todo: { label: "To do" }, doing: { label: "In progress" }, done: { label: "Done" } };

/** Tags get a stable colour from their name (same palette as colour blocks). */
const TAG_COLORS = ["blue", "green", "purple", "pink", "orange", "yellow", "red", "brown", "gray"] as const;
export function tagColor(tag: string): (typeof TAG_COLORS)[number] {
  let h = 0;
  for (const ch of tag) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TAG_COLORS[h % TAG_COLORS.length];
}
export const nextStatus = (s: TaskStatus): TaskStatus => (s === "todo" ? "doing" : s === "doing" ? "done" : "todo");
