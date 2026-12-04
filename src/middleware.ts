import { NextResponse, type NextRequest } from "next/server";
import { SITE_HOST } from "@/lib/site";

// Old address of the production site; it moves to stashnote.space.
// www ↔ bare domain is left to the domain settings in Vercel: redirecting it here as well could loop with them.
const OLD_HOSTS = new Set(["stash-notes.vercel.app"]);

export function middleware(req: NextRequest) {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "";

  // One address for people and search engines. Preview deployments keep their own URLs.
  if (OLD_HOSTS.has(host) && (req.method === "GET" || req.method === "HEAD")) {
    const url = new URL(req.nextUrl.pathname + req.nextUrl.search, `https://${SITE_HOST}`);
    return NextResponse.redirect(url, 308);
  }

  // CSRF defence: state-changing API calls must come from our own origin.
  if (req.nextUrl.pathname.startsWith("/api/") && req.method !== "GET" && req.method !== "HEAD") {
    const origin = req.headers.get("origin");
    if (!origin || new URL(origin).host !== host) {
      return NextResponse.json({ error: "Bad origin" }, { status: 403 });
    }
  }

  const res = NextResponse.next();
  // API responses are private data — keep them out of search results.
  if (req.nextUrl.pathname.startsWith("/api/")) res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export const config = {
  // Everything except Next's static files and the files that must stay reachable on any host.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|favicon.svg|icon.svg|icon-|apple-touch-icon|manifest.webmanifest|excalidraw-assets).*)"],
};
