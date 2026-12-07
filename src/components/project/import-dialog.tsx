"use client";

import { useMemo, useState } from "react";
import { Code2, FileText, Link2, Lock } from "lucide-react";
import { Button, Modal, Textarea } from "../ui/primitives";
import { parseBulk } from "@/lib/parse";

type Row = ReturnType<typeof parseBulk>[number];
const ICON = { link: Link2, text: FileText, code: Code2 };

export function ImportDialog({
  open,
  onClose,
  onImport,
  vaultUnlocked,
}: {
  open: boolean;
  onClose: () => void;
  onImport: (rows: Row[]) => Promise<void>;
  vaultUnlocked: boolean;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => parseBulk(text), [text]);
  const secrets = rows.filter((r) => r.secret).length;

  return (
    <Modal open={open} onClose={onClose} title="Bulk import" wide>
      <p className="mb-3 text-sm text-muted">
        Paste a whole page from Notion or a text file. Each line becomes an item, <code className="rounded bg-line/60 px-1">Label: value</code> lines keep
        their label, and ALL-CAPS lines become sections.
      </p>
      <Textarea
        autoFocus
        rows={8}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="font-mono text-[13px]"
        placeholder={"LUMEN CRM\nGIT: https://git.example.com/lumen\nGIT ENV: https://git.example.com/lumen/deploy\nclientSecret: abc123…"}
      />
      {rows.length > 0 && (
        <div className="mt-4">
          <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-faint">Preview · {rows.length} items</div>
          <ul className="scroll-thin max-h-60 space-y-1 overflow-y-auto rounded-[14px] border border-line bg-fg/[0.03] p-1.5">
            {rows.map((r, i) => {
              const I = r.secret ? Lock : ICON[r.type];
              return (
                <li key={i} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm">
                  <I size={14} className={r.secret ? "text-amber-500" : "text-muted"} />
                  {r.section && <span className="shrink-0 rounded bg-line/60 px-1.5 text-[11px] text-muted">{r.section}</span>}
                  {r.label && <span className="shrink-0 font-medium">{r.label}</span>}
                  <span className="truncate text-muted">{r.secret ? "••••••••" : r.content}</span>
                </li>
              );
            })}
          </ul>
          {secrets > 0 && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
              <Lock size={12} />
              {vaultUnlocked
                ? `${secrets} secret${secrets > 1 ? "s" : ""} will be encrypted into your vault.`
                : `${secrets} secret${secrets > 1 ? "s" : ""} detected — unlock your vault first to encrypt them, otherwise they'll be skipped.`}
            </p>
          )}
        </div>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="primary"
          disabled={!rows.length}
          loading={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onImport(rows);
              setText("");
              onClose();
            } finally {
              setBusy(false);
            }
          }}
        >
          Import {rows.length || ""}
        </Button>
      </div>
    </Modal>
  );
}
