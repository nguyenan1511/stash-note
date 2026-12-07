// Creates a demo account with sample projects against a running server.
// Usage: npx tsx scripts/seed-demo.mts [baseUrl]   -> writes credentials to .env.demo
import { writeFileSync } from "node:fs";
import * as C from "../src/lib/crypto.ts";

const B = process.argv[2] ?? "http://localhost:3000";
let cookie = "";
const call = async (path: string, method = "GET", body?: unknown) => {
  const r = await fetch(B + path, { method, headers: { "content-type": "application/json", cookie, origin: B }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get("set-cookie");
  if (sc) cookie = sc.split(";")[0];
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
  return r.json();
};

const username = "demo" + Math.random().toString(36).slice(2, 6);
const password = C.generatePassword(16, { symbols: false, numbers: true });
const salt = C.randomSalt();
const { authHash, masterKey } = await C.deriveKeys(password, salt, C.KDF_ITERATIONS);
const { vaultKey, encVaultKey } = await C.createVaultKey(masterKey);
await call("/api/auth/register", "POST", { username, authHash, kdfSalt: salt, kdfIterations: C.KDF_ITERATIONS, encVaultKey });

const projects = [
  { name: "Lumen CRM", icon: "👥", color: "sky", description: "Customer portal & sales pipeline", items: [
    { type: "link", section: "Repos", label: "Git", content: "https://git.example.com/web/lumen-crm" },
    { type: "link", section: "Repos", label: "Git env", content: "https://git.example.com/web/deploy/lumen-crm-deploy" },
    { type: "text", section: "Environments", label: "Dev server", content: "10.0.0.37  dev.lumen.example.com" },
    { type: "link", section: "Environments", label: "SSO redirect", content: "http://localhost:2288/login" },
    { type: "text", section: "Docs", label: "Drive folder", content: "drive.example.com/folders/lumen-docs" },
  ], secrets: [{ title: "SSO key (dev)", username: "lumen-web", password: C.generatePassword(32), url: "", notes: "Redirect: http://localhost:2288/login" }] },
  { name: "Orbit Admin", icon: "🛠️", color: "emerald", description: "Internal admin tools", items: [
    { type: "link", section: "", label: "Docs", content: "https://wiki.example.com/en/service-desk/orbit-docs" },
  ], secrets: [] },
  { name: "Lending", icon: "🏦", color: "violet", description: "Lending flow & excel actions", items: [
    { type: "link", section: "Design", label: "Flow Figma", content: "https://www.figma.com/board/AbCdEf/Lending?node-id=0-1" },
    { type: "text", section: "Notes", label: "Excel action", content: "Export → validate columns → upload to batch job" },
  ], secrets: [] },
];
for (const p of projects) {
  const { id } = await call("/api/projects", "POST", { name: p.name, icon: p.icon, color: p.color, description: p.description });
  for (const it of p.items) await call(`/api/projects/${id}/items`, "POST", it);
  for (const s of p.secrets) await call("/api/vault", "POST", { data: await C.encryptJson(vaultKey, s), projectId: id });
}
writeFileSync(".env.demo", `DEMO_USERNAME=${username}\nDEMO_PASSWORD=${password}\n`);
console.log(`Demo user created: ${username} (password saved to .env.demo)`);
