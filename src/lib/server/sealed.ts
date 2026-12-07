import "server-only";
import { z } from "zod";
import { PROJECT_COLORS, ITEM_TYPES } from "@/lib/validation";
import { KINDS } from "@/lib/commands";
import { TASK_PRIORITY, TASK_STATUS } from "@/lib/tasks";
import { HttpError } from "./http";

// What the server accepts for end-to-end encrypted fields (docs/e2e-encryption-plan.md): ciphertext made in the
// browser ("e1:<iv>.<ct>", see lib/e2e.ts) or an empty string — never plain text. This is the guarantee behind
// "the server can't read your notes": a client that tried to send plain text would be refused.

export const SEALED_RE = /^e1:[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+$/;
/** e1z: compressed before encrypting (sketches) */
const SEALED_GZ_RE = /^e1z:[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+$/;
const NOT_SEALED = "This must be encrypted in your browser — reload the page and try again";

/** Ciphertext of at most `chars` characters of text (UTF-8 up to 4 bytes a character, base64, IV, tag). */
const room = (chars: number) => Math.ceil(chars * 5.4) + 80;

/** Encrypted text, or "". */
export const sealed = (chars: number) => z.string().max(room(chars), "Too long").refine((s) => s === "" || SEALED_RE.test(s), NOT_SEALED);
/** Encrypted text that must not be empty. */
export const sealedRequired = (chars: number, what = "This") =>
  z.string().min(1, `${what} is required`).max(room(chars), "Too long").refine((s) => SEALED_RE.test(s), NOT_SEALED);

export const isSealed = (s: string) => SEALED_RE.test(s);
export const isSealedAny = (s: string) => SEALED_RE.test(s) || SEALED_GZ_RE.test(s);
const fileId = /^[a-z0-9]{20,36}$/;

export const projectSealed = z.object({
  name: sealedRequired(80, "Name"),
  description: sealed(500).optional(),
  icon: z.string().max(40).refine((v) => !v.startsWith("img:") || /^img:[a-z0-9]{20,36}$/.test(v), "Invalid logo").optional(),
  color: z.enum(PROJECT_COLORS).optional(),
  pinned: z.boolean().optional(),
});

export const itemSealed = z.object({
  type: z.enum(ITEM_TYPES),
  section: sealed(60).optional(),
  label: sealed(120).optional(),
  // an image note's content is the id of its (encrypted) file; any other note's content is ciphertext
  content: z.string().max(room(50_000)),
  pinned: z.boolean().optional(),
  position: z.number().optional(),
});
export function checkItemContent(type: string, content: string | undefined) {
  if (content === undefined) return;
  if (type === "image" ? !fileId.test(content) : !(content === "" || isSealed(content))) throw new HttpError(400, type === "image" ? "Invalid image" : NOT_SEALED);
}

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const taskSealed = z.object({
  title: sealedRequired(200, "Title"),
  status: z.enum(TASK_STATUS).optional(),
  priority: z.enum(TASK_PRIORITY).optional(),
  dueDate: dateStr.nullable().optional(),
  notes: sealed(50_000).optional(),
  tags: z.array(sealedRequired(30)).max(10, "At most 10 tags").optional(),
  position: z.number().finite().optional(),
});

export const resourceSealed = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("link"), url: sealedRequired(2000, "Link"), label: sealed(120).optional() }),
  z.object({ kind: z.literal("item"), itemId: z.string().min(1).max(40) }),
  z.object({ kind: z.literal("file"), fileId: z.string().min(1).max(40), label: sealedRequired(200, "File name") }),
]);

/** Spreadsheet import. The browser compares with the existing tasks and sends only what changes: `id` = update. */
export const importSealed = z.object({
  rows: z
    .array(
      z.object({
        id: z.string().max(40).optional(),
        externalId: z.string().trim().max(60).nullable(),
        title: sealedRequired(200, "Title"),
        notes: sealed(50_000),
        status: z.enum(TASK_STATUS).nullable(),
        priority: z.enum(TASK_PRIORITY).nullable(),
        tags: z.array(sealedRequired(30)).max(10),
      }),
    )
    .max(2000, "Up to 2000 rows at a time"),
});

export const commandSealed = z.object({
  kind: z.enum(KINDS),
  name: sealedRequired(120, "Name"),
  command: sealedRequired(2000, "Command"),
  note: sealed(2000).default(""),
});
export const commandSealedPatch = commandSealed.partial().extend({ pinned: z.boolean().optional(), copied: z.literal(true).optional() });
/** Bulk save from pasted text; the browser has already worked out what is new and what changes. */
export const commandSealedImport = z.object({
  creates: z.array(commandSealed).max(300),
  updates: z.array(commandSealed.extend({ id: z.string().min(1).max(40) })).max(300),
  unchanged: z.number().int().min(0).max(10_000).default(0),
});

export const mediaSealed = z.object({
  urls: z.array(sealedRequired(2000, "Link")).min(1).max(50),
  restore: z.object({ watched: z.boolean(), createdAt: z.string().datetime() }).optional(),
});

export const drawingSealed = (maxScene: number, maxPreview: number) =>
  z.object({
    data: z.string().max(maxScene, "Drawing is too large (embedded images make it heavy) — try removing some").refine(isSealedAny, NOT_SEALED),
    preview: z.string().max(maxPreview).refine((s) => s === "" || isSealed(s), NOT_SEALED),
  });

/** A new shared copy (lib/e2e.ts newShareEnvelope). */
export const shareSealed = z.object({
  username: z.string().trim().toLowerCase().min(1).max(254),
  data: z.string().min(20).max(4_000_000).regex(/^[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+$/),
  wrapped: z.string().min(20).max(2000),
  ownerKey: sealedRequired(100),
});
export const shareUpdate = z.object({ data: shareSealed.shape.data });
