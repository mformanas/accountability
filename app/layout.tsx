import type { Metadata } from "next";
import Link from "next/link";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { SignOutButton } from "@/components/AuthButtons";
import "./globals.css";

export const metadata: Metadata = {
  title: "Accountability",
  description: "A daily checklist and calendar to keep yourself on track.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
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
          {session?.user && (
            <nav aria-label="Main">
              <ul>
                <li>
                  <Link href="/">Calendar</Link>
                </li>
                <li>
                  <Link href="/categories">Categories</Link>
                </li>
                <li>
                  <span className="who">{session.user.name ?? session.user.email}</span>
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
