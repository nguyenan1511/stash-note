import { db } from "@/lib/server/db";
import { handler, HttpError, json, requireUser } from "@/lib/server/http";
import { isSealed } from "@/lib/server/sealed";

const MAX = 4 * 1024 * 1024; // serverless body limit is ~4.5MB; the client shrinks larger images first
const ALLOWED = ["image/png", "image/jpeg", "image/webp", "image/gif"];

/**
 * Upload a file, encrypted in the browser with its own key (lib/e2e.ts sealUpload). `key` is that key, encrypted with
 * the owner's content key; `mime` / `size` describe the original file. The bytes stored are ciphertext.
 */
export const POST = handler(async (req: Request) => {
  const u = await requireUser();
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const key = String(form?.get("key") ?? "");
  const type = String(form?.get("mime") ?? "");
  const size = Number(form?.get("size") ?? 0);
  if (!(file instanceof File)) throw new HttpError(400, "No file");
  if (!isSealed(key)) throw new HttpError(400, "Files must be encrypted in your browser — reload the page and try again");
  // Task attachments may be any file type; they are always handed out as downloads.
  const attachment = form?.get("attachment") === "1";
  if (!attachment && !ALLOWED.includes(type)) throw new HttpError(415, "Only PNG, JPEG, WebP or GIF images");
  if (size > MAX || file.size > MAX + 64) throw new HttpError(413, attachment ? "File must be under 4 MB" : "Image must be under 4 MB");
  if (!size || file.size <= 28) throw new HttpError(400, "Empty file");
  const mime = ALLOWED.includes(type) ? type : (type || "application/octet-stream").slice(0, 100);
  const blob = await db.fileBlob.create({
    data: { userId: u.id, mime, size, key, data: Buffer.from(await file.arrayBuffer()) },
    select: { id: true },
  });
  return json(blob, 201);
});
