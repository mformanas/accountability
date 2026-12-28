import type { Metadata } from "next";
import { AppTabs } from "@/components/AppTabs";
import { DemoBanner } from "@/components/DemoBanner";
import "./globals.css";

export const metadata: Metadata = {
  title: "Accountability",
  description: "Track your habits, log in seconds and cheer on friends.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* The Sheet's script answers from these two hosts; opening the connections early saves a round trip. */}
        <link rel="preconnect" href="https://script.google.com" crossOrigin="" />
        <link rel="preconnect" href="https://script.googleusercontent.com" crossOrigin="" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800;900&display=swap"
        />
      </head>
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <DemoBanner />
        <AppTabs />
        <main id="main" tabIndex={-1}>
          {children}
        </main>
      </body>
    </html>
  );
}
