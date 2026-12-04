import "server-only";
import { cookies } from "next/headers";
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { db } from "./db";

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;

// "__Host-" makes browsers refuse the cookie unless it is Secure, host-only and path=/ — so no subdomain or
// plain-http page can set or overwrite it. Local dev runs over http, where the prefix isn't allowed.
export const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-pn_session" : "pn_session";
const SESSION_DAYS = 30;

function secret() {
  const s = process.env.APP_SECRET;
  if (!s || s === "change-me") throw new Error("APP_SECRET is not configured");
  return s;
}

const sha256 = (v: string) => createHash("sha256").update(v).digest("hex");

/** Server-side hash of the client's auth hash (defence in depth if the DB leaks). */
export async function hashAuth(clientHash: string) {
  const salt = randomBytes(16);
  const key = await scryptAsync(clientHash, salt, 64);
  return `${salt.toString("base64")}:${key.toString("base64")}`;
}

export async function verifyAuth(clientHash: string, stored: string) {
  const [saltB64, keyB64] = stored.split(":");
  const expected = Buffer.from(keyB64, "base64");
  const actual = await scryptAsync(clientHash, Buffer.from(saltB64, "base64"), 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** Deterministic fake salt so prelogin does not reveal which accounts exist. */
export function fakeSalt(identifier: string) {
  return createHmac("sha256", secret()).update("salt:" + identifier).digest().subarray(0, 16).toString("base64");
}

export async function createSession(userId: string, userAgent?: string | null) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 864e5);
  await db.session.create({
    data: { id: sha256(token), userId, expiresAt, userAgent: userAgent?.slice(0, 200) },
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { id: sha256(token) } });
  jar.delete(SESSION_COOKIE);
}

export async function getUser() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({ where: { id: sha256(token) }, include: { user: true } });
  if (!session) return null;
  if (session.expiresAt < new Date()) {
    await db.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  return session.user;
}

export async function currentSessionId() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? sha256(token) : "";
}
