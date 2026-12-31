"use client";

import { useEffect, useState } from "react";
import { isDemo, isEmptyDemo, leaveDemo } from "@/lib/demo";
import { withBase } from "@/lib/paths";
import { applyDemoStyle } from "@/lib/demoStyle";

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
    if (isDemo()) applyDemoStyle();
  }, []);
  if (!on) return null;
  return (
    <>
    {/* The ink filter the Woodblock look uses on every page's art and charts. */}
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <filter id="inkRough" x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="4" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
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
    </>
  );
}
