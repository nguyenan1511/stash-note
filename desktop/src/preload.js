// Runs before the page, in an isolated world. Exposes only facts, no Node APIs.
const { contextBridge } = require("electron");

contextBridge.exposeInMainWorld("stashDesktop", { platform: process.platform });
