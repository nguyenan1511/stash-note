import "server-only";
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import type { ZodType } from "zod";
import { getUser } from "./auth";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });

export async function requireUser() {
  const user = await getUser();
  if (!user) throw new HttpError(401, "Not signed in");
  return user;
}

export async function parse<T>(req: Request, schema: ZodType<T>): Promise<T> {
  const body = await req.json().catch(() => null);
  const result = schema.safeParse(body);
  if (!result.success) throw new HttpError(400, result.error.issues[0]?.message ?? "Invalid input");
  return result.data;
}

export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || "local";
}

/** Wrap a route handler: converts HttpError to JSON responses. */
export function handler<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: "Something went wrong" }, 500);
    }
  };
}

export async function checkProject(userId: string, projectId?: string | null) {
  const { db } = await import("./db");
  if (projectId && !(await db.project.findFirst({ where: { id: projectId, userId } })))
    throw new HttpError(400, "Project not found");
}
