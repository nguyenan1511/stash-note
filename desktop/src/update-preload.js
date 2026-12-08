// Preload for the small update window: four calls and one event, nothing else.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("updater", {
  download: () => ipcRenderer.invoke("update:download"),
  restart: () => ipcRenderer.invoke("update:restart"),
  later: () => ipcRenderer.invoke("update:later"),
  state: () => ipcRenderer.invoke("update:state"),
  onState: (cb) => ipcRenderer.on("update:state", (_e, s) => cb(s)),
});
