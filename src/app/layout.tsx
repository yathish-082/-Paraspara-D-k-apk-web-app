import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppProviders } from "@/components/app-providers";

export const metadata: Metadata = {
  title: {
    default: "Paraspara Dīkṣā — study smarter, not longer",
    template: "%s · Paraspara Dīkṣā",
  },
  description:
    "Turn any PDF, note, link or lecture into summaries, flashcards and mock tests. An adaptive planner for UPSC, State PSC, SSC, RRB, NDA and CDS — built for Indian aspirants on a phone and a slow connection.",
  applicationName: "Paraspara Dīkṣā",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Paraspara Dīkṣā" },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/icon-192.png",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7fb" },
    { media: "(prefers-color-scheme: dark)", color: "#090d1a" },
  ],
};

const bootScript = `(function(){try{var p=JSON.parse(localStorage.getItem('studyai:prefs')||'{}');var t=p.theme||'system';if(t==='system'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}var r=document.documentElement;r.dataset.theme=t;r.dataset.fontsize=p.fontSize||'md';if(p.reducedMotion)r.dataset.motion='reduced';if(p.lowData)r.dataset.data='low';}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>
        <a href="#main" className="sr-only-focusable">
          Skip to content
        </a>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
