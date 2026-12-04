# Watch Later — Design

Status: **implemented** · Date: 2026-12-04 · Demo: https://claude.ai/artifact/1wfQp37yx1W1Lz2NXqF17S

A personal "watch later" queue for links from YouTube, TikTok, Facebook, Instagram and any other site — built for
phones: paste a link and it is saved, tap to watch inside Stash, swipe when done.

## 1. Understanding summary

- **What:** a sidebar page **Watch later** holding saved links, split into **To watch** / **Watched**, filterable by platform.
- **Why:** collect videos and posts to watch later; project link-notes show poor previews for social media.
- **Who:** each Stash user, private to them (no sharing).
- **Key principle:** **fast to save, easy to use, and the database stores only the link.**
- **Adding:** paste a link into the box at the top — it saves at once (no button needed). Paste several lines → each link is saved.
- **Watching:** tap → full-screen player sheet with the platform's embedded player; "Open in app" for everything.
- **Non-goals:** share-sheet / PWA share target, Apple Shortcut, bookmarklet, tags, notes, renaming, downloading,
  sharing, attaching to projects, storing titles or thumbnails.

## 2. Assumptions

1. **Scale:** hundreds to a few thousand links per user; list paginates 50 at a time.
2. **Storage:** one row ≈ 150 bytes (`id, userId, url, watched, createdAt`); 10 000 links ≈ 1.5 MB.
3. **Metadata is looked up, never stored:**
   - YouTube: thumbnail straight from `i.ytimg.com/vi/<id>/mqdefault.jpg`; title/channel via oEmbed.
   - TikTok: its oEmbed no longer returns titles or covers, so title/author/cover are read from the video page's
     rehydration JSON (fetched with a browser user agent; cover URLs expire, which is fine because they are re-fetched).
   - Facebook / Instagram: Meta's oEmbed needs an app token, so usually no title or thumbnail → shown as
     "Facebook video" / "Instagram reel" with the platform mark.
   - Other sites: `og:title` / `og:image` via the existing link-meta fetcher.
4. **Metadata endpoint** `GET /api/media/:id/meta` (keyed by the saved item, so URLs never appear in query strings or
   logs, and it can't be used as an open proxy): held in server memory for 12 h and cached privately by the browser
   for a day — no database writes. Thumbnails other than YouTube's come through `GET /api/media/:id/thumb`.
5. **Duplicates:** the same normalised URL is saved once per user; pasting it again resurfaces the item.
6. **Security:** links are plain text, scoped to the signed-in user, writes pass the existing Origin check.

## 3. Decision log

| # | Decision | Alternatives | Why |
|---|---|---|---|
| 1 | Purpose: watch / read later | Reference collection; tracking own posts | User's choice |
| 2 | Own sidebar page | Per-project tab; global page with optional project | User's choice, simplest |
| 3 | Add by pasting only | Android share target, Apple Shortcut, bookmarklet | User's choice; no PWA / API keys |
| 4 | Play inside Stash, fall back to opening the app | Always open the original app | User's choice |
| 5 | Mark watched manually (button / swipe); newest first | Auto-mark when opened | Opening to peek shouldn't mark it |
| 6 | Accept missing FB/IG titles | Register a Meta app for oEmbed tokens | No dependency on a Meta developer account |
| 7 | Separate table (approach A) | Reuse link items in a hidden project; no metadata at all | Clean separation; no impact on notes/search |
| 8 | Store **only link + watched** | Store title/thumbnail; keep tags/notes | User's choice: lean database, fast saving |
| 9 | Metadata fetched on display, cached at the CDN | Persist metadata | No database growth |
| 10 | Paste saves immediately | Paste then press Save | Fastest possible |

## 4. Design

### 4.1 Data

```prisma
model SavedMedia {
  id        String   @id @default(cuid())
  userId    String
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  url       String   // normalised
  watched   Boolean  @default(false)
  createdAt DateTime @default(now())

  @@unique([userId, url])
  @@index([userId, watched, createdAt])
}
```

`src/lib/media.ts` (shared, pure): `normalizeUrl`, `parseMedia(url) → { platform, id, kind: "video"|"short"|"post", embedUrl|null }`.
- Normalising: `youtu.be/x`, `m.youtube.com/watch?v=x`, `youtube.com/shorts/x` → one canonical form; strip `si`, `utm_*`,
  `fbclid`, `igsh`, trailing `?`; lower-case host, drop `www.`/`m.`.
- Short links (`vt.tiktok.com`, `vm.tiktok.com`, `fb.watch`) are expanded server-side (one `safeFetch` HEAD/GET,
  following redirects) before saving, so duplicates and embeds work.

### 4.2 API

| Route | Does |
|---|---|
| `GET /api/media?watched=0&cursor=` | 50 newest per page |
| `POST /api/media { urls: string[] }` | save (expand short links, normalise, upsert; a duplicate is moved back to To watch and its `createdAt` bumped); returns rows + which were duplicates |
| `PATCH /api/media/:id { watched }` | mark watched / unwatched |
| `DELETE /api/media/:id` | delete |
| `GET /api/media/count` | `{ todo, done }` (tabs and the sidebar badge) |
| `GET /api/media/:id/meta` | `{ title, author, thumb }`, looked up live, browser-cached a day; 120/min per user |
| `GET /api/media/:id/thumb` | the thumbnail, fetched through the server (SSRF-safe) |

### 4.3 UI (phone first)

- Header: title · **paste box** (16px input, `inputmode=url`) + **Paste** button that reads the clipboard
  (`navigator.clipboard.readText`, iOS shows its Paste bubble). Pasting into the box saves at once.
- Segmented **To watch n / Watched n**; horizontally scrolling **platform chips**.
- Rows (~88px): thumbnail 16:9 (9:16 for shorts/TikTok/reels) with platform badge · 2-line title · channel · "2h ago".
  Title/thumbnail come from the meta endpoint (SWR, lazy images, skeleton while loading).
- Gestures: tap = play · swipe left = watched (green) · swipe right = delete (red) · long-press = menu
  (Play, Mark watched, Open in app, Copy link, Delete). Every destructive action has **Undo** in a toast (5 s).
- Desktop: 3–4 column card grid, hover buttons instead of swipes.
- Empty state: "In TikTok, YouTube or Facebook tap Share → Copy link, then paste it above."
- Sidebar entry "Watch later" with the To-watch count; ⌘K "Open watch later"; shortcut target page.
  (⌘K can't search saved items by title, because titles aren't stored.)

### 4.4 Player

- Full-screen sheet sliding up; close with ⌄, drag down, Escape or the phone's **Back** (history entry, as the sketch editor).
- Embeds (iframe created only while open, removed on close):
  - YouTube `https://www.youtube-nocookie.com/embed/<id>?playsinline=1&autoplay=1`
  - TikTok `https://www.tiktok.com/player/v1/<id>` (vertical box)
  - Facebook video `https://www.facebook.com/plugins/video.php?href=<url>`
  - Instagram, X, FB posts, other sites → large thumbnail + **Open in app**.
- iframe: `allow="autoplay; encrypted-media; picture-in-picture; fullscreen"`, `referrerPolicy="strict-origin-when-cross-origin"`
  (YouTube's player fails without a referrer; the app sends `no-referrer`).
- Buttons: **✓ Watched** (marks and closes) · **Next ›** (marks, plays the next To-watch item) · **↗ Open in app**.
- CSP (`next.config.ts`): add `frame-src https://www.youtube-nocookie.com https://www.tiktok.com https://www.facebook.com`
  and `img-src … https://i.ytimg.com` (other thumbnails are proxied, so no other image hosts are needed).

### 4.5 Errors and edge cases

- Not a link → toast "That doesn't look like a link", nothing saved.
- Duplicate → the existing row is scrolled to and highlighted; "Already saved".
- Short-link expansion fails → save the short URL as is (still opens; embed may be unavailable).
- Meta endpoint fails / blocked (FB, IG, private videos) → platform name as title, platform-coloured placeholder thumbnail.
- Embed refused (private, region-blocked, embedding disabled) → the platform's own error shows in the frame;
  "Open in app" is always visible.
- Offline save → toast error, the text stays in the box to retry.
- Limits: 5 000 links per user; 20 saves / 10 s per user; URL ≤ 2 000 chars; meta 60 req/min per user.

### 4.6 Testing

- Unit (`tsx`): `normalizeUrl` / `parseMedia` over a table of real-world URL shapes (watch, youtu.be, shorts, live,
  m., tiktok /video/, vt., facebook /watch, /videos/, /reel/, fb.watch, instagram /reel/ /p/, tracking params).
- API: save, duplicate resurfacing, watched toggle, delete, ownership (another user's id → 404), limits.
- Browser (local, mobile width): paste-to-save, swipe left/right with Undo, long-press menu, player open/close via
  Back and drag, Next, embeds load for YouTube/TikTok/FB with the new CSP, no console CSP errors.
