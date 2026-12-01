"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useCurrentUser } from "@/lib/session";
import { syncDefaultTab } from "@/lib/workoutTab";

/** Shows its content only once someone has typed a name in this browser; otherwise goes to the name page. */
export function RequireUser({ children }: { children: React.ReactNode }) {
  const user = useCurrentUser();
  const router = useRouter();
  useEffect(() => {
    if (user === null) router.replace("/signin/");
  }, [user, router]);
  // Fetch saved settings when the app opens, so the Workout page opens on this person's tab on any device.
  // Waits a moment so the page's own data loads first (the Workout page asks for it right away itself).
  useEffect(() => {
    if (!user) return;
    const t = window.setTimeout(() => void syncDefaultTab(), 2000);
    return () => window.clearTimeout(t);
  }, [user]);
  if (!user) return <p role="status">Loading…</p>;
  return <>{children}</>;
}

/** On the name page: someone already in goes straight to the calendar. */
export function SkipIfSignedIn() {
  const user = useCurrentUser();
  const router = useRouter();
  useEffect(() => {
    if (user) router.replace("/");
  }, [user, router]);
  return null;
}
