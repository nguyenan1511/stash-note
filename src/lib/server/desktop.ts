import "server-only";
import { headers } from "next/headers";

/** The Stash desktop app (desktop/, Electron) adds "StashDesktop/<version>" to its user agent. */
export async function isDesktopApp() {
  return /\bStashDesktop\//.test((await headers()).get("user-agent") ?? "");
}
