import type { Metadata } from "next";
import { DemoBanner } from "@/components/DemoBanner";
import { FirstPaint } from "@/components/FirstPaint";
import { GuidedTour } from "@/components/GuidedTour";
import { MangaDefs } from "@/components/MangaDefs";
import { MangaMotion } from "@/components/MangaMotion";
import { FIRST_PAINT_CSS } from "@/lib/firstPaint";
import { THEME_BOOT_SCRIPT } from "@/lib/theme";
import { STALE_FILES_SCRIPT } from "@/lib/staleFiles";
import { BASE_PATH } from "@/lib/paths";
import { TEST_LINK_SCRIPT } from "@/lib/demo";
import { IS_TEST } from "@/lib/site";
import "./globals.css";
import "./theme-manga.css";
import "./design-tokens.css";
import "./demo-styles.css";

export const metadata: Metadata = {
  title: "Accountability",
  description: "Track your habits, log in seconds and cheer on friends.",
};

// Jan 2 (his call): the real app has no demo. An old ?demo= address goes to the same page on the test site, and a
// test-site mark left in this tab is dropped.
const OLD_DEMO_SCRIPT = `(function(){try{var q=new URLSearchParams(location.search).get("demo");if(q&&q!=="0")location.replace(${JSON.stringify(BASE_PATH + "/test")}+location.pathname.slice(${BASE_PATH.length})+location.search+location.hash);else sessionStorage.removeItem("accountability:demo")}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: IS_TEST ? TEST_LINK_SCRIPT : OLD_DEMO_SCRIPT }} />
        {/* Jan 2 (his call): the app looks the same in light and dark mode. "only" also stops browsers that darken pages. */}
        <meta name="color-scheme" content="only light" />
        {/* Sets the design system before the first paint. See lib/theme.ts. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        {/* The waiting sign, drawn before the style files are in. See lib/firstPaint.ts. */}
        <style dangerouslySetInnerHTML={{ __html: FIRST_PAINT_CSS }} />
        {/* A page kept by the browser from before an update gets a fresh copy instead of showing the bare base look. */}
        <script dangerouslySetInnerHTML={{ __html: STALE_FILES_SCRIPT }} />
        {/* The Sheet's script answers from these two hosts; opening the connections early saves a round trip. */}
        <link rel="preconnect" href="https://script.google.com" crossOrigin="" />
        <link rel="preconnect" href="https://script.googleusercontent.com" crossOrigin="" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
      </head>
      <body>
        <FirstPaint />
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
