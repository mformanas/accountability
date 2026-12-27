"use client";

import { useEffect, useState } from "react";
import { isDemo, isEmptyDemo, leaveDemo } from "@/lib/demo";
import { withBase } from "@/lib/paths";

/**
 * A strip across the top of every page while the demo is on, with the way back to your own data and a switch
 * between the sample data and an empty demo (each switch starts that demo afresh).
 */
export function DemoBanner() {
  const [on, setOn] = useState(false);
  const [empty, setEmpty] = useState(false);
  useEffect(() => {
    setOn(isDemo());
    setEmpty(isEmptyDemo());
    document.documentElement.toggleAttribute("data-demo", isDemo());
  }, []);
  if (!on) return null;
  return (
    <div className="demo-banner" role="region" aria-label="Demo">
      <p>
        <strong>Demo</strong>{" "}
        <span>{empty ? "Empty, to try things from scratch." : "Sample workouts."} Nothing here touches your log.</span>
      </p>
      <div className="demo-banner-actions">
        <button
          type="button"
          onClick={() => {
            // Home, in the other kind of demo, started afresh.
            window.location.assign(withBase(empty ? "/?demo=1" : "/?demo=empty"));
          }}
        >
          {empty ? "Load sample data" : "Empty the demo"}
        </button>
        <button
          type="button"
          onClick={() => {
            leaveDemo();
            // Home, to your own data (the demo's pages and ids mean nothing outside it).
            window.location.assign(withBase("/"));
          }}
        >
          Leave demo
        </button>
      </div>
    </div>
  );
}
