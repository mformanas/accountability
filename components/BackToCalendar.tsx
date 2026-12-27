"use client";

import Link from "next/link";
import { useDemo } from "@/lib/useDemo";

/**
 * Compact back link that sits on the same row as the page title.
 * Shows only an arrow; screen readers and voice control get "Back to calendar".
 */
export function BackToCalendar() {
  // The demo has no calendar: its home page is the goals dashboard.
  const demo = useDemo();
  return (
    <Link href="/" className="back-icon" aria-label={demo ? "Back to home" : "Back to calendar"}>
      <span aria-hidden="true">←</span>
    </Link>
  );
}
