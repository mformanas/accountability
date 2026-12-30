"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCurrentUser } from "@/lib/session";

// Dec 30 (his call): the manga Goal progress page is the dashboard at "/"; the old Home is gone.
const TABS = [
  { href: "/", label: "Dashboard", icon: "🎯" },
  { href: "/stats/", label: "Workout stats", icon: "📊" },
  { href: "/health/", label: "Apple Health", icon: "❤️" },
  { href: "/people/", label: "People", icon: "👋" },
];

/** The app's main tabs, on every page but sign-in. */
export function AppTabs() {
  const path = usePathname() || "/";
  const user = useCurrentUser();
  if (path.startsWith("/signin")) return null;
  const current = (href: string) => (href === "/" ? path === "/" || path.startsWith("/progress") : path.startsWith(href));
  return (
    // Only Home shows the name across the top; every other page opens with its back arrow and title at the top
    // left (his standing rule, Dec 28 and again Dec 29: "That should be the standard for all of this web app").
    <nav className="app-tabs" aria-label="Main" data-home={path === "/" || undefined}>
      <div className="app-tabs-row">
        {/* Shown only in the manga theme preview, where it takes the place of the tabs as the page's title. */}
        {user && <p className="app-tabs-name">{user.name}!</p>}
        <ul>
          {TABS.map((t) => (
            <li key={t.href}>
              <Link href={t.href} className="app-tab" aria-current={current(t.href) ? "page" : undefined}>
                <span className="app-tab-icon" aria-hidden="true">{t.icon}</span> {t.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
