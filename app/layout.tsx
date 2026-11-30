import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUser } from "@/lib/session";
import { SignOutButton } from "@/components/AuthButtons";
import "./globals.css";

export const metadata: Metadata = {
  title: "Accountability",
  description: "A daily checklist and calendar to keep yourself on track.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  return (
    <html lang="en">
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <header className="site-header">
          <Link href="/" className="brand">
            Accountability
          </Link>
          {user && (
            <nav aria-label="Main">
              <ul>
                <li>
                  <Link href="/">Calendar</Link>
                </li>
                <li>
                  <Link href="/categories">Categories</Link>
                </li>
                <li>
                  <span className="who">{user.name}</span>
                </li>
                <li>
                  <SignOutButton />
                </li>
              </ul>
            </nav>
          )}
        </header>
        <main id="main" tabIndex={-1}>
          {children}
        </main>
      </body>
    </html>
  );
}
