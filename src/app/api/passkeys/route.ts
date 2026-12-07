import { z } from "zod";
import { db } from "@/lib/server/db";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";

// Fingerprint / Face ID unlock (lib/passkey.ts). What is stored is useless without the passkey: the keys are
// encrypted with a secret the authenticator releases only after the user verifies, inside their browser.

const sealedB64 = z.string().max(2000).regex(/^[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+$/);
const select = { id: true, credentialId: true, name: true, salt: true, wrappedVault: true, wrappedContent: true, wrappedPrivate: true, createdAt: true, lastUsedAt: true };

export const GET = handler(async () => {
  const u = await requireUser();
  return json(await db.passkey.findMany({ where: { userId: u.id }, orderBy: { createdAt: "asc" }, select }));
});

export const POST = handler(async (req: Request) => {
  const u = await requireUser();
  const b = await parse(
    req,
    z.object({
      credentialId: z.string().min(16).max(1400).regex(/^[A-Za-z0-9_-]+$/),
      name: z.string().trim().max(60).default(""),
      salt: z.string().min(40).max(60),
      wrappedVault: sealedB64,
      wrappedContent: sealedB64,
      wrappedPrivate: sealedB64,
    }),
  );
  if ((await db.passkey.count({ where: { userId: u.id } })) >= 10) throw new HttpError(400, "Up to 10 devices — remove one first");
  const p = await db.passkey.upsert({
    where: { userId_credentialId: { userId: u.id, credentialId: b.credentialId } },
    create: { ...b, userId: u.id },
    update: b,
    select,
  });
  return json(p, 201);
});
