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
/* Dec 31 (his call): "make the egg color a little more whitish. And when it breaks, the yolk should be yellow."
   A warm off-white shell (speckles and shading kept) and a clear yellow yolk, in every banner. */
const SHELL_WHITE = "#fdfbf4";
const YOLK = "#ffc21a";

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
  const [veg, setVeg] = useState<Veg[]>([]);
  const [hover, setHover] = useState(false);
  const nextId = useRef(0);
  const throwVeggies = (x: number, y: number) => {
    const n = 5;
    const seed = Math.floor(Math.random() * VEG_KINDS.length);
    const fresh: Veg[] = Array.from({ length: n }, (_, i) => {
      const side = (i - (n - 1) / 2) / ((n - 1) / 2); // -1 .. 1
      return {
        id: nextId.current++,
        x,
        y,
        kind: VEG_KINDS[(seed + i) % VEG_KINDS.length],
        dx: Math.round(side * 70 + (Math.random() - 0.5) * 50),
        // They never fly past the banner's top edge, where they would be cut off.
        up: -Math.round(Math.min(60 + Math.random() * 70, Math.max(10, y - 24))),
        down: Math.round(70 + Math.random() * 70),
        rot: Math.round((Math.random() - 0.5) * 540),
      };
    });
    setVeg((v) => [...v.slice(-30), ...fresh]);
    const ids = new Set(fresh.map((f) => f.id));
    window.setTimeout(() => setVeg((v) => v.filter((f) => !ids.has(f.id))), 1300);
  };

  useEffect(() => {
    const panel = ref.current?.parentElement;
    if (!panel) return;
    const tap = (e: MouseEvent) => {
      // A tap on the egg cracks it; a tap anywhere else on the banner throws a few veggies from that spot.
      const box = ref.current?.getBoundingClientRect();
      const onEgg =
        !!box &&
        e.clientX >= box.left + box.width * 0.25 &&
        e.clientX <= box.right - box.width * 0.25 &&
        e.clientY >= box.top + box.height * 0.08 &&
        e.clientY <= box.bottom - box.height * 0.04;
      if (!onEgg) {
        const pb = panel.getBoundingClientRect();
        throwVeggies(e.clientX - pb.left, e.clientY - pb.top);
        return;
      }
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
    // Dec 31 (his call): "On the dashboard, when I hover on the egg, it should glow a little and spin faster." A mouse
    // only (a touch has no hover, so nothing can stay lit after a tap), and only on the dashboard's egg.
    const dash = !!ref.current?.closest("[data-score]");
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const box = ref.current?.getBoundingClientRect();
      const on =
        !!box &&
        e.clientX >= box.left + box.width * 0.25 &&
        e.clientX <= box.right - box.width * 0.25 &&
        e.clientY >= box.top + box.height * 0.08 &&
        e.clientY <= box.bottom - box.height * 0.04;
      setHover(on);
    };
    const leave = () => setHover(false);
    if (dash) {
      panel.addEventListener("pointermove", move);
      panel.addEventListener("pointerleave", leave);
    }
    return () => {
      panel.removeEventListener("click", tap);
      panel.removeEventListener("pointermove", move);
      panel.removeEventListener("pointerleave", leave);
    };
  }, []);
  // Faster while hovered, changed on the running turn itself so the speckles never jump.
  useEffect(() => {
    ref.current?.querySelectorAll(".egg-spin").forEach((el) =>
      el.getAnimations().forEach((a) => {
        if (typeof a.updatePlaybackRate === "function") a.updatePlaybackRate(hover ? 3 : 1);
        else a.playbackRate = hover ? 3 : 1;
      }),
    );
  }, [hover, stage, round]);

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
    <>
    <div className="veg-layer" aria-hidden="true">
      {veg.map((v) => (
        <span
          key={v.id}
          className="veg"
          style={{ left: v.x, top: v.y, ["--dx" as string]: `${v.dx}px`, ["--up" as string]: `${v.up}px`, ["--down" as string]: `${v.down}px`, ["--rot" as string]: `${v.rot}deg` }}
        >
          <VegArt kind={v.kind} />
        </span>
      ))}
    </div>
    <svg ref={ref} className="egg-hero" data-hover={hover || undefined} viewBox="0 0 400 300" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="egg-hero-glow" cx="0.5" cy="0.55" r="0.5">
          <stop offset="0" stopColor="var(--tc)" stopOpacity="0.55" />
          <stop offset="1" stopColor="var(--tc)" stopOpacity="0" />
        </radialGradient>
        {/* Dec 31 (his call): "I want egg to rotate on its vertical axis." The outline holds still and its speckles
            travel across it, wrapping round, like a globe turning on a stand. */}
        <clipPath id="egg-hero-clip">
          <path d={SHELL} />
        </clipPath>
        <pattern id="egg-hero-speck" width="184" height="90" patternUnits="userSpaceOnUse" x="108" y="0">
          {SPECKS.map(([x, y, r], i) => (
            <ellipse key={i} cx={x} cy={y} rx={r * 1.7} ry={r * 1.35} fill={INK} opacity="0.85" />
          ))}
        </pattern>
        <radialGradient id="egg-hero-round" cx="0.42" cy="0.45" r="0.62">
          <stop offset="0.7" stopColor={SHELL_WHITE} stopOpacity="0" />
          <stop offset="1" stopColor={SHELL_WHITE} stopOpacity="0.95" />
        </radialGradient>
        <pattern id="egg-hero-tone" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
          <circle cx="3.5" cy="3.5" r="1.9" fill={INK} />
        </pattern>
      </defs>
      <ellipse cx="200" cy="170" rx="190" ry="140" fill="url(#egg-hero-glow)" />
      <ellipse cx="200" cy="288" rx="96" ry="9" fill={INK} opacity="0.35" />
      {!open ? (
        <g key={`egg-${round}`} className={`egg-body${round > 0 ? " egg-new" : ""}`}>
          <g key={`shake-${taps}`} className={taps > 0 ? "egg-shake" : undefined}>
            <path d={SHELL} fill={SHELL_WHITE} />
            <g clipPath="url(#egg-hero-clip)">
              <g className="egg-spin">
                <rect x="108" y="30" width="368" height="250" fill="url(#egg-hero-speck)" />
              </g>
              {/* The edges fade the speckles, so they seem to turn away round the curve. */}
              <path d={SHELL} fill="url(#egg-hero-round)" />
            </g>
            <path d={SHELL} fill="none" stroke={INK} strokeWidth="6" strokeLinejoin="round" />
            <path d={SHADE} fill="url(#egg-hero-tone)" />
            <path d="M146,84 C156,66 170,54 186,48" fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
            {CRACKS.slice(0, stage).flat().map((d) => (
              <path key={d} className="egg-crack" d={d} fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
            ))}
            {stage > 0 &&
              Array.from({ length: stage * 2 }, (_, i) => (
                <path key={i} className="egg-chip" d="M0,-5 L6,-1 L2,6 L-5,3 Z" fill={SHELL_WHITE} stroke={INK} strokeWidth="1.8" transform={`translate(${250 + ((i * 37) % 70)},${60 + ((i * 23) % 70)}) rotate(${i * 40})`} />
              ))}
          </g>
        </g>
      ) : (
        <g key={`open-${round}`}>
          <path d={BOTTOM} fill={SHELL_WHITE} stroke={INK} strokeWidth="6" strokeLinejoin="round" />
          <path d="M232,272 C272,256 292,222 292,178 C292,168 291,160 290,150 C280,214 266,246 232,272 Z" fill="url(#egg-hero-tone)" />
          {/* The egg white round the yolk, then the yolk itself. */}
          <ellipse className="egg-yolk" cx="200" cy="150" rx="84" ry="19" fill="#ffffff" stroke={INK} strokeWidth="3" />
          <ellipse className="egg-yolk" cx="200" cy="150" rx="40" ry="13" fill={YOLK} stroke={INK} strokeWidth="4" />
          <path className="egg-drip" d="M168,154 C164,180 174,196 166,226 C162,240 180,244 182,226 C186,200 186,178 184,156 Z M226,156 C230,176 240,184 236,206 C234,220 250,220 250,206 C250,186 244,170 242,156 Z" fill={YOLK} stroke={INK} strokeWidth="3" />
          <g className="egg-cap-fly">
            <path d={CAP} fill={SHELL_WHITE} stroke={INK} strokeWidth="6" strokeLinejoin="round" />
            <path d="M146,84 C156,66 170,54 186,48" fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
          </g>
          <text className="egg-pow" x="300" y="64" textAnchor="middle" fontFamily="var(--font-display)" fontSize="46" fill="var(--tc)" stroke={INK} strokeWidth="2.5" transform="rotate(-10 300 64)">
            CRACK!
          </text>
        </g>
      )}
    </svg>
    </>
  );
}

/** Speckles on the shell, one band 184 wide that repeats so the turn wraps without a seam. [x, y, r] */
const SPECKS: [number, number, number][] = [
  [14, 12, 3.2], [52, 40, 2.4], [96, 18, 3.6], [140, 52, 2.6], [170, 26, 2], [30, 70, 2.8], [80, 82, 2.2], [122, 74, 3], [160, 86, 2.4], [64, 6, 1.8],
];

type VegKind = "tomato" | "carrot" | "broccoli" | "pea";
const VEG_KINDS: VegKind[] = ["tomato", "carrot", "broccoli", "pea"];
type Veg = { id: number; x: number; y: number; kind: VegKind; dx: number; up: number; down: number; rot: number };

/** Little comic veggies in ink with a highlight: thrown from a tap on the banner. */
function VegArt({ kind }: { kind: VegKind }) {
  return (
    <svg viewBox="-20 -20 40 40" width="34" height="34" aria-hidden="true" focusable="false">
      {kind === "tomato" && (
        <>
          <circle cx="0" cy="3" r="14" fill="#e8452c" stroke={INK} strokeWidth="2.5" />
          <path d="M-6,-10 L0,-6 L6,-10 L4,-4 L9,-3 L2,-2 L0,3 L-2,-2 L-9,-3 L-4,-4 Z" fill="#3fa34d" stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M-8,0 C-8,-3 -6,-5 -4,-6" fill="none" stroke={PAPER} strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}
      {kind === "carrot" && (
        <>
          <path d="M-4,-8 L-12,-17 M0,-9 L0,-19 M4,-8 L12,-16" stroke="#3fa34d" strokeWidth="4" strokeLinecap="round" />
          <path d="M-8,-8 L8,-8 L1,18 C0,20 -1,20 -2,18 Z" fill="#f28c28" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M-5,-2 L-1,-2 M-3,5 L1,5" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
      {kind === "broccoli" && (
        <>
          <path d="M-4,4 L-5,17 L5,17 L4,4 Z" fill="#8bc34a" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="-8" cy="-2" r="8" fill="#3fa34d" stroke={INK} strokeWidth="2.2" />
          <circle cx="8" cy="-2" r="8" fill="#3fa34d" stroke={INK} strokeWidth="2.2" />
          <circle cx="0" cy="-9" r="9" fill="#3fa34d" stroke={INK} strokeWidth="2.2" />
          <path d="M-3,-13 C-1,-15 2,-15 4,-13" fill="none" stroke={PAPER} strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {kind === "pea" && (
        <>
          <path d="M-16,4 C-10,-10 10,-10 16,4 C10,10 -10,10 -16,4 Z" fill="#5cb85c" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" />
          <circle cx="-7" cy="2" r="4" fill="#9be07a" stroke={INK} strokeWidth="1.6" />
          <circle cx="0" cy="1" r="4" fill="#9be07a" stroke={INK} strokeWidth="1.6" />
          <circle cx="7" cy="2" r="4" fill="#9be07a" stroke={INK} strokeWidth="1.6" />
        </>
      )}
    </svg>
  );
}
