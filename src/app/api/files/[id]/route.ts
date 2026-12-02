import { db } from "@/lib/server/db";
import { handler, HttpError, requireUser } from "@/lib/server/http";

export const GET = handler(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const { id } = await params;
  const f = await db.fileBlob.findFirst({ where: { id, userId: u.id } });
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
