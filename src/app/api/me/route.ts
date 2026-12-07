import { z } from "zod";
import { db } from "@/lib/server/db";
import { currentSessionId, hashAuth, verifyAuth } from "@/lib/server/auth";
import { handler, HttpError, json, parse, requireUser } from "@/lib/server/http";
import { emailSchema } from "@/lib/validation";
import { shortcutSchema, shortcutsSchema } from "@/lib/shortcuts";

export const GET = handler(async () => {
  const u = await requireUser();
  return json({
    id: u.id,
    username: u.username,
    email: u.email,
    kdfSalt: u.kdfSalt,
    kdfIterations: u.kdfIterations,
    encVaultKey: u.encVaultKey,
    encContentKey: u.encContentKey,
    publicKey: u.publicKey,
    encPrivateKey: u.encPrivateKey,
    // drop anything that no longer validates rather than breaking the client
    shortcuts: Array.isArray(u.shortcuts) ? u.shortcuts.filter((s) => shortcutSchema.safeParse(s).success) : [],
  });
});

const patchSchema = z.object({
  email: z.union([emailSchema, z.literal("")]).optional(),
  shortcuts: shortcutsSchema.optional(),
  // Keys for an account made before end-to-end encryption. Set once: never replaced, or data would be lost.
  keys: z
    .object({ encContentKey: z.string().min(20).max(500).optional(), publicKey: z.string().min(40).max(300).optional(), encPrivateKey: z.string().min(40).max(600).optional() })
    .refine((k) => !!k.publicKey === !!k.encPrivateKey, "Key pair incomplete")
    .optional(),
  // Password change: everything re-derived on the client.
  password: z
    .object({
      currentAuthHash: z.string().min(20).max(200),
      authHash: z.string().min(20).max(200),
      kdfSalt: z.string().min(16).max(100),
      kdfIterations: z.number().int().min(100_000).max(5_000_000),
      encVaultKey: z.string().min(20).max(500),
      encContentKey: z.string().min(20).max(500).optional(),
      encPrivateKey: z.string().min(40).max(600).optional(),
    })
    .optional(),
});

export const PATCH = handler(async (req: Request) => {
  const u = await requireUser();
  const body = await parse(req, patchSchema);

  if (body.email !== undefined) {
    const email = body.email || null;
    if (email) {
      const clash = await db.user.findFirst({ where: { OR: [{ email }, { username: email }], NOT: { id: u.id } } });
      if (clash) throw new HttpError(409, "That email is already in use");
    }
    await db.user.update({ where: { id: u.id }, data: { email } });
  }

  // only while none is set, checked in the same statement so two devices can't both win
  if (body.keys?.encContentKey) {
    const { count } = await db.user.updateMany({ where: { id: u.id, encContentKey: null }, data: { encContentKey: body.keys.encContentKey } });
    if (!count) throw new HttpError(409, "Encryption is already set up for this account");
  }
  if (body.keys?.publicKey && body.keys.encPrivateKey) {
    const { count } = await db.user.updateMany({
      where: { id: u.id, encPrivateKey: null },
      data: { publicKey: body.keys.publicKey, encPrivateKey: body.keys.encPrivateKey },
    });
    if (!count) throw new HttpError(409, "Encryption is already set up for this account");
  }

  if (body.shortcuts) await db.user.update({ where: { id: u.id }, data: { shortcuts: body.shortcuts } });

  if (body.password) {
    const p = body.password;
    if (!(await verifyAuth(p.currentAuthHash, u.authHash))) throw new HttpError(403, "Current password is wrong");
    // the content key must be rewrapped with the new password too, or everything encrypted with it is lost
    if ((u.encContentKey && !p.encContentKey) || (u.encPrivateKey && !p.encPrivateKey)) throw new HttpError(400, "Reload the page and try again");
    await db.user.update({
      where: { id: u.id },
      data: { authHash: await hashAuth(p.authHash), kdfSalt: p.kdfSalt, kdfIterations: p.kdfIterations, encVaultKey: p.encVaultKey, ...(p.encContentKey ? { encContentKey: p.encContentKey } : {}),
        ...(p.encPrivateKey ? { encPrivateKey: p.encPrivateKey } : {}),
      },
    });
    // Sign out every other device; keep this session.
    await db.session.deleteMany({ where: { userId: u.id, NOT: { id: await currentSessionId() } } });
  }
  return json({ ok: true });
});
