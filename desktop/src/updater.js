// Update flow: check on launch (and every 6 h, or from the menu) → a small window asks "Download?" → progress bar →
// "Quit & Restart" opens the new version.
//
// Windows: electron-updater does the download and runs the installer silently on restart.
// macOS: the built-in updater (Squirrel.Mac) only installs apps signed with an Apple Developer ID, which Stash isn't
// yet. So on a Mac we download the .zip ourselves, check its SHA-512 against latest-mac.yml (fetched over HTTPS from
// our own bucket), unpack it, check its code signature, and on restart a small script swaps the app bundle and
// reopens it. If the app can't be replaced (read-only location, App Translocation), we fall back to the download page.
const { app, BrowserWindow, ipcMain, net, shell } = require("electron");
const { autoUpdater } = require("electron-updater");
const { execFile, spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const isMac = process.platform === "darwin";
const DOWNLOAD_PAGE = "https://stashnote.space/download";
const CHECK_EVERY = 6 * 60 * 60 * 1000;

/** @type {BrowserWindow | null} */
let win = null;
let state = { phase: "idle" };
let info = null; // electron-updater UpdateInfo of the newest version
let manual = false;
let macReady = null; // { newApp, oldApp } once a Mac update is unpacked
let busy = false;

const run = (cmd, args) =>
  new Promise((resolve, reject) => execFile(cmd, args, (err, stdout) => (err ? reject(err) : resolve(String(stdout).trim()))));

/** Base URL of the update files, read from the app-update.yml electron-builder put next to the app. */
function feedBase() {
  const yml = fs.readFileSync(path.join(process.resourcesPath, "app-update.yml"), "utf8");
  const get = (k) => yml.match(new RegExp(`^${k}:\\s*(.+)$`, "m"))?.[1].trim().replace(/^['"]|['"]$/g, "");
  const url = get("url");
  if (url) return url.endsWith("/") ? url : `${url}/`;
  const p = get("path");
  return `https://${get("bucket")}.s3.${get("region")}.amazonaws.com/${p ? `${p}/` : ""}`;
}

function send(next) {
  state = { ...state, ...next, version: info?.version, current: app.getVersion() };
  if (win && !win.isDestroyed()) win.webContents.send("update:state", state);
}

function openWindow() {
  if (win && !win.isDestroyed()) {
    win.show();
    win.focus();
    return;
  }
  win = new BrowserWindow({
    width: 420,
    height: 236,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    title: "Update Stash",
    show: false,
    webPreferences: { preload: path.join(__dirname, "update-preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, "update.html"));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.once("ready-to-show", () => {
    win.show();
    send({});
  });
  win.on("closed", () => {
    win = null;
    if (state.phase === "available" || state.phase === "error" || state.phase === "uptodate") state = { phase: "idle" };
  });
}

// ---- macOS: our own download + swap ----
function macAppBundle() {
  return path.resolve(app.getPath("exe"), "../../..");
}
function macCanReplace() {
  const bundle = macAppBundle();
  if (!bundle.endsWith(".app") || bundle.includes("/AppTranslocation/")) return false;
  try {
    fs.accessSync(path.dirname(bundle), fs.constants.W_OK);
    fs.accessSync(bundle, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

async function macDownload() {
  const file = info.files.find((f) => f.url.endsWith(".zip") && f.url.includes(`-${process.arch}.`));
  if (!file) throw new Error(`No update file for ${process.arch}`);
  const dir = path.join(app.getPath("temp"), `stash-update-${info.version}`);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const zip = path.join(dir, "Stash.zip");

  const total = file.size;
  let got = 0;
  const started = Date.now();
  const hash = crypto.createHash("sha512");
  await new Promise((resolve, reject) => {
    const req = net.request(new URL(file.url, feedBase()).href);
    req.on("response", (res) => {
      if (res.statusCode !== 200) return reject(new Error(`Download failed (${res.statusCode})`));
      const out = fs.createWriteStream(zip);
      res.on("data", (chunk) => {
        got += chunk.length;
        hash.update(chunk);
        out.write(chunk);
        const secs = (Date.now() - started) / 1000;
        send({ phase: "downloading", percent: total ? (got / total) * 100 : 0, transferred: got, total, bytesPerSecond: secs > 0 ? got / secs : 0 });
      });
      res.on("end", () => out.end(resolve));
      res.on("error", reject);
    });
    req.on("error", reject);
    req.end();
  });
  if (hash.digest("base64") !== file.sha512) throw new Error("The download is damaged (checksum mismatch). Try again.");

  await run("/usr/bin/ditto", ["-x", "-k", zip, dir]);
  const newApp = path.join(dir, "Stash.app");
  const version = await run("/usr/libexec/PlistBuddy", ["-c", "Print CFBundleShortVersionString", path.join(newApp, "Contents/Info.plist")]);
  if (version !== info.version) throw new Error(`Unexpected version in the download (${version}).`);
  await run("/usr/bin/codesign", ["--verify", "--deep", "--strict", newApp]);
  fs.rmSync(zip, { force: true });
  macReady = { newApp, oldApp: macAppBundle() };
}

function macRestart() {
  const { newApp, oldApp } = macReady;
  const script = path.join(path.dirname(newApp), "install.sh");
  // Wait for this app to exit, swap the bundle (rolling back if the copy fails), reopen it.
  fs.writeFileSync(
    script,
    `#!/bin/sh
while kill -0 ${process.pid} 2>/dev/null; do sleep 0.2; done
OLD="$1"; NEW="$2"
rm -rf "$OLD.updating-old"
if mv "$OLD" "$OLD.updating-old" && /usr/bin/ditto "$NEW" "$OLD"; then
  rm -rf "$OLD.updating-old" "$(dirname "$NEW")"
else
  rm -rf "$OLD"; mv "$OLD.updating-old" "$OLD"
fi
/usr/bin/xattr -dr com.apple.quarantine "$OLD" 2>/dev/null
open "$OLD"
`,
    { mode: 0o755 },
  );
  spawn("/bin/sh", [script, oldApp, newApp], { detached: true, stdio: "ignore" }).unref();
  app.quit();
}

// ---- actions from the update window ----
async function startDownload() {
  if (busy || !info) return;
  busy = true;
  send({ phase: "downloading", percent: 0, transferred: 0, total: 0, bytesPerSecond: 0 });
  try {
    if (isMac) await macDownload();
    else await autoUpdater.downloadUpdate(); // progress + done arrive as events below
    if (isMac) send({ phase: "ready" });
  } catch (err) {
    send({ phase: "error", message: err?.message || "Download failed. Check your connection and try again." });
  } finally {
    busy = false;
  }
}

function restart() {
  if (state.phase !== "ready") return;
  if (isMac) macRestart();
  else autoUpdater.quitAndInstall(true, true); // silent install, then open the new version
}

ipcMain.handle("update:download", () => {
  if (isMac && !macCanReplace()) {
    shell.openExternal(DOWNLOAD_PAGE);
    win?.close();
    return;
  }
  startDownload();
});
ipcMain.handle("update:restart", () => restart());
ipcMain.handle("update:later", () => win?.close());
ipcMain.handle("update:state", () => ({ ...state, version: info?.version, current: app.getVersion() }));

function check(isManual) {
  if (busy || state.phase === "downloading") return openWindow();
  if (state.phase === "ready") return openWindow(); // already downloaded: just offer the restart again
  manual = isManual;
  if (manual) {
    send({ phase: "checking" });
    openWindow();
  }
  autoUpdater.checkForUpdates().catch(() => {});
}

function setupUpdates() {
  if (!app.isPackaged) return;
  autoUpdater.autoDownload = false; // the user decides
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.on("update-available", (i) => {
    info = i;
    send({ phase: "available" });
    openWindow();
  });
  autoUpdater.on("update-not-available", () => {
    if (manual) send({ phase: "uptodate" });
    manual = false;
  });
  autoUpdater.on("download-progress", (p) => send({ phase: "downloading", percent: p.percent, transferred: p.transferred, total: p.total, bytesPerSecond: p.bytesPerSecond }));
  autoUpdater.on("update-downloaded", () => send({ phase: "ready" }));
  autoUpdater.on("error", (err) => {
    console.warn("update:", err?.message);
    if (manual || state.phase === "downloading") send({ phase: "error", message: "Couldn't reach the update server. Check your connection and try again." });
    manual = false;
  });
  setTimeout(() => check(false), 3000); // shortly after launch
  setInterval(() => check(false), CHECK_EVERY);
}

function checkForUpdatesNow() {
  if (!app.isPackaged) {
    send({ phase: "error", message: "Updates are checked only in the installed app." });
    return openWindow();
  }
  check(true);
}

module.exports = { setupUpdates, checkForUpdatesNow };
