import type { Metadata } from "next";
import { DemoBanner } from "@/components/DemoBanner";
import { GuidedTour } from "@/components/GuidedTour";
import { MangaDefs } from "@/components/MangaDefs";
import { MangaMotion } from "@/components/MangaMotion";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import { STALE_FILES_SCRIPT } from "@/lib/staleFiles";
import "./globals.css";
import "./theme-manga.css";
import "./design-tokens.css";
import "./demo-styles.css";

export const metadata: Metadata = {
  title: "Accountability",
  description: "Track your habits, log in seconds and cheer on friends.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Sets the comic look and the colour scheme before the first paint. See lib/theme.ts. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        {/* A page kept by the browser from before an update gets a fresh copy instead of showing the bare base look. */}
        <script dangerouslySetInnerHTML={{ __html: STALE_FILES_SCRIPT }} />
        {/* The Sheet's script answers from these two hosts; opening the connections early saves a round trip. */}
        <link rel="preconnect" href="https://script.google.com" crossOrigin="" />
        <link rel="preconnect" href="https://script.googleusercontent.com" crossOrigin="" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800;900&family=Rajdhani:wght@600;700&family=Orbitron:wght@600;800&family=Exo+2:wght@500;700&display=swap"
        />
      </head>
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <MangaDefs />
        <MangaMotion />
        <DemoBanner />
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        <GuidedTour />
      </body>
    </html>
  );
}
