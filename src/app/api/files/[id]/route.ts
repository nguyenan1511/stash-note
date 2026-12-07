import { db } from "@/lib/server/db";
import { handler, HttpError, requireUser } from "@/lib/server/http";
import { isSealed } from "@/lib/server/sealed";

const IMAGES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

export const GET = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const { id } = await params;
  // Owner, someone an image note holding this file was shared with, a viewer of a task list it is attached to,
  // or someone something from the project it is the logo of was shared with.
  const f = await db.fileBlob.findFirst({
    where: {
      id,
      OR: [
        { userId: u.id },
        { user: { items: { some: { type: "image", content: id, shares: { some: { userId: u.id } } } } } },
        { taskResources: { some: { task: { project: { taskShares: { some: { userId: u.id } } } } } } },
        // the logo of a project whose task list or notes were shared with me
        {
          user: {
            projects: {
              some: {
                icon: "img:" + id,
                OR: [{ taskShares: { some: { userId: u.id } } }, { items: { some: { shares: { some: { userId: u.id } } } } }],
              },
            },
          },
        },
      ],
    },
  });
  if (!f) throw new HttpError(404, "Not found");
  const headers = {
    "Cache-Control": "private, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'",
    // the browser decrypts with this (the owner unwraps it with their content key; people it was shared with get the
    // raw key inside their encrypted copy)
    "X-Stash-Key": f.key ?? "",
    "X-Stash-Mime": f.mime,
  };
  if (f.key) return new Response(req.method === "HEAD" ? null : new Uint8Array(f.data), { headers: { ...headers, "Content-Type": "application/octet-stream" } });
  // A file from before encryption (until the owner's browser re-uploads it encrypted).
  // Only raster images render inline; everything else is a download, so an uploaded HTML/SVG can never run here.
  const inline = IMAGES.includes(f.mime);
  return new Response(req.method === "HEAD" ? null : new Uint8Array(f.data), {
    headers: { ...headers, "Content-Type": inline ? f.mime : "application/octet-stream", ...(inline ? {} : { "Content-Disposition": "attachment" }) },
  });
});

/** Replace a file from before encryption with its encrypted version (the owner's browser does this once). */
export const PUT = handler(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const { id } = await params;
  const f = await db.fileBlob.findFirst({ where: { id, userId: u.id }, select: { key: true } });
  if (!f) throw new HttpError(404, "Not found");
  if (f.key) throw new HttpError(409, "Already encrypted");
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const key = String(form?.get("key") ?? "");
  if (!(file instanceof File) || !isSealed(key)) throw new HttpError(400, "Must be encrypted");
  await db.fileBlob.update({ where: { id }, data: { key, data: Buffer.from(await file.arrayBuffer()) } });
  return new Response(null, { status: 204 });
});

export const HEAD = GET;
