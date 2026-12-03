# Project Tasks — Design

Status: **implemented** · Date: 2026-12-03

A task list inside every Stash project: what needs doing, when it is due, what it needs (links, notes, files),
and notes about it — next to the project's notes, links and secrets.

## 1. Understanding summary

- **What:** per-project tasks with title, **due date** (date only), **status** (To do / In progress / Done),
  **priority** (Low / Medium / High / Urgent), coloured **tags**, **notes** and **resources**.
- **Resources:** links (favicon + title), notes/links/images that already exist in the same project, and uploaded files/images.
- **Why:** keep the work, its deadlines and everything it needs in the same place as the project's notes.
- **Who:** the owner creates and edits; people the task list is shared with can **view only**.
- **View:** Kanban board — To do · In progress · Done; drag cards between columns to change status.
- **Reminders:** in-app only — overdue in red, due soon in orange, counts in the sidebar and tab, and a cross-project "Tasks" view.
- **Non-goals:** checklists (removed after review), assignees / multi-editor collaboration, browser or email notifications, due times,
  recurring tasks, attaching vault items.

## 2. Assumptions

1. **Scale:** up to a few hundred tasks per project; ≤ 20 resources per task; no pagination.
2. **Sync:** same as notes — optimistic UI, 600 ms debounced autosave, other devices refresh within ~20 s.
   Status changes are sent immediately.
3. **Security:** tasks are stored in plain text like notes (not end-to-end encrypted). Every query is scoped to the
   signed-in user; writes go through the existing Origin/CSRF check; viewers cannot write.
4. **Sharing:** the unit is the **whole task list of a project**. A note resource is openable by a viewer only if that
   note is also shared with them (otherwise: title + 🔒 "Not shared"). Files attached to tasks are readable by viewers.
5. **Files:** existing upload path, 4 MB per file, images shrunk client-side.
6. **Time zone:** "overdue" / "today" use the viewer's device date; due dates are stored as plain dates (`YYYY-MM-DD`).
7. **Deletion:** deleting a project deletes its tasks; deleting a note removes it from task resources;
   deleting a task deletes its uploaded files.

## 3. Decision log

| # | Decision | Alternatives considered | Why |
|---|---|---|---|
| 1 | Owner edits, shared users view only | Personal only; team editing with assignees | User choice; mirrors note sharing, no edit conflicts |
| 2 | Resources: links, project notes, files/images | Also vault items | User choice; vault items are encrypted, viewers could never open them |
| 3 | List with 3 statuses, grouped by due date | Checkbox only; Kanban; both | User choice; fits the existing two-pane layout and mobile |
| 4 | In-app reminders only | Browser notifications; email | User choice; no permissions or external services |
| 5 | Add priority, checklist, tags; due date without time | Due time | User choice |
| 6 | Share the whole project task list | Share each task | Owner sees/shares progress as a whole; fewer share actions |
| 7 | Dedicated `Task` + `TaskResource` + `TaskListShare` tables | Reuse `Item` with `type: "task"` + JSON; tasks as syntax inside notes | Fast cross-project queries (overdue counts), FK cleanup of resources, no risk to existing note features |
| 8 | Checklist as JSON and tags as `String[]` on `Task` | Separate tables | Never queried on their own (YAGNI) |
| 9 | Resources in their own table with FKs | JSON array on `Task` | Deleted notes/files disappear from tasks automatically — no dead links |
| 10 | Task attachments may be any file type; only PNG/JPEG/WebP/GIF render inline, everything else is served as `application/octet-stream` + `Content-Disposition: attachment` | Images only; allow-list of document types | Users attach PDFs/zips; serving as a download means an uploaded HTML/SVG can never run on the app's origin. File name lives in `TaskResource.label`, so `FileBlob` is unchanged |
| 11 | Within a date group, order = due date, then manual position; drag only reorders tasks due the same day | Pure manual order | Keeps "Next 7 days" in date order while still allowing manual order for Today / No date |
| 12 | Task cards are `React.memo`'d | Re-render the whole board | Status changes on 200 tasks went from 65–112 ms long tasks to none |
| 13 | **Kanban board replaces the due-date list** (revised after review) | Keep the list; list + board toggle | User asked for status progress as a Kanban. Due dates stay visible on cards (red overdue / orange today) and the sidebar badge still counts overdue + due today |
| 14 | **Checklist removed** (revised after review) | Keep it | User asked to remove it. The column was dropped from the not-yet-deployed migration, so production never gets it |
| 15 | **Notion-style tags**: colour derived from the tag name (block palette), a dropdown to search / pick / create | Free-text input with inline suggestions | User asked for a better tag UI; stable colours make tags scannable on cards |
| 16 | Detail opens as a panel on the right (full screen on phones), Esc closes | Two-pane list/detail | Keeps the board visible while editing a task |
| 17 | Within a column, cards are ordered manually (position); new and moved cards go to the top | Order by due date | Kanban columns are prioritised by hand |
| 18 | Cross-project Tasks page shows open tasks + those done in the last 14 days | Open only | So its Done column isn't always empty |
| 19 | **Excalidraw sketch per task** (`@excalidraw/excalidraw@0.18.1`, pinned) in its own `TaskDrawing` table | A drawing column on `Task`; a project-wide whiteboard | Scenes can be large — lists never load them; one sketch per task keeps the diagram next to the work |
| 20 | Excalidraw is lazy-loaded (`next/dynamic`, `ssr: false`) | Bundle it with the page | Project page stays ~221 kB first load; the editor (several MB) loads only when a sketch is opened |
| 21 | Fonts self-hosted (copied to `public/excalidraw-assets/` on install/build, not committed); a boot script sets `EXCALIDRAW_ASSET_PATH` and drops Excalidraw's built-in `esm.sh` fallback from `FontFace` sources | Allow esm.sh in the CSP | CSP stays `font-src 'self'`; no third-party requests |
| 22 | Thumbnail = SVG rendered by the owner's browser, stored as text, shown only via `<img src="data:image/svg+xml…">`; `@font-face` stripped | Inline the SVG | An `<img>` can't run scripts, so a crafted preview can't attack viewers. Server also checks it starts with `<svg` and caps size |
| 23 | Autosave 1.2 s after the last change (and on Done); the editor can't open before an existing sketch has loaded | Save on Done only | Nothing lost on a crash; never overwrites a sketch with an empty canvas |

## 4. Design

### 4.1 Data (Prisma, additive migration only)

`Task`
- `id`, `userId` → User (cascade), `projectId` → Project (cascade)
- `title` (≤ 200), `status` `todo|doing|done` (default todo), `priority` `low|medium|high|urgent` (default medium)
- `dueDate` `@db.Date` nullable, `notes` text, `tags String[]` (lowercase, ≤ 10)
- `position` float (ordering within a group), `completedAt` nullable, `createdAt`, `updatedAt`
- indexes: `(userId, status, dueDate)`, `(projectId)`

`TaskResource`
- `id`, `taskId` → Task (cascade), `kind` `link|item|file`, `position`
- `url`, `label` (link) · `itemId` → Item (cascade) · `fileId` → FileBlob (cascade)

`TaskListShare`
- `id`, `projectId` → Project (cascade), `ownerId` → User (cascade), `userId` → User (cascade), `createdAt`
- unique `(projectId, userId)`

### 4.2 UI

- **Project tab "Tasks"** next to All · Links · Notes…, with the open-task count and a red dot when something is overdue.
- **Kanban board:** three columns — To do · In progress · Done — each with a count, a ＋ to add a card
  (To do always shows the quick-add field; shorthand `!high #backend ^fri`, unparsed text stays in the title).
  Drag a card to another column to change its status (drop indicator shows where it lands) or within a column to
  reorder. Moving to Done shows an **Undo** toast. On phones the columns scroll sideways (snap) and the status circle
  on each card advances the status (no drag on touch).
- **Card:** status circle, title (3 lines max), priority (High / Urgent only), due label (red overdue, orange today /
  tomorrow), resource count, coloured tags, and the project name on the cross-project page.
- **Toolbar:** search + filter (priority, tag) with removable filter chips.
- **Detail panel** (right side, full screen on phones; Esc or ✕ closes): title · Status · Priority · Due (Today /
  Tomorrow / Next week shortcuts) · Tags (dropdown: search, pick, create) · Resources (link / note in this project /
  file, drag & drop) · Notes (live editor).
- **Sidebar "Tasks":** the same board across every project, with the overdue + due-today badge.

### 4.3 API

| Route | Purpose |
|---|---|
| `GET/POST /api/projects/[id]/tasks` | list / create (owner) |
| `PATCH/DELETE /api/tasks/[id]` | partial update / delete |
| `POST /api/tasks/[id]/resources`, `DELETE /api/tasks/[id]/resources/[rid]` | add/remove; item must be in the same project, file must be the owner's |
| `GET /api/tasks?scope=open` | cross-project open tasks (sidebar view) |
| `GET/POST/DELETE /api/projects/[id]/task-shares` | share the task list by username (same dialog pattern as note sharing) |
| `GET /api/shared/tasks`, `GET /api/shared/tasks/[projectId]` | viewer side, read only |

- `/api/files/[id]` additionally allows a viewer when the file is a resource of a task in a list shared with them.
- Validation with Zod (lengths, ≤ 10 tags, ≤ 20 resources, `http(s)` links only); rate limits on create and share.
- ⌘K search also matches task titles. Notes, Vault, Auto clean and Sketch are unchanged.

### 4.4 Behaviour and edge cases

- Moving a card to Done shows an **Undo** toast; reopening clears `completedAt`.
- Deleting a task with files asks for confirmation.
- Shared viewers see the same list read-only (no status circles / edit controls); unsharing revokes access immediately.
- Empty project: "No tasks yet — type above to add one" with a shorthand example.

### 4.5 Testing

1. **API (two accounts):** viewers get 404 on every write; cannot attach another project's note or another user's file;
   unshare revokes immediately; files of unshared task lists are unreadable.
2. **Logic:** due-date grouping across day/month/year boundaries, shorthand parsing, validation limits.
3. **Browser (Playwright):** quick add per column, drag between / within columns, Undo, tag picker, all three resource
   kinds, autosave, detail panel + Esc, sidebar overdue count, viewer mode, mobile, light/dark.
4. **Performance:** with 200 tasks — scroll, theme switch and layout shift measured like the earlier lag fix.

### 4.6 Known risks

- Drag & drop on touch devices → desktop-only drag handle.
- Third production schema change → the migration only adds tables, never alters existing ones.
