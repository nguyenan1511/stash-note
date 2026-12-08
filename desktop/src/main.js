// Stash desktop: the web app (stashnote.space) in its own window, plus a few things only a desktop app can do —
// a global shortcut, a native menu, remembered window size. Nothing is stored here except the window position;
// notes stay end-to-end encrypted by the web app exactly as in a browser.
const { app, BrowserWindow, Menu, dialog, globalShortcut, shell, session } = require("electron");
const { autoUpdater } = require("electron-updater");
const path = require("node:path");
const fs = require("node:fs");

const HOME = new URL(process.env.STASH_URL || "https://stashnote.space");
const ORIGIN = HOME.origin;
const START = new URL("/projects", HOME).href; // signed-out users are sent on to /login by the site itself
const QUICK_KEY = "Alt+CommandOrControl+K"; // from anywhere: bring Stash forward and open ⌘K search
const isMac = process.platform === "darwin";
const DOWNLOAD_PAGE = "https://stashnote.space/download";

/** @type {BrowserWindow | null} */
let win = null;

// Pointed at another server (npm run dev): keep its sign-in and window state apart from the real app's.
if (process.env.STASH_URL) app.setPath("userData", `${app.getPath("userData")}-${HOME.host.replace(/[^\w.-]/g, "-")}`);

// One window, one app: a second launch focuses the first.
if (!app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", () => show());

// ---- window size / position, remembered between launches ----
const stateFile = () => path.join(app.getPath("userData"), "window.json");
function loadState() {
  try {
    const s = JSON.parse(fs.readFileSync(stateFile(), "utf8"));
    if ([s.width, s.height].every((n) => Number.isFinite(n) && n > 300)) return s;
  } catch {}
  return { width: 1320, height: 860 };
}
function saveState() {
  if (!win || win.isDestroyed() || win.isMinimized()) return;
  const b = win.getNormalBounds();
  fs.writeFileSync(stateFile(), JSON.stringify({ ...b, maximized: win.isMaximized() }));
}

const sameSite = (url) => {
  try {
    return new URL(url).origin === ORIGIN;
  } catch {
    return false;
  }
};
const openOutside = (url) => {
  try {
    const u = new URL(url);
    if (u.protocol === "https:" || u.protocol === "http:" || u.protocol === "mailto:") shell.openExternal(u.href);
  } catch {}
};

function createWindow() {
  const s = loadState();
  win = new BrowserWindow({
    width: s.width,
    height: s.height,
    x: s.x,
    y: s.y,
    minWidth: 380,
    minHeight: 500,
    show: false,
    title: "Stash",
    backgroundColor: "#ffffff",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });
  if (s.maximized) win.maximize();
  win.once("ready-to-show", () => win?.show());
  for (const ev of ["resize", "move", "close"]) win.on(ev, saveState);
  win.on("closed", () => (win = null));

  const wc = win.webContents;
  // The page can tell it runs in the app (e.g. to hide "Download the app").
  wc.setUserAgent(`${wc.getUserAgent()} StashDesktop/${app.getVersion()}`);

  // Stay on Stash: every other link opens in the default browser.
  // Links meant for a new tab (outside sites, or a Stash page opened in a new tab) go to the browser: the app keeps one window.
  wc.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: "deny" };
  });
  wc.on("will-navigate", (e, url) => {
    if (!sameSite(url) && !url.startsWith("file:")) {
      e.preventDefault();
      openOutside(url);
    }
  });

  // No connection / site down: a local page with a Retry button instead of a blank window.
  wc.on("did-fail-load", (_e, code, _desc, url, isMain) => {
    if (!isMain || code === -3 /* aborted, e.g. a redirect */) return;
    win?.loadFile(path.join(__dirname, "offline.html"), { query: { url: sameSite(url) ? url : START } });
  });

  win.loadURL(START);
}

function show() {
  if (!win) createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

/** Open ⌘K search in the page, as if the user pressed it (retried until the page is ready to answer it). */
function quickSearch() {
  show();
  const wc = win.webContents;
  const modifiers = [isMac ? "meta" : "control"];
  const isOpen = () => wc.executeJavaScript(`!!document.querySelector('[role="dialog"][aria-label="Search"] input')`).catch(() => false);
  let tries = 0;
  const attempt = async () => {
    if (win === null || wc.isDestroyed() || tries++ > 20) return;
    if (!wc.isLoading() && !wc.getURL().includes("/login")) {
      if (await isOpen()) return;
      wc.sendInputEvent({ type: "keyDown", keyCode: "K", modifiers });
      wc.sendInputEvent({ type: "keyUp", keyCode: "K", modifiers });
      await new Promise((r) => setTimeout(r, 250));
      if (await isOpen()) return;
    }
    setTimeout(attempt, 250);
  };
  attempt();
}

const go = (p) => () => {
  show();
  win.loadURL(new URL(p, HOME).href);
};

// ---- updates ----
// The page itself is always the live site; this only updates the app shell (window, menu, shortcut).
// Windows / Linux: download in the background, then offer to restart. macOS only installs updates for apps signed
// with an Apple Developer ID; until Stash is, a Mac is told about the new version and sent to the download page.
let manualCheck = false;
function setupUpdates() {
  if (!app.isPackaged) return;
  autoUpdater.autoDownload = !isMac;
  autoUpdater.autoInstallOnAppQuit = !isMac;
  autoUpdater.on("update-available", async (info) => {
    if (!isMac) return; // downloading; "update-downloaded" asks to restart
    const { response } = await dialog.showMessageBox({
      type: "info",
      message: `Stash ${info.version} is available`,
      detail: `You have ${app.getVersion()}. Download the new version and replace Stash in Applications.`,
      buttons: ["Download", "Later"],
      defaultId: 0,
      cancelId: 1,
    });
    if (response === 0) openOutside(DOWNLOAD_PAGE);
  });
  autoUpdater.on("update-downloaded", async (info) => {
    const { response } = await dialog.showMessageBox({
      type: "info",
      message: `Stash ${info.version} is ready`,
      detail: "Restart Stash to finish updating.",
      buttons: ["Restart now", "Later"],
      defaultId: 0,
      cancelId: 1,
    });
    if (response === 0) autoUpdater.quitAndInstall();
  });
  autoUpdater.on("update-not-available", () => {
    if (manualCheck) dialog.showMessageBox({ type: "info", message: "Stash is up to date", detail: `Version ${app.getVersion()}` });
    manualCheck = false;
  });
  autoUpdater.on("error", (err) => {
    console.warn("update check failed:", err?.message);
    if (manualCheck) dialog.showMessageBox({ type: "warning", message: "Couldn't check for updates", detail: "Check your internet connection and try again." });
    manualCheck = false;
  });
  const check = () => autoUpdater.checkForUpdates().catch(() => {});
  setTimeout(check, 10_000); // after launch, quietly
  setInterval(check, 6 * 60 * 60 * 1000);
}
function checkForUpdatesNow() {
  if (!app.isPackaged) {
    dialog.showMessageBox({ type: "info", message: "Updates are checked only in the installed app" });
    return;
  }
  manualCheck = true;
  autoUpdater.checkForUpdates().catch(() => {});
}

function buildMenu() {
  /** @type {Electron.MenuItemConstructorOptions[]} */
  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: "about" },
              { label: "Check for Updates…", click: checkForUpdatesNow },
              { type: "separator" },
              { role: "services" },
              { type: "separator" },
              { role: "hide" },
              { role: "hideOthers" },
              { role: "unhide" },
              { type: "separator" },
              { role: "quit" },
            ],
          },
        ]
      : []),
    { role: "fileMenu" },
    { role: "editMenu" },
    {
      label: "Go",
      submenu: [
        { label: "Search…", accelerator: QUICK_KEY, click: quickSearch },
        { type: "separator" },
        { label: "All projects", accelerator: "CommandOrControl+1", click: go("/projects") },
        { label: "Tasks", accelerator: "CommandOrControl+2", click: go("/tasks") },
        { label: "Password vault", accelerator: "CommandOrControl+3", click: go("/vault") },
        { label: "Commands", accelerator: "CommandOrControl+4", click: go("/commands") },
        { label: "Watch later", accelerator: "CommandOrControl+5", click: go("/watch") },
        { label: "Settings", accelerator: "CommandOrControl+,", click: go("/settings") },
        { type: "separator" },
        { label: "Back", accelerator: "CommandOrControl+[", click: () => win?.webContents.navigationHistory.goBack() },
        { label: "Forward", accelerator: "CommandOrControl+]", click: () => win?.webContents.navigationHistory.goForward() },
      ],
    },
    { role: "viewMenu" },
    { role: "windowMenu" },
    {
      role: "help",
      submenu: [
        { label: "Open Stash in the browser", click: () => openOutside(win?.webContents.getURL() && sameSite(win.webContents.getURL()) ? win.webContents.getURL() : START) },
        { label: "How Stash protects your data", click: () => openOutside(new URL("/security", HOME).href) },
        ...(isMac ? [] : [{ type: "separator" }, { label: "Check for Updates…", click: checkForUpdatesNow }]),
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  // The site asks for nothing beyond writing to the clipboard (Copy buttons) and full screen for videos.
  const allowed = new Set(["clipboard-sanitized-write", "fullscreen"]);
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(allowed.has(permission) && sameSite(wc.getURL())));
  session.defaultSession.setPermissionCheckHandler((wc, permission) => allowed.has(permission) && !!wc && sameSite(wc.getURL()));

  buildMenu();
  createWindow();
  setupUpdates();
  if (!globalShortcut.register(QUICK_KEY, quickSearch)) console.warn(`Shortcut ${QUICK_KEY} is taken by another app`);

  app.on("activate", () => show()); // dock icon clicked
});

// macOS apps stay open with no window; elsewhere closing the window quits.
app.on("window-all-closed", () => {
  if (!isMac) app.quit();
});
app.on("will-quit", () => globalShortcut.unregisterAll());

// Nothing but Stash's own pages may load in a webview / new window.
app.on("web-contents-created", (_e, contents) => {
  contents.on("will-attach-webview", (e) => e.preventDefault());
});
