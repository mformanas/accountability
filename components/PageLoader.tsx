"use client";

import { useLayoutEffect } from "react";
import { keepInStep } from "@/lib/firstPaint";

/**
 * A page that isn't ready yet. Jan 1: detail pages showed one loading animation after the other, in two places. The app
 * has one now (components/FirstPaint.tsx), always in the same spot: this keeps it up and holds the page's place.
 * Parts inside a page that is already showing still use InkLoader.
 */
export function PageLoader({ label = "Loading" }: { label?: string }) {
  useLayoutEffect(keepInStep, []);
  return (
    <div className="page-loading" role="status">
      <span className="visually-hidden">{label}</span>
    </div>
  );
}
