import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { LOADER_SCRIPT } from "@/landing/loaderScript";
import { Feedback } from "@/ui/Feedback";
import "./globals.css";

const TITLE = "Chumps Motion Lab";
const DESCRIPTION =
  "Launch films in any style you can name. Directed motion graphics, kinetic typography, 2D and 3D, and sound designed around your story.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  title: { default: `${TITLE}: launch films in any style`, template: `%s, ${TITLE}` },
  description: DESCRIPTION,
  applicationName: TITLE,
  openGraph: { type: "website", siteName: TITLE, title: `${TITLE}: launch films in any style`, description: DESCRIPTION },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export const viewport: Viewport = {
  themeColor: "#e9f1fb",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The loader sets an attribute on <html> before React starts.
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preload" href="/fonts/geist.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      </head>
      <body>
        {/* Here and not in the page: a script only runs in the first HTML, never on a client-side visit. */}
        <script dangerouslySetInnerHTML={{ __html: LOADER_SCRIPT }} />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-3 focus:font-medium"
        >
          Skip to content
        </a>
        {children}
        <Feedback />
      </body>
    </html>
  );
}
