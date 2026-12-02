# Stash — project notes & secrets

One place for every link, note, code snippet, screenshot and password you need per project.
Works on desktop and mobile (installable PWA) and stays in sync through the server.

## Features
- **Projects** with icon, colour, pin, description
- **Smart composer** — paste anything: URLs become links, `Label: value` keeps its label, code is detected, images can be pasted / dropped / uploaded
- **Sections** inside a project (Repos, Environments, Design…) and filter tabs (Links / Notes / Images / Secrets)
- **Bulk import** — paste a whole Notion page; ALL-CAPS lines become sections, secrets are routed to the vault
- **Password vault** — zero-knowledge, end-to-end encrypted, linkable to a project, password generator
- **Link mentions** — links inside notes are detected and shown Notion-style with favicon + page title (fetched server-side, SSRF-guarded, cached per user)
- **Sketch mode** — one click turns a project into a hand-drawn sketchnote (PNG export)
- **⌘K search** across all projects and items
- **Accounts** — sign up with just username + password; optionally add an email and log in with either
- Light / dark theme, mobile drawer navigation, safe-area aware

## Security model
| What | How |
|---|---|
| Password | Never sent to the server. Browser derives `masterKey = PBKDF2-SHA256(password, salt, 600k)` |
| Login | Browser sends `authHash = PBKDF2(masterKey, password, 1)`; server stores `scrypt(authHash)` |
| Vault | Random AES-256-GCM vault key, wrapped with masterKey. Every secret is encrypted in the browser; DB holds ciphertext only |
| Vault key in browser | Memory only; auto-locks after 15 min idle or on reload |
| Sessions | Random 256-bit token, httpOnly + SameSite=Lax cookie, stored hashed |
| Link previews | Server fetch only to public IPs (checked at connect time, so DNS rebinding/redirects can't reach the intranet), 5s timeout, size caps, POST so URLs stay out of logs |
| Other | Per-user data isolation on every query, CSRF origin check, rate-limited login/sign-up, account-enumeration-safe prelogin, strict CSP & security headers, password change signs out other devices |

> ⚠️ Because the server never sees the password, a forgotten password **cannot be recovered** — the vault is lost.
> Notes/links/images are protected by auth + server access control but are *not* end-to-end encrypted (that's what makes server-side search work). Put anything sensitive in the vault.

## Run locally
```bash
npm install
# Postgres in Docker (any Postgres 14+ works)
docker run -d --name stash-pg -e POSTGRES_USER=stash -e POSTGRES_PASSWORD=change-me \
  -e POSTGRES_DB=stash -p 127.0.0.1:5433:5432 postgres:16-alpine
cp .env.example .env          # set APP_SECRET=$(openssl rand -base64 32) and the DB password
npx prisma migrate dev        # creates the tables
npm run dev                   # http://localhost:3000
```
Optional demo data (server running): `npx tsx scripts/seed-demo.mts http://localhost:3000` → credentials in `.env.demo`.

## Deploy (Vercel + Neon)
1. Create a Vercel project from this repo (or `npx vercel` from the folder).
2. In Vercel → **Storage → Neon (Postgres)**, create a database and connect it to the project. This sets
   `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct, used by migrations) automatically.
3. Add env var `APP_SECRET` = output of `openssl rand -base64 32` (Production + Preview).
4. Deploy. The build runs `prisma generate && prisma migrate deploy && next build`, so tables are created on first deploy.

Notes: HTTPS is required (Web Crypto + secure cookies) — Vercel provides it. Uploads are capped at 4 MB per image
(large images are shrunk in the browser first). The login rate limiter is in-memory per instance; for heavy traffic
move it to Redis/Upstash.

## Stack
Next.js 15 (App Router) · React 19 · Tailwind CSS 4 · Prisma + Postgres · Shiki · SWR · Zod · Web Crypto API
