import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, changeFrequency: "weekly", priority: 1, alternates: { languages: { vi: `${SITE_URL}/vi` } } },
    { url: `${SITE_URL}/vi`, changeFrequency: "weekly", priority: 1, alternates: { languages: { en: `${SITE_URL}/` } } },
    { url: `${SITE_URL}/login`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/security`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/download`, changeFrequency: "monthly", priority: 0.7, alternates: { languages: { vi: `${SITE_URL}/vi/download` } } },
    { url: `${SITE_URL}/vi/download`, changeFrequency: "monthly", priority: 0.7, alternates: { languages: { en: `${SITE_URL}/download` } } },
    { url: `${SITE_URL}/tour`, changeFrequency: "monthly", priority: 0.7, alternates: { languages: { vi: `${SITE_URL}/vi/tour` } } },
    { url: `${SITE_URL}/vi/tour`, changeFrequency: "monthly", priority: 0.7, alternates: { languages: { en: `${SITE_URL}/tour` } } },
  ];
}
