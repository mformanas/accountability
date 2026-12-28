"use client";

import { useEffect, useId, useState, type ReactElement } from "react";
import { currentTheme, isAnime, RUN_ART_KEY } from "@/lib/theme";
import { RUN_ART } from "./RunArt";
import { RUN_ART2 } from "./RunArt2";

/**
 * Ink close-ups for the manga theme's Home strips: one original illustration per kind of habit, drawn as
 * manga panels are (heavy black ink, white highlights, screentone dots, speed and focus lines, steep
 * perspective), with the habit's own color (--tc) as the one glowing accent. Decoration only (aria-hidden),
 * and nothing renders outside the manga theme, so the current look is untouched.
 */

const INK = "#111114";
const PAPER = "#f3f3f6";

type Ids = { tone: string; fine: string; hatch: string; glow: string };

function Defs({ ids }: { ids: Ids }) {
  return (
    <defs>
      <pattern id={ids.tone} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
        <circle cx="3.5" cy="3.5" r="1.6" fill={INK} />
      </pattern>
      <pattern id={ids.fine} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(30)">
        <circle cx="2.5" cy="2.5" r="0.9" fill={INK} />
      </pattern>
      <pattern id={ids.hatch} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="6" stroke={INK} strokeWidth="1.4" />
      </pattern>
      <radialGradient id={ids.glow}>
        <stop offset="0" stopColor="var(--tc)" stopOpacity="0.95" />
        <stop offset="0.45" stopColor="var(--tc)" stopOpacity="0.35" />
        <stop offset="1" stopColor="var(--tc)" stopOpacity="0" />
      </radialGradient>
    </defs>
  );
}

/** Lines from a point outward, like a manga panel's focus lines. */
function focusLines(cx: number, cy: number, n: number, r0: number, r1: number, seed: number) {
  const out: ReactElement[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.sin(i * 12.9898 + seed) * 0.05;
    const inner = r0 + (Math.sin(i * 78.233 + seed) * 0.5 + 0.5) * r0 * 0.6;
    const w = 0.6 + (Math.sin(i * 3.7 + seed) * 0.5 + 0.5) * 2.4;
    const x0 = cx + Math.cos(a) * inner;
    const y0 = cy + Math.sin(a) * inner;
    const x1 = cx + Math.cos(a) * r1;
    const y1 = cy + Math.sin(a) * r1;
    // A thin wedge, sharp at the inner end, so the stroke tapers like a pen line.
    const nx = -Math.sin(a) * w;
    const ny = Math.cos(a) * w;
    out.push(<path key={i} d={`M${x0.toFixed(1)},${y0.toFixed(1)} L${(x1 + nx).toFixed(1)},${(y1 + ny).toFixed(1)} L${(x1 - nx).toFixed(1)},${(y1 - ny).toFixed(1)} Z`} fill={INK} />);
  }
  return out;
}

/** Steps: a trail of shoe prints running away into the distance, the nearest one lit. */
function Steps({ ids }: { ids: Ids }) {
  const sole =
    "M0,-44 C15,-44 20,-26 18,-8 C16,6 11,12 11,24 C11,38 5,46 -2,46 C-11,46 -15,37 -14,25 C-13,12 -18,2 -18,-12 C-18,-30 -13,-44 0,-44 Z";
  const prints: ReactElement[] = [];
  const n = 7;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const s = 0.3 + t * t * 0.95;
    const x = 590 - t * 470;
    const y = 132 + t * 34 + (i % 2 ? 1 : -1) * 11 * s;
    const near = i === n - 1;
    prints.push(
      <g key={i} className="art-step" style={{ animationDelay: `${(i * 0.22).toFixed(2)}s` }}>
      <g transform={`translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${(-58 + (i % 2 ? 6 : -6)).toFixed(1)}) scale(${s.toFixed(2)},${(s * 0.62).toFixed(2)})`}>
        {near && <ellipse rx="70" ry="80" fill={`url(#${ids.glow})`} />}
        <path d={sole} fill={INK} />
        <path d={sole} fill={`url(#${ids.hatch})`} opacity="0.5" transform="scale(0.78)" />
        <path d="M-10,-30 L10,-30 M-12,-18 L12,-18 M-11,-6 L11,-6 M-6,14 L8,14 M-6,26 L6,26" stroke={near ? "var(--tc)" : PAPER} strokeWidth="2.6" strokeLinecap="round" />
        {near && <path d={sole} fill="none" stroke="var(--tc)" strokeWidth="2.5" className="art-acc" />}
      </g>
      </g>,
    );
  }
  return (
    <>
      {Array.from({ length: 15 }, (_, i) => {
        const bx = -500 + i * 95;
        return <line key={i} x1="640" y1="128" x2={bx} y2="320" stroke={INK} strokeWidth={0.6 + (i % 3) * 0.5} opacity="0.4" />;
      })}
      <path d="M0,150 Q300,150 640,128 L640,300 L0,300 Z" fill={`url(#${ids.fine})`} opacity="0.45" />
      {prints}
      {Array.from({ length: 22 }, (_, i) => (
        <circle key={i} cx={(130 + Math.sin(i * 2.1) * 70 + i * 3).toFixed(1)} cy={(168 + Math.cos(i * 1.7) * 18).toFixed(1)} r={(1 + (i % 4)).toFixed(1)} fill={PAPER} opacity="0.85" />
      ))}
    </>
  );
}

/** Running: a track rushing at the viewer, lanes converging, the finish tape snapping in the habit's color. */
function Run({ ids }: { ids: Ids }) {
  const vx = 640;
  const vy = 120;
  return (
    <>
      <path d={`M${vx},${vy} L-400,320 L700,320 Z`} fill={INK} opacity="0.55" />
      <path d={`M${vx},${vy} L-400,320 L700,320 Z`} fill={`url(#${ids.tone})`} opacity="0.5" />
      {Array.from({ length: 8 }, (_, i) => {
        const bx = -420 + i * 150;
        const w = 1.2 + i * 0.9;
        return <path key={i} d={`M${vx},${vy} L${bx - w},320 L${bx + w},320 Z`} fill={PAPER} />;
      })}
      <g className="art-streak">
      {Array.from({ length: 26 }, (_, i) => {
        const y = 12 + i * 11;
        const x = 30 + ((i * 97) % 260);
        return <line key={`s${i}`} x1={x} y1={y} x2={x + 90 + ((i * 53) % 180)} y2={y - 4} stroke={i % 5 === 0 ? "var(--tc)" : INK} strokeWidth={i % 3 === 0 ? 2.4 : 1.1} strokeLinecap="round" opacity={i % 5 === 0 ? 0.9 : 0.6} />;
      })}
      </g>
      <ellipse cx="300" cy="182" rx="140" ry="60" fill={`url(#${ids.glow})`} />
      <path d="M-20,200 C80,186 180,196 262,176 L300,168 M318,172 C380,186 450,156 520,170 C560,178 600,160 640,166" fill="none" stroke="var(--tc)" strokeWidth="7" strokeLinecap="round" className="art-acc" />
      <path d="M262,176 L284,150 L290,170 L300,168 M318,172 L304,196 L314,194" fill="none" stroke={PAPER} strokeWidth="3" strokeLinejoin="round" />
      {focusLines(300, 172, 30, 70, 420, 4)}
    </>
  );
}

/** Riding: a wheel close-up, tilted, spokes blurred by speed, a streak of the habit's color on the rim. */
function Ride({ ids }: { ids: Ids }) {
  const spokes: ReactElement[] = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    spokes.push(<line key={i} x1="0" y1="0" x2={(Math.cos(a) * 160).toFixed(1)} y2={(Math.sin(a) * 160).toFixed(1)} stroke={i % 3 ? INK : PAPER} strokeWidth={i % 3 ? 1.6 : 1} />);
  }
  return (
    <>
      {focusLines(330, 160, 36, 230, 520, 9)}
      <g transform="translate(330,160) rotate(-18) scale(1,0.78)">
        <circle r="200" fill={`url(#${ids.glow})`} opacity="0.6" />
        <circle r="168" fill={`url(#${ids.fine})`} opacity="0.35" />
        <g className="art-spin">
          <g opacity="0.85">{spokes}</g>
          {[40, 75, 110, 140].map((r, i) => (
            <circle key={r} r={r} fill="none" stroke={PAPER} strokeWidth="1" strokeDasharray={`${18 + i * 6} ${30 + i * 10}`} opacity="0.7" />
          ))}
          <circle r="182" fill="none" stroke="transparent" />
        </g>
        <circle r="182" fill="none" stroke={INK} strokeWidth="30" />
        <g className="art-spin">
          <circle r="182" fill="none" stroke={PAPER} strokeWidth="3" strokeDasharray="10 14" opacity="0.55" />
        </g>
        <circle r="164" fill="none" stroke={PAPER} strokeWidth="3" />
        <path d="M-150,-95 A178,178 0 0 1 60,-170" fill="none" stroke="var(--tc)" strokeWidth="8" strokeLinecap="round" className="art-acc" />
        <circle r="24" fill={INK} />
        <circle r="24" fill="none" stroke={PAPER} strokeWidth="2.5" />
        <circle cx="-7" cy="-7" r="6" fill={PAPER} />
      </g>
      {Array.from({ length: 6 }, (_, i) => (
        <path key={i} d={`M${90 - i * 10},${60 + i * 34} q-40,${-8 + i * 3} -90,${-2 + i * 2}`} fill="none" stroke={PAPER} strokeWidth="2.5" strokeLinecap="round" opacity="0.8" />
      ))}
    </>
  );
}

/** Swimming: a curling wave about to break, foam claws along its lip, spray in the habit's color. */
function Swim({ ids }: { ids: Ids }) {
  const wave =
    "M-30,310 C70,292 170,252 240,170 C292,108 350,46 440,40 C510,36 560,82 548,130 C538,168 494,182 466,162 C446,148 452,118 474,116 C452,96 408,104 384,150 C352,214 344,262 380,310 Z";
  const claws: ReactElement[] = [];
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const x = 300 + t * 240;
    const y = 96 - Math.sin(t * Math.PI) * 58 + t * 20;
    claws.push(<path key={i} d={`M${x.toFixed(1)},${y.toFixed(1)} q9,-15 20,-4 q-8,-2 -11,8`} fill={PAPER} stroke={INK} strokeWidth="1.5" />);
  }
  return (
    <>
      <path d="M-30,250 C120,236 260,248 640,214 L640,320 L-30,320 Z" fill={`url(#${ids.fine})`} opacity="0.5" />
      <ellipse cx="430" cy="110" rx="170" ry="110" fill={`url(#${ids.glow})`} opacity="0.7" />
      <path d={wave} fill={INK} />
      <path d={wave} fill={`url(#${ids.tone})`} opacity="0.25" transform="translate(6,4)" />
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={`M${60 + i * 46},${300 - i * 6} C${150 + i * 34},${250 - i * 18} ${230 + i * 22},${180 - i * 22} ${320 + i * 16},${118 - i * 10}`} fill="none" stroke={i === 2 ? "var(--tc)" : PAPER} strokeWidth={i === 2 ? 5 : 2} strokeLinecap="round" className={i === 2 ? "art-acc" : undefined} opacity={i === 2 ? 1 : 0.75} />
      ))}
      <path d="M474,116 C470,132 480,146 494,146" fill="none" stroke={PAPER} strokeWidth="3" strokeLinecap="round" />
      <g className="art-bob">
      {claws}
      {Array.from({ length: 34 }, (_, i) => (
        <circle key={i} cx={(380 + Math.cos(i * 2.4) * (40 + (i % 7) * 18)).toFixed(1)} cy={(40 + Math.sin(i * 1.9) * (20 + (i % 5) * 10) - 10).toFixed(1)} r={(1 + (i % 3) * 1.2).toFixed(1)} fill={i % 4 === 0 ? "var(--tc)" : PAPER} />
      ))}
      </g>
    </>
  );
}

/** Workouts: a weight plate up close, the bar driving at the viewer, cracks of impact around it. */
function Workouts({ ids }: { ids: Ids }) {
  return (
    <>
      <g className="art-pulse">{focusLines(360, 150, 40, 190, 520, 2)}</g>
      <ellipse cx="360" cy="150" rx="210" ry="200" fill={`url(#${ids.glow})`} opacity="0.6" />
      <g className="art-lift">
      <ellipse cx="332" cy="152" rx="128" ry="168" fill={INK} />
      <path d="M332,-16 L362,-18 L362,318 L332,320 Z" fill={INK} />
      <ellipse cx="362" cy="150" rx="128" ry="168" fill={INK} stroke={PAPER} strokeWidth="3" />
      <ellipse cx="362" cy="150" rx="104" ry="138" fill={`url(#${ids.tone})`} opacity="0.55" />
      <ellipse cx="362" cy="150" rx="104" ry="138" fill="none" stroke={PAPER} strokeWidth="1.6" />
      <ellipse cx="362" cy="150" rx="56" ry="74" fill="none" stroke="var(--tc)" strokeWidth="7" className="art-acc" />
      <text x="362" y="66" textAnchor="middle" fontFamily="var(--font-display), Impact, sans-serif" fontSize="34" fill={PAPER} transform="rotate(-4 362 66)">
        20
      </text>
      <path d="M362,140 L-60,96 L-60,250 L362,166 Z" fill={INK} />
      <path d="M362,140 L-60,96 L-60,250 L362,166 Z" fill={`url(#${ids.hatch})`} opacity="0.45" />
      <path d="M362,140 L-60,96" stroke={PAPER} strokeWidth="3" />
      <path d="M150,120 L150,191 M110,115 L110,199 M70,110 L70,207" stroke={PAPER} strokeWidth="2" opacity="0.6" />
      <ellipse cx="362" cy="153" rx="20" ry="16" fill={INK} stroke={PAPER} strokeWidth="2" />
      </g>
      <path d="M500,40 L530,70 L516,84 L560,120 M520,250 L552,236 L566,262 L600,252 M486,280 L500,300" fill="none" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
    </>
  );
}

/** Protein: an egg cracking open, the shell cap flying off, the yolk inside glowing in the habit's color. */
function Protein({ ids }: { ids: Ids }) {
  const crack = "L228,150 L246,136 L262,158 L282,132 L300,156 L320,130 L338,154 L356,132 L374,152 L392,140";
  return (
    <>
      <g className="art-pulse">{focusLines(310, 150, 44, 150, 520, 6)}</g>
      <ellipse cx="310" cy="150" rx="170" ry="150" fill={`url(#${ids.glow})`} />
      <path d={`M210,150 ${crack} C400,170 404,198 404,212 C404,268 360,300 306,300 C252,300 208,268 208,212 C208,196 208,172 210,150 Z`} fill={PAPER} stroke={INK} strokeWidth="5" strokeLinejoin="round" />
      <path d="M330,300 C380,292 404,256 404,212 C404,196 401,178 396,164 C380,220 360,262 330,300 Z" fill={`url(#${ids.tone})`} />
      <ellipse cx="306" cy="150" rx="46" ry="12" fill="var(--tc)" className="art-acc" />
      <g className="art-wobble">
      <g transform="translate(40,-58) rotate(-24 300 120)">
        <path d={`M210,150 ${crack} C390,120 380,62 306,40 C238,42 214,100 210,150 Z`} fill={PAPER} stroke={INK} strokeWidth="5" strokeLinejoin="round" />
        <path d="M352,58 C376,80 386,110 390,140 L374,152 C372,120 366,90 352,58 Z" fill={`url(#${ids.tone})`} />
        <path d="M250,70 C262,56 276,50 290,48" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      </g>
      </g>
      {[
        [196, 96, 18],
        [432, 70, -30],
        [450, 130, 40],
        [180, 60, 60],
      ].map(([x, y, r], i) => (
        <path key={i} d="M0,-9 L10,-2 L4,10 L-8,6 Z" fill={PAPER} stroke={INK} strokeWidth="2.5" transform={`translate(${x},${y}) rotate(${r})`} />
      ))}
      <path d="M240,220 C246,248 262,268 284,278" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" opacity="0.7" />
    </>
  );
}

/** Anything else: a single brush circle with a glowing center, the calm of a held breath. */
function Focus({ ids }: { ids: Ids }) {
  return (
    <>
      {focusLines(310, 150, 52, 160, 520, 11)}
      <circle cx="310" cy="150" r="150" fill={`url(#${ids.glow})`} />
      <g className="art-breathe">
      <path d="M392,72 C340,30 250,40 214,100 C176,164 210,250 292,262 C370,274 420,214 412,152" fill="none" stroke={INK} strokeWidth="30" strokeLinecap="round" />
      <path d="M392,72 C340,30 250,40 214,100 C176,164 210,250 292,262" fill="none" stroke={PAPER} strokeWidth="1.6" strokeDasharray="30 9 4 12" opacity="0.6" />
      <path d="M412,152 C416,176 410,196 404,206" fill="none" stroke={INK} strokeWidth="10" strokeLinecap="round" />
      </g>
      <circle cx="310" cy="156" r="14" fill="var(--tc)" className="art-acc" />
    </>
  );
}

/** Each drawing and the band of it that a strip shows (a 600 by 150 crop of its 600 by 300 page). */
const ART: Record<string, [(p: { ids: Ids }) => ReactElement, number]> = {
  steps: [Steps, 108],
  run: [Run, 112],
  ride: [Ride, 24],
  swim: [Swim, 50],
  workouts: [Workouts, 72],
  protein: [Protein, 92],
};

export function HabitArt({ kind, hero = false, run }: { kind: string; hero?: boolean; run?: string }) {
  const [on, setOn] = useState(false);
  const [runArt, setRunArt] = useState<string | null>(null);
  useEffect(() => {
    setOn(currentTheme() === "manga" && !isAnime());
    try {
      setRunArt(localStorage.getItem(RUN_ART_KEY));
    } catch {}
  }, []);
  const base = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  if (!on) return null;
  const ids: Ids = { tone: `${base}t`, fine: `${base}f`, hatch: `${base}h`, glow: `${base}g` };
  const [Art, top] = ART[kind] ?? [Focus, 75];
  // While he compares running drawings (?run=spike|serpent|watch), the chosen one replaces the run art.
  const runPick = kind === "run" ? (run ?? runArt) : null;
  const Pick = runPick ? RUN_ART[runPick] : undefined;
  const Pick2 = runPick ? RUN_ART2[runPick]?.Art : undefined;
  return (
    <svg className="habit-art" viewBox={`0 ${top} 600 150`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <Defs ids={ids} />
      {Pick2 ? (
        <Pick2 ids={ids} hero={hero} />
      ) : Pick ? (
        <g className="art-bob" transform={hero ? `translate(130 ${top + 8}) scale(1.1)` : `translate(225 ${top}) scale(0.72)`}>
          <Pick />
        </g>
      ) : (
        <Art ids={ids} />
      )}
    </svg>
  );
}
