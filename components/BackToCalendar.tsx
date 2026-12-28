"use client";

import Link from "next/link";

/**
 * Compact back link that sits on the same row as the page title.
 * Shows only an arrow; screen readers and voice control get "Back to home".
 */
export function BackToCalendar() {
  return (
    <Link href="/" className="back-icon" aria-label="Back to home">
      <span aria-hidden="true">←</span>
    </Link>
  );
}
