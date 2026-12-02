import { z } from "zod";
import { db } from "@/lib/server/db";
import { fakeSalt } from "@/lib/server/auth";
import { handler, json, parse } from "@/lib/server/http";

const KDF_ITERATIONS = 600_000;

export const POST = handler(async (req: Request) => {
  const { identifier } = await parse(req, z.object({ identifier: z.string().trim().toLowerCase().min(1).max(254) }));
  const user = await db.user.findFirst({
    where: { OR: [{ username: identifier }, { email: identifier }] },
    select: { kdfSalt: true, kdfIterations: true },
  });
  // Unknown users get a stable fake salt so this endpoint can't be used to enumerate accounts.
  return json(user ? { salt: user.kdfSalt, iterations: user.kdfIterations } : { salt: fakeSalt(identifier), iterations: KDF_ITERATIONS });
});
