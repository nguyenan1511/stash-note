import { z } from "zod";
import { db } from "@/lib/server/db";
import { createSession, hashAuth } from "@/lib/server/auth";
import { clientIp, handler, HttpError, json, parse } from "@/lib/server/http";
import { rateLimit } from "@/lib/server/rate-limit";
import { emailSchema, usernameSchema } from "@/lib/validation";

const schema = z.object({
  username: usernameSchema,
  email: z.union([emailSchema, z.literal("")]).optional(),
  authHash: z.string().min(20).max(200),
  kdfSalt: z.string().min(16).max(100),
  kdfIterations: z.number().int().min(100_000).max(5_000_000),
  encVaultKey: z.string().min(20).max(500),
  // end-to-end encryption keys, made in the browser (lib/content-key.ts); the private one wrapped with the password
  encContentKey: z.string().min(20).max(500),
  publicKey: z.string().min(40).max(300),
  encPrivateKey: z.string().min(40).max(600),
});

export const POST = handler(async (req: Request) => {
  if (!rateLimit(`register:${await clientIp()}`, 10, 60 * 60_000)) throw new HttpError(429, "Too many sign-ups, try later");
  const body = await parse(req, schema);
  const email = body.email || null;

  if (await db.user.findUnique({ where: { username: body.username } })) throw new HttpError(409, "That username is taken");
  if (email && (await db.user.findUnique({ where: { email } }))) throw new HttpError(409, "That email is already in use");
  // Usernames and emails share the login namespace; prevent collisions across them.
  if (await db.user.findFirst({ where: { OR: [{ email: body.username }, ...(email ? [{ username: email }] : [])] } }))
    throw new HttpError(409, "That username is taken");

  const user = await db.user.create({
    data: {
      username: body.username,
      email,
      authHash: await hashAuth(body.authHash),
      kdfSalt: body.kdfSalt,
      kdfIterations: body.kdfIterations,
      encVaultKey: body.encVaultKey,
      encContentKey: body.encContentKey,
      publicKey: body.publicKey,
      encPrivateKey: body.encPrivateKey,
    },
  });
  await createSession(user.id, req.headers.get("user-agent"));
  return json({ ok: true }, 201);
});
