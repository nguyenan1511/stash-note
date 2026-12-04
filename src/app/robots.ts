import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Only the sign-in page is public; everything else is a signed-in user's private data.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: ["/$", "/vi", "/login"], disallow: ["/api/", "/projects", "/vault", "/tasks", "/commands", "/watch", "/settings", "/shared"] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
