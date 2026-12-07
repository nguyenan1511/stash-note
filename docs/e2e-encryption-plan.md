# End-to-end encryption for everything private

Goal: the server (and so the admin) stores only ciphertext for everything a user types. Today only the vault is
end-to-end encrypted; notes, links, commands, tasks and project names are stored as plain text.

## Decisions (2026-12-07)

| Question | Decision | Why |
|---|---|---|
| Where the key lives between visits | **Remembered on the device**: a non-extractable `CryptoKey` in IndexedDB, cleared on sign-out. The vault keeps its own 15-minute auto-lock. | Typing the password on every reload would make a daily-use notes app unusable. A non-extractable key can be used by the page but not copied out. |
| Link previews / video titles | **Off by default, can be turned on** in Settings, with a clear note that the server then sees the link while fetching. Without it: domain only for links, thumbnail straight from YouTube for videos. | Fetching a preview means the server sees the URL. |
| Sharing (notes, task lists) | **Rebuilt with public keys**: every user gets an ECDH key pair; a share is encrypted for the recipient. | Keeps sharing without the server reading shared content. |

## Keys

```
password ──PBKDF2──▶ masterKey (never leaves the device)
                      ├─ wraps vaultKey    (exists today; in memory only, auto-locks)
                      ├─ wraps contentKey  (new; kept on the device in IndexedDB)
                      └─ wraps privateKey  (phase 5; ECDH P-256, for shares)
authHash (derived from masterKey) is all the server gets for sign-in.
```

`User.encContentKey` is set once (server refuses to overwrite it); password change rewraps vault + content key together.
A device without the key (new browser, after sign-out, old session) shows an unlock screen asking for the password.

## What stays plain text

Needed by the server for ordering, filtering and integrity — listed publicly on `/security`:
ids, owner, created/updated times, task status, priority and due date, pinned, position, project colour and icon name,
item type (link/text/code/image), sizes. Everything typed by the user is encrypted: project name/description/logo,
note label/section/content, images and files, task title/notes/tags/resources/drawings, command name/command/note,
saved video links.

## Phases (each ships on its own)

1. **Foundation** — content key (create on sign-up, unwrap on sign-in, create for existing accounts on next sign-in),
   IndexedDB key store, unlock screen, sign-out clears it, password change rewraps it. No data changes yet.
2. **Projects + notes** — encrypted columns, client encrypt/decrypt in the data layer, ⌘K search moves to the client,
   migration of existing rows (the browser encrypts and uploads; the server then blanks the plain columns).
3. **Tasks** — title/notes/tags, resources, drawings + previews, uploaded files and images (bytes encrypted in the browser).
   Spreadsheet import parses in the browser.
4. **Commands + watch later + link previews** — opt-in previews setting.
5. **Sharing** — key pairs, per-share keys wrapped for the recipient; shared copies updated by the owner's browser on save.
6. **Cleanup + proof** — drop plain-text columns, `/security` page, "What the server sees" button on each item,
   footer shows the deployed commit (for when the code is made public).

## Honest limits (say them on /security)

- Forgotten password = all data lost; nobody can reset it.
- Neon keeps automatic backups for a few days, so rows that were plain text before the migration remain in those
  backups until they expire.
- Like every web app (Bitwarden and Proton included), whoever runs the server could in theory ship different code to
  the browser. Publishing the source and the deployed commit is how users can check that.
