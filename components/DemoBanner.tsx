"use client";

import { useEffect, useState } from "react";
import { isDemo, leaveDemo } from "@/lib/demo";
import { withBase } from "@/lib/paths";

/** A strip across the top of every page while the demo is on, with the way back to your own data. */
export function DemoBanner() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(isDemo());
    document.documentElement.toggleAttribute("data-demo", isDemo());
  }, []);
  if (!on) return null;
  return (
    <div className="demo-banner" role="region" aria-label="Demo">
      <p>
        <strong>Demo</strong> <span>Sample workouts. Nothing here touches your log.</span>
      </p>
      <button
        type="button"
        onClick={() => {
          leaveDemo();
          // Home, to your own calendar (the demo's pages and ids mean nothing outside it).
          window.location.assign(withBase("/"));
        }}
      >
        Leave demo
      </button>
    </div>
  );
}
