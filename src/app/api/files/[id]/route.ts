import { db } from "@/lib/server/db";
import { handler, HttpError, requireUser } from "@/lib/server/http";

export const GET = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const { id } = await params;
  // Owner, or someone an image note holding this file was shared with.
  const f = await db.fileBlob.findFirst({
    where: { id, OR: [{ userId: u.id }, { user: { items: { some: { type: "image", content: id, shares: { some: { userId: u.id } } } } } }] },
  });
  if (!f) throw new HttpError(404, "Not found");
  return new Response(new Uint8Array(f.data), {
    headers: {
      "Content-Type": f.mime,
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
    },
  });
});
