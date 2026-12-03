// Self-host Excalidraw's fonts (so the CSP can stay `font-src 'self'` and nothing loads from a CDN).
// Runs on install and before build; the copy in public/ is generated, not committed.
import { cpSync, existsSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const from = join(root, "node_modules/@excalidraw/excalidraw/dist/prod/fonts");
const to = join(root, "public/excalidraw-assets/fonts");
if (!existsSync(from)) {
  console.warn("excalidraw fonts not found — skipped");
  process.exit(0);
}
rmSync(to, { recursive: true, force: true });
cpSync(from, to, { recursive: true });
console.log("excalidraw fonts → public/excalidraw-assets/fonts");
