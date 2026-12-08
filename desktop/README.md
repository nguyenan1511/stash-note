# Stash desktop

The Stash web app (https://stashnote.space) in its own window, for macOS and Windows. Built with Electron.

It loads the live site, so the desktop app is always the same version as the web — fix the web, and the app has it
on its next launch. Nothing extra is stored on your computer except the window size and the sign-in cookie, the same
as a browser; notes stay end-to-end encrypted by the page exactly as in a browser.

## What it adds over a browser tab
- **⌥⌘K** (Alt+Ctrl+K on Windows / Linux) from any app: brings Stash forward and opens ⌘K search.
- A **Go** menu: ⌘1 projects · ⌘2 tasks · ⌘3 vault · ⌘4 commands · ⌘5 watch later · ⌘, settings · ⌘[ / ⌘] back / forward.
- Remembers its window size and position; only one copy runs at a time.
- An offline page with **Try again** (it also retries by itself when the connection comes back).

## Safety
- The window only shows stashnote.space; any other link opens in your default browser.
- The page gets no access to Node or the file system (context isolation + sandbox); the preload exposes only the platform name.
- Every browser permission is refused except writing to the clipboard (Copy buttons) and full screen.
- **Touch ID / passkeys are not available inside the app yet** (Electron does not support the macOS passkey sheet). Unlock the vault with your password; Touch ID keeps working in Safari / Chrome.

## Run and build
```bash
cd desktop
npm install
npm start          # against https://stashnote.space
npm run dev        # against http://localhost:3000 (run the web app first; keeps its own sign-in)
npm run dist:mac   # → dist/Stash-mac-arm64.dmg (Apple silicon), dist/Stash-mac-x64.dmg (Intel)
npm run dist:win   # → dist/Stash-windows-setup.exe (builds on a Mac too, no Wine needed)
```

## Releasing a new version
1. Bump `version` in `package.json` (e.g. 0.1.1).
2. `npm run release` — builds macOS + Windows and uploads to `s3://stashnote-downloads/desktop/` with the AWS
   credentials in `~/.aws` (IAM user limited to that bucket), then deletes `dist/` (about 1.5 GB) — the files live in S3.

The bucket is private except `desktop/*`, which anyone can read. File names have no version, so
https://stashnote.space/download always links to the newest build. Next to them, `latest.yml` (Windows) and
`latest-mac.yml` (macOS) tell installed apps a new version exists:
- **Windows** downloads it in the background and asks to restart.
- **macOS** says a new version is available and opens the download page — installing updates by itself needs the app
  to be signed with an Apple Developer ID.

The app checks 10 s after launch, then every 6 hours, or from *Check for Updates…* in the menu.

## Not signed yet
The macOS build is only ad-hoc signed, so the first time macOS says it can't check the developer:
right-click **Stash.app → Open → Open** (or System Settings → Privacy & Security → *Open Anyway*). Windows SmartScreen
shows *More info → Run anyway*. Removing these warnings needs an Apple Developer ID (99 USD / year, plus notarization)
and a Windows code-signing certificate.
