import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // YouTube thumbnails load straight from YouTube; every other thumbnail comes through /api/media/:id/thumb.
  // Link favicons load straight from each link's own https site (components/link-meta.tsx directFavicon), so
  // Stash's server never learns which sites you save — that needs any https origin here.
  "img-src 'self' data: blob: https:",
  "font-src 'self'",
  "connect-src 'self'",
  // Excalidraw subsets fonts / renders exports in workers
  "worker-src 'self' blob:",
  // Watch later plays videos with each platform's own embedded player
  "frame-src https://www.youtube-nocookie.com https://www.tiktok.com https://www.facebook.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    // Pages are client components that load their own data, so a page the router already fetched can be shown
    // again straight from its cache instead of waiting for the server (the shell's username is the only server data).
    staleTimes: { dynamic: 300, static: 300 },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=(), interest-cohort=()" },
          // Other sites' windows can't reach into Stash (and Stash can't be scripted from a popup opener).
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
          ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]),
        ],
      },
    ];
  },
};

export default nextConfig;
