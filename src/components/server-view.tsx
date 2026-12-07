"use client";

import { useState } from "react";
import { Eye } from "lucide-react";
import { api } from "@/lib/api";
import { Button, Modal } from "./ui/primitives";

/**
 * "What the server sees": fetch your own data the way the server stores and sends it, without decrypting, and show
 * it next to what you see. The point is that you can check it yourself (also in the browser's Network tab).
 */
export function ServerView() {
  const [open, setOpen] = useState(false);
  const [raw, setRaw] = useState<unknown>(null);
  const [plain, setPlain] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function show() {
    setBusy(true);
    try {
      const [r, p] = await Promise.all([api("/api/search-index", { raw: true }), api("/api/search-index")]);
      setRaw(sample(r));
      setPlain(sample(p));
      setOpen(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button variant="secondary" onClick={show} loading={busy} className="mt-4">
        {!busy && <Eye size={14} />} See what the server sees
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="What the server sees" wide>
        <p className="text-[13px] leading-relaxed text-muted">
          A few of your projects, notes and tasks, exactly as the server stores them and sends them to your browser — and the same records after your
          browser decrypted them. You can check this yourself: open the browser&apos;s developer tools → Network, and look at any <code>/api/</code> response.
        </p>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <Pane title="On the server" value={raw} />
          <Pane title="On your device" value={plain} />
        </div>
      </Modal>
    </>
  );
}

function Pane({ title, value }: { title: string; value: unknown }) {
  return (
    <div className="min-w-0">
      <h3 className="mb-1.5 text-[12.5px] font-semibold text-faint">{title}</h3>
      <pre className="scroll-thin max-h-[55vh] overflow-auto rounded-[10px] bg-fg/[0.05] p-3 font-mono text-[11.5px] leading-relaxed">{JSON.stringify(value, null, 2)}</pre>
    </div>
  );
}

type Index = { projects: Record<string, unknown>[]; items: Record<string, unknown>[]; tasks: Record<string, unknown>[] };
function sample(v: unknown) {
  const x = v as Index;
  const pick = (r: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.filter((k) => k in r).map((k) => [k, r[k]]));
  return {
    projects: x.projects.slice(0, 2).map((r) => pick(r, ["name", "description", "color"])),
    notes: x.items.slice(0, 2).map((r) => pick(r, ["type", "label", "content"])),
    tasks: x.tasks.slice(0, 2).map((r) => pick(r, ["title", "tags", "status"])),
  };
}
