"use client";

import Link from "next/link";
import { SignOutButton } from "@/components/AuthButtons";
import { useCurrentUser } from "@/lib/session";

export function SiteHeader() {
  const user = useCurrentUser();
  return (
    <header className="site-header">
      <Link href="/" className="brand">
        <span className="brand-mark" aria-hidden="true">
          🌈
        </span>
        Accountability
      </Link>
      {user && (
        <nav aria-label="Main">
          <ul>
            <li>
              <Link href="/">Calendar</Link>
            </li>
            <li>
              <Link href="/categories/">Categories</Link>
            </li>
            <li>
              <span className="who">
                <span className="wave" aria-hidden="true">👋</span>
                {user.name}
              </span>
            </li>
            <li>
              <SignOutButton />
            </li>
          </ul>
        </nav>
      )}
    </header>
  );
}
