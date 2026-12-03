import { db } from "@/lib/server/db";
import { handler, HttpError, json, requireUser } from "@/lib/server/http";

const MAX = 4 * 1024 * 1024; // serverless body limit is ~4.5MB; the client shrinks larger images first
const ALLOWED = ["image/png", "image/jpeg", "image/webp", "image/gif"];

export const POST = handler(async (req: Request) => {
  const u = await requireUser();
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "No file");
  // Task attachments may be any file type; they are always served as downloads (see files/[id]).
  const attachment = form?.get("attachment") === "1";
  if (!attachment && !ALLOWED.includes(file.type)) throw new HttpError(415, "Only PNG, JPEG, WebP or GIF images");
  if (file.size > MAX) throw new HttpError(413, attachment ? "File must be under 4 MB" : "Image must be under 4 MB");
  if (file.size === 0) throw new HttpError(400, "Empty file");
  const mime = ALLOWED.includes(file.type) ? file.type : (file.type || "application/octet-stream").slice(0, 100);
  const blob = await db.fileBlob.create({
    data: { userId: u.id, mime, size: file.size, data: Buffer.from(await file.arrayBuffer()) },
    select: { id: true },
  });
  return json(blob, 201);
});
