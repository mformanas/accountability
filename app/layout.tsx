import type { Metadata } from "next";
import { AppTabs } from "@/components/AppTabs";
import { DemoBanner } from "@/components/DemoBanner";
import { DataGeneration } from "@/lib/dataRefresh";
import { ThemePreview } from "@/components/ThemePreview";
import { MangaDefs } from "@/components/MangaDefs";
import { MangaMotion } from "@/components/MangaMotion";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import "./globals.css";
import "./theme-manga.css";
import "./demo-styles.css";

export const metadata: Metadata = {
  title: "Accountability",
  description: "Track your habits, log in seconds and cheer on friends.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Picks the look (current or manga preview) before the first paint. See lib/theme.ts. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        {/* The Sheet's script answers from these two hosts; opening the connections early saves a round trip. */}
        <link rel="preconnect" href="https://script.google.com" crossOrigin="" />
        <link rel="preconnect" href="https://script.googleusercontent.com" crossOrigin="" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800;900&family=Caveat:wght@500;700&family=Kalam:wght@400;700&family=Special+Elite&family=Alfa+Slab+One&family=Cormorant+Garamond:wght@500;600&family=Rozha+One&family=Rajdhani:wght@600;700&family=Mukta:wght@400;600;700;800&family=Orbitron:wght@600;800&family=Exo+2:wght@500;700&family=Teko:wght@500;600;700&family=Barlow+Condensed:wght@500;700&family=M+PLUS+Rounded+1c:wght@500;700;800&family=Zen+Maru+Gothic:wght@500;700&family=Dela+Gothic+One&family=Kosugi+Maru&display=swap"
        />
      </head>
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <ThemePreview />
        <MangaDefs />
        <MangaMotion />
        <DemoBanner />
        <AppTabs />
        <main id="main" tabIndex={-1}>
          {/* Refresh (in the tabs) draws the page again from scratch so it loads fresh data. */}
          <DataGeneration>{children}</DataGeneration>
        </main>
      </body>
    </html>
  );
}
