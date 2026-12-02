import { db } from "@/lib/server/db";
import { handler, HttpError, json, requireUser } from "@/lib/server/http";

const MAX = 4 * 1024 * 1024; // serverless body limit is ~4.5MB; the client shrinks larger images first
const ALLOWED = ["image/png", "image/jpeg", "image/webp", "image/gif"];

export const POST = handler(async (req: Request) => {
  const u = await requireUser();
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "No file");
  if (!ALLOWED.includes(file.type)) throw new HttpError(415, "Only PNG, JPEG, WebP or GIF images");
  if (file.size > MAX) throw new HttpError(413, "Image must be under 4 MB");
  const blob = await db.fileBlob.create({
    data: { userId: u.id, mime: file.type, size: file.size, data: Buffer.from(await file.arrayBuffer()) },
    select: { id: true },
  });
  return json(blob, 201);
});
