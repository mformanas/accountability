"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DataRefresh } from "./DataRefresh";
import { useCurrentUser } from "@/lib/session";

const TABS = [
  { href: "/", label: "Home", icon: "🏠" },
  { href: "/stats/", label: "Workout stats", icon: "📊" },
  { href: "/health/", label: "Apple Health", icon: "❤️" },
  { href: "/people/", label: "People", icon: "👋" },
];

/** The app's main tabs, on every page but sign-in. */
export function AppTabs() {
  const path = usePathname() || "/";
  const user = useCurrentUser();
  if (path.startsWith("/signin")) return null;
  const current = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <nav className="app-tabs" aria-label="Main">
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
        <DataRefresh />
      </div>
    </nav>
  );
}
