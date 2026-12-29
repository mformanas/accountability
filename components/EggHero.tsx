"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Dec 29 (his call): the Nutrients page banner's own art. A whole egg sits there; each tap or click on the banner
 * cracks it a little more (three stages), the next tap breaks it open (the cap flies off and the yolk spills), and
 * a moment later a fresh egg drops in and it starts again. Comic ink, the habit's yellow for the yolk and glow.
 * Decoration only: the banner is aria-hidden and the numbers stay in the page as text.
 */

const INK = "#111114";
const PAPER = "#f3f3f6";

const SHELL = "M200,30 C262,34 292,120 292,178 C292,240 252,280 200,280 C148,280 108,240 108,178 C108,120 138,26 200,30 Z";
const SEAM = "L128,138 L144,156 L162,134 L180,156 L200,132 L220,156 L238,134 L256,156 L272,136 L290,150";
const BOTTOM = `M110,150 ${SEAM} C292,165 292,172 292,178 C292,240 252,280 200,280 C148,280 108,240 108,178 C108,170 108,160 110,150 Z`;
const CAP = `M110,150 ${SEAM} C288,110 266,32 200,30 C136,32 112,110 110,150 Z`;
const SHADE = "M232,272 C272,256 292,222 292,178 C292,130 280,88 256,58 C276,120 276,214 232,272 Z";

/** The cracks, added stage by stage. */
const CRACKS = [
  ["M232,58 L242,76 L232,88 L246,104"],
  ["M246,104 L238,120 L254,132", "M232,88 L218,96 L222,112"],
  ["M254,132 L270,140 L288,150", "M222,112 L204,126 L190,122 L176,140 L160,134 L146,152 L128,140 L110,150"],
];

export function EggHero() {
  const ref = useRef<SVGSVGElement | null>(null);
  const [stage, setStage] = useState(0); // 0 whole, 1-3 cracking, 4 open
  const [taps, setTaps] = useState(0); // re-keys the shake
  const [round, setRound] = useState(0); // re-keys the new egg's drop

  useEffect(() => {
    const panel = ref.current?.parentElement;
    if (!panel) return;
    const tap = () => {
      setTaps((t) => t + 1);
      setStage((s) => {
        if (s >= 4) {
          setRound((r) => r + 1);
          return 0;
        }
        return s + 1;
      });
    };
    panel.addEventListener("click", tap);
    return () => panel.removeEventListener("click", tap);
  }, []);

  // Once it is open, a fresh egg drops in after a moment.
  useEffect(() => {
    if (stage !== 4) return;
    const t = window.setTimeout(() => {
      setStage(0);
      setRound((r) => r + 1);
    }, 1600);
    return () => window.clearTimeout(t);
  }, [stage]);

  const open = stage === 4;
  return (
    <svg ref={ref} className="egg-hero" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="egg-hero-glow" cx="0.5" cy="0.55" r="0.5">
          <stop offset="0" stopColor="var(--tc)" stopOpacity="0.55" />
          <stop offset="1" stopColor="var(--tc)" stopOpacity="0" />
        </radialGradient>
        <pattern id="egg-hero-tone" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
          <circle cx="3.5" cy="3.5" r="1.9" fill={INK} />
        </pattern>
      </defs>
      <ellipse cx="200" cy="170" rx="190" ry="140" fill="url(#egg-hero-glow)" />
      <ellipse cx="200" cy="288" rx="96" ry="9" fill={INK} opacity="0.35" />
      {!open ? (
        <g key={`egg-${round}`} className={round > 0 ? "egg-new" : undefined}>
          <g key={`shake-${taps}`} className={taps > 0 ? "egg-shake" : undefined}>
            <path d={SHELL} fill={PAPER} stroke={INK} strokeWidth="6" strokeLinejoin="round" />
            <path d={SHADE} fill="url(#egg-hero-tone)" />
            <path d="M146,84 C156,66 170,54 186,48" fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
            {CRACKS.slice(0, stage).flat().map((d) => (
              <path key={d} className="egg-crack" d={d} fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
            ))}
            {stage > 0 &&
              Array.from({ length: stage * 2 }, (_, i) => (
                <path key={i} className="egg-chip" d="M0,-5 L6,-1 L2,6 L-5,3 Z" fill={PAPER} stroke={INK} strokeWidth="1.8" transform={`translate(${250 + ((i * 37) % 70)},${60 + ((i * 23) % 70)}) rotate(${i * 40})`} />
              ))}
          </g>
        </g>
      ) : (
        <g key={`open-${round}`}>
          <path d={BOTTOM} fill={PAPER} stroke={INK} strokeWidth="6" strokeLinejoin="round" />
          <path d="M232,272 C272,256 292,222 292,178 C292,168 291,160 290,150 C280,214 266,246 232,272 Z" fill="url(#egg-hero-tone)" />
          <ellipse className="egg-yolk" cx="200" cy="150" rx="64" ry="16" fill="var(--tc)" stroke={INK} strokeWidth="4" />
          <path className="egg-drip" d="M168,154 C164,180 174,196 166,226 C162,240 180,244 182,226 C186,200 186,178 184,156 Z M226,156 C230,176 240,184 236,206 C234,220 250,220 250,206 C250,186 244,170 242,156 Z" fill="var(--tc)" stroke={INK} strokeWidth="3" />
          <g className="egg-cap-fly">
            <path d={CAP} fill={PAPER} stroke={INK} strokeWidth="6" strokeLinejoin="round" />
            <path d="M146,84 C156,66 170,54 186,48" fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
          </g>
          <text className="egg-pow" x="300" y="64" textAnchor="middle" fontFamily="var(--font-display)" fontSize="46" fill="var(--tc)" stroke={INK} strokeWidth="2.5" transform="rotate(-10 300 64)">
            CRACK!
          </text>
        </g>
      )}
    </svg>
  );
}
