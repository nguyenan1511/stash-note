// The public address of Stash: the bare domain. www.stashnote.space and stash-notes.vercel.app redirect here
// (www by the domain settings in Vercel, the old vercel.app address by src/middleware.ts).
export const SITE_URL = "https://stashnote.space";
export const SITE_HOST = new URL(SITE_URL).host;
export const SITE_NAME = "Stash";
export const SITE_TITLE = "Stash — save it once, find it in a second";
export const SITE_DESCRIPTION =
  "Save the links, commands, passwords and notes you use every day, find them again with ⌘K, and keep track of where each project stands. The vault is encrypted on your device.";
