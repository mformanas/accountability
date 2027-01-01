"use client";

import { useEffect, useState } from "react";
import { forgetNewPerson, isDemo, isEmptyDemo, isNewDemo, leaveDemo } from "@/lib/demo";
import { withBase } from "@/lib/paths";
import { applyDemoStyle } from "@/lib/demoStyle";

/**
 * The look's shared drawing parts (ink filters) on every page, and, while the demo is on, a strip with the way back
 * to your own data and a switch between the sample data and an empty demo (each switch starts that demo afresh).
 */
export function DemoBanner() {
  const [on, setOn] = useState(false);
  const [empty, setEmpty] = useState(false);
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    setOn(isDemo());
    setEmpty(isEmptyDemo());
    setFresh(isNewDemo());
    // Jan 1 (his words): "make sure the new design on demo is the main design", "not the old comic style". The
    // Poster and Woodblock looks hang on :root[data-demo] and :root[data-dtheme], so every page gets them, demo or not.
    document.documentElement.setAttribute("data-demo", "");
    applyDemoStyle();
  }, []);
  return (
    <>
    {/* The ink filter the Woodblock look uses on every page's art and charts. */}
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <filter id="inkRough" x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="4" xChannelSelector="R" yChannelSelector="G" />
      </filter>
      {/* Dec 31 (his calls): one line style for the figures in the dashboard banners (the Cardio ninja, the Strength
          lifter, the Daily goals tick): a thin, soft white edge round the whole figure (Dec 31: "too much of white, reduce it to minimum"), or the paper colour in Woodblock. */}
      <filter id="whiteEdge" x="-10%" y="-10%" width="120%" height="120%">
        <feMorphology in="SourceAlpha" operator="dilate" radius="2" result="d" />
        <feFlood floodColor="#ffffff" floodOpacity="0.7" />
        <feComposite in2="d" operator="in" />
        <feMerge>
          <feMergeNode />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      {/* Woodblock (Dec 31, his call): "a very fine white outline" on the Cardio, Strength and Daily goals figures: a
          crisp pure white hairline, thinner than Poster's edge. */}
      <filter id="paperEdge" x="-10%" y="-10%" width="120%" height="120%">
        <feMorphology in="SourceAlpha" operator="dilate" radius="1.3" result="d" />
        <feFlood floodColor="#ffffff" floodOpacity="1" />
        <feComposite in2="d" operator="in" />
        <feMerge>
          <feMergeNode />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
      {/* Woodblock: dry-brush streaks for vertical chart bars, so they match the brush-stroke horizontal bars. */}
      <mask id="brushV" maskContentUnits="objectBoundingBox">
        <path fill="white" d="M0.12 0.02C0.4 0 0.7 0.01 0.9 0.03C0.97 0.3 0.99 0.7 0.95 0.99C0.6 1 0.35 1 0.06 0.98C0.01 0.7 0.03 0.3 0.12 0.02Z" />
        <g stroke="black" strokeLinecap="round" strokeWidth="0.035">
          <path d="M0.3 0.15V0.6M0.55 0.3V0.85M0.75 0.1V0.45M0.42 0.7V0.95M0.82 0.6V0.9M0.2 0.5V0.8" />
        </g>
      </mask>
    </svg>
    {on && (
    <div className="demo-banner" role="region" aria-label="Demo">
      <p>
        <strong>Demo</strong>{" "}
        <span>{fresh ? "As someone new." : empty ? "Empty, to try things from scratch." : "Sample workouts."} Nothing here touches your log.</span>
      </p>
      <div className="demo-banner-actions">
        {/* Jan 1: walk through the app as someone who has never used it. The sample data waits as it was; a walk left
            midway carries on, and Start over begins again. */}
        <button
          type="button"
          onClick={() => {
            if (fresh) forgetNewPerson();
            window.location.assign(withBase("/?demo=new"));
          }}
        >
          {fresh ? "Start over" : "New person"}
        </button>
        <button
          type="button"
          onClick={() => {
            if (fresh) {
              window.location.assign(withBase(empty ? "/?demo=empty" : "/?demo=1"));
              return;
            }
            // Home, in the other kind of demo, started afresh.
            window.location.assign(withBase(empty ? "/?demo=1" : "/?demo=empty"));
          }}
        >
          {/* Dec 31 (his call): emptied, the box offers a refill with the whole year of sample data. */}
          {fresh ? "Sample data" : empty ? "Refill the demo" : "Empty the demo"}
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
    )}
    </>
  );
}
