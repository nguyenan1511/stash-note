import { PREFS_SCRIPT } from "@/lib/ui-prefs";
import { EXCALIDRAW_BOOT_SCRIPT } from "@/lib/excalidraw-boot";
import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Sriracha } from "next/font/google";
import { Providers } from "@/components/providers";
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, SITE_URL } from "@/lib/site";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin", "latin-ext", "vietnamese"] });
// Sketch-mode handwriting: slanted marker hand, closest open font to the reference sketchnote, with Vietnamese.
// Code font: same advance width in regular/bold/italic, so VS Code-style token styles never shift the live editor.
const mono = JetBrains_Mono({ variable: "--font-jetbrains", style: ["normal", "italic"], subsets: ["latin", "latin-ext", "vietnamese"] });
const hand = Sriracha({ variable: "--font-sketch", weight: "400", subsets: ["latin", "latin-ext", "vietnamese"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: `%s · ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: ["project notes", "note app", "password vault", "link manager", "watch later", "developer notes", "snippets", "Stash"],
  alternates: { canonical: "/" },
  openGraph: { type: "website", url: SITE_URL, siteName: SITE_NAME, title: SITE_TITLE, description: SITE_DESCRIPTION, locale: "en_US" },
  twitter: { card: "summary_large_image", title: SITE_TITLE, description: SITE_DESCRIPTION },
  formatDetection: { telephone: false, email: false, address: false },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Stash", statusBarStyle: "black-translucent" },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/favicon.svg", type: "image/svg+xml" },
    ],
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Applies the saved/system theme before paint to avoid a flash.
const themeScript = `try{var t=localStorage.getItem('theme'),c=document.documentElement.classList;if(t==='warm')c.add('warm');else if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))c.add('dark')}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: PREFS_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: EXCALIDRAW_BOOT_SCRIPT }} />
      </head>
      <body className={`${inter.variable} ${mono.variable} ${hand.variable} font-sans antialiased`}>
        {/* Shared filter that makes strokes look hand-drawn (DESIGN.md §3) */}
        <svg width="0" height="0" className="absolute" aria-hidden>
          <filter id="sketchy">
            <feTurbulence type="fractalNoise" baseFrequency="0.025" numOctaves="3" seed="7" />
            <feDisplacementMap in="SourceGraphic" scale="3.5" />
          </filter>
        </svg>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
