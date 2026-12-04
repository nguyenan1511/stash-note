import { db } from "@/lib/server/db";
import { handler, HttpError, requireUser } from "@/lib/server/http";

const IMAGES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

export const GET = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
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
  // Only raster images render inline; everything else is a download, so an uploaded HTML/SVG can never run here.
  const inline = IMAGES.includes(f.mime);
  return new Response(new Uint8Array(f.data), {
    headers: {
      "Content-Type": inline ? f.mime : "application/octet-stream",
      ...(inline ? {} : { "Content-Disposition": "attachment" }),
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
    },
  });
});
