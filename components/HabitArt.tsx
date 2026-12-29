"use client";

import { useEffect, useId, useState, type ReactElement } from "react";
import { currentTheme, isAnime } from "@/lib/theme";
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
      {/* on hover: water ripples spreading where the tentacle meets the sea */}
      <g className="sw-ripples" fill="none" stroke={PAPER} strokeLinecap="round">
        {[0, 1, 2].map((i) => (
          <ellipse key={i} className="sw-ripple" style={{ animationDelay: `${i * 0.33}s` }} cx="250" cy="262" rx="70" ry="12" strokeWidth="3" />
        ))}
      </g>
      <g className="sw-tent">
      <path d={wave} fill={INK} />
      <path d={wave} fill={`url(#${ids.tone})`} opacity="0.25" transform="translate(6,4)" />
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={`M${60 + i * 46},${300 - i * 6} C${150 + i * 34},${250 - i * 18} ${230 + i * 22},${180 - i * 22} ${320 + i * 16},${118 - i * 10}`} fill="none" stroke={i === 2 ? "var(--tc)" : PAPER} strokeWidth={i === 2 ? 5 : 2} strokeLinecap="round" className={i === 2 ? "art-acc" : undefined} opacity={i === 2 ? 1 : 0.75} />
      ))}
      <path d="M474,116 C470,132 480,146 494,146" fill="none" stroke={PAPER} strokeWidth="3" strokeLinecap="round" />
      <g className="art-bob">
      {claws}
      </g>
      </g>
      <g className="art-bob">
      {Array.from({ length: 34 }, (_, i) => (
        <circle key={i} cx={(380 + Math.cos(i * 2.4) * (40 + (i % 7) * 18)).toFixed(1)} cy={(40 + Math.sin(i * 1.9) * (20 + (i % 5) * 10) - 10).toFixed(1)} r={(1 + (i % 3) * 1.2).toFixed(1)} fill={i % 4 === 0 ? "var(--tc)" : PAPER} />
      ))}
      </g>
    </>
  );
}

/** Workouts: a weight plate up close, the bar driving at the viewer, cracks of impact around it. */
/** Tapered filled limb (no stick lines): a quad between two round joints. */
function limbW(ax: number, ay: number, bx: number, by: number, wa: number, wb: number, fill: string = INK) {
  const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l, ny = dx / l;
  const pts = [[ax + (nx * wa) / 2, ay + (ny * wa) / 2], [bx + (nx * wb) / 2, by + (ny * wb) / 2], [bx - (nx * wb) / 2, by - (ny * wb) / 2], [ax - (nx * wa) / 2, ay - (ny * wa) / 2]]
    .map((q) => q.map((v) => v.toFixed(1)).join(","))
    .join(" ");
  return (
    <>
      <polygon points={pts} fill={fill} />
      <circle cx={ax} cy={ay} r={wa / 2} fill={fill} />
      <circle cx={bx} cy={by} r={wb / 2} fill={fill} />
    </>
  );
}

/** Workouts (Dec 29, following his reference image): a man's back, head and right arm seen from behind, the arm
 *  bent with the fist on a diagonal pull-up bar, in faceted low-poly shading: dark plum shadow with purple and lavender
 *  planes, brightest on the muscles (traps, rear delt, lats, biceps, forearm). The facets come from a jittered grid
 *  whose tone follows where each muscle bulges, lit from the upper left. At rest he hangs lower with the arm long;
 *  on hover or tap he pulls up and the muscles light up harder. An original drawing; the reference set the pose. */
type Muscle = [number, number, number, number, number]; // cx, cy, rx, ry, strength
const PU_TONES = ["#1d0b28", "#3d1a55", "#6a3b98", "#b48ae3", "#f0e2ff"];
function rng(seed: number) {
  let x = seed;
  return () => ((x = (x * 16807) % 2147483647) - 1) / 2147483646;
}
/** Faceted shading for one region: triangles of a jittered grid over its box, toned by the muscles under them. */
function facetField(box: [number, number, number, number], muscles: Muscle[], seed: number, lift = 0, cell = 17) {
  const [x0, y0, x1, y1] = box;
  const r = rng(seed);
  const cols = Math.ceil((x1 - x0) / cell) + 1, rows = Math.ceil((y1 - y0) / cell) + 1;
  const pts: [number, number][][] = [];
  for (let j = 0; j <= rows; j++) {
    pts.push([]);
    for (let i = 0; i <= cols; i++) {
      const edge = i === 0 || j === 0 || i === cols || j === rows;
      pts[j].push([x0 + i * cell + (edge ? 0 : (r() - 0.5) * cell * 0.7), y0 + j * cell + (edge ? 0 : (r() - 0.5) * cell * 0.7)]);
    }
  }
  const tone = (cx: number, cy: number) => {
    let v = 0.16 + 0.16 * (1 - (cy - y0) / (y1 - y0)) + 0.08 * (1 - (cx - x0) / (x1 - x0)) + (r() - 0.5) * 0.22 + lift;
    for (const [mx, my, rx, ry, w] of muscles) {
      const d = ((cx - mx) / rx) ** 2 + ((cy - my) / ry) ** 2;
      // Lit on the upper-left of each bulge, shadowed on its lower-right.
      const side = ((mx - cx) / rx + (my - cy) / ry) * 0.18;
      v += w * Math.exp(-d * 1.6) * (0.75 + side);
    }
    return PU_TONES[Math.max(0, Math.min(4, Math.floor(v * 5)))];
  };
  const out: ReactElement[] = [];
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const a = pts[j][i], b = pts[j][i + 1], c = pts[j + 1][i + 1], d = pts[j + 1][i];
      for (const [k, t] of [[0, [a, b, c]], [1, [a, c, d]]] as [number, [number, number][]][]) {
        const cx = (t[0][0] + t[1][0] + t[2][0]) / 3, cy = (t[0][1] + t[1][1] + t[2][1]) / 3;
        const f = tone(cx, cy);
        out.push(<polygon key={`${j}-${i}-${k}`} points={t.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ")} fill={f} stroke={f} strokeWidth="0.6" />);
      }
    }
  return out;
}

// The figure, in the reference's 516 by 370 frame.
const PU_BODY = "M-40,160 C-10,170 0,168 0,168 C30,176 52,182 66,180 C84,186 108,188 132,192 C156,194 176,204 190,222 C200,236 198,252 186,266 C170,280 150,286 140,300 C132,320 128,346 126,372 L-40,372 Z";
const PU_HEAD = "M48,104 C56,92 80,88 94,100 C104,112 104,140 98,160 C92,176 76,182 62,178 C50,172 42,152 42,132 C42,120 44,110 48,104 Z";
const PU_NECK = "M50,160 C66,166 86,166 98,158 L108,196 L36,196 Z";
const PU_UPPER = "M150,196 C176,180 214,182 236,200 C252,214 256,238 248,262 C240,276 224,278 206,270 C186,262 168,250 156,236 Z";
const PU_FORE = "M196,96 C212,92 232,94 244,104 C250,140 254,190 252,236 C246,262 230,272 214,266 C204,230 198,180 196,140 Z";
const PU_FIST = "M192,74 C204,64 230,64 242,74 C250,88 250,108 244,120 C230,126 208,126 196,118 C188,106 188,86 192,74 Z";

function Workouts({ ids, hero = false }: { ids: Ids; hero?: boolean }) {
  const place = hero ? "translate(300 74) scale(0.4)" : "translate(250 42) scale(0.42)";
  const k = ids.glow;
  const body: Muscle[] = [[62, 190, 34, 18, 0.55], [112, 196, 34, 16, 0.6], [168, 226, 30, 30, 0.95], [108, 242, 34, 26, 0.6], [56, 286, 34, 40, 0.55], [112, 306, 30, 36, 0.5], [34, 340, 22, 36, 0.35]];
  const head: Muscle[] = [[70, 118, 22, 22, 0.55], [84, 150, 14, 18, 0.2]];
  const upper: Muscle[] = [[214, 214, 26, 22, 0.95], [200, 252, 30, 14, 0.55]];
  const fore: Muscle[] = [[224, 140, 16, 40, 0.75], [232, 214, 14, 30, 0.45]];
  const fist: Muscle[] = [[212, 88, 18, 14, 0.7]];
  const region = (id: string, d: string, box: [number, number, number, number], m: Muscle[], seed: number) => (
    <g>
      <clipPath id={`${k}-${id}`}>
        <path d={d} />
      </clipPath>
      <g clipPath={`url(#${k}-${id})`}>
        <path d={d} fill={PU_TONES[0]} />
        {facetField(box, m, seed)}
        <g className="pu-tense">{facetField(box, m, seed, 0.2)}</g>
      </g>
    </g>
  );
  return (
    <>
      <g className="art-pulse">{focusLines(380, 120, 40, 120, 520, 2)}</g>
      <g transform={place}>
        <ellipse cx="160" cy="200" rx="300" ry="220" fill={`url(#${ids.glow})`} opacity="0.55" />
        {/* the diagonal bar */}
        <polygon points="-120,40 560,138 556,164 -120,66" fill={PU_TONES[1]} />
        <polygon points="-120,40 560,138 559,146 -120,48" fill={PU_TONES[3]} />
        <polygon points="-120,60 560,158 556,164 -120,66" fill={PU_TONES[0]} />
        <g className="pu-sway">
          {/* the forearm stays on the bar and stretches when he hangs lower */}
          <g className="pu-fore">{region("fo", PU_FORE, [190, 90, 258, 272], fore, 41)}</g>
          <g className="pu-body">
            {/* the far side of the back fades out at the left, like the reference's crop */}
            <mask id={`${k}-fade`} maskUnits="userSpaceOnUse" x="-20" y="100" width="260" height="300">
              <linearGradient id={`${k}-fadeg`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0" stopColor="#000" />
                <stop offset="0.32" stopColor="#fff" />
              </linearGradient>
              <rect x="-20" y="100" width="260" height="300" fill={`url(#${k}-fadeg)`} />
            </mask>
            <g mask={`url(#${k}-fade)`}>{region("bd", PU_BODY, [-40, 156, 202, 372], body, 7)}</g>
            {region("ne", PU_NECK, [34, 156, 110, 198], [[72, 176, 20, 14, 0.4]], 13)}
            {region("hd", PU_HEAD, [40, 86, 106, 184], head, 23)}
            {region("ua", PU_UPPER, [146, 178, 258, 280], upper, 31)}
            {/* strain lines in the habit's color when he pulls */}
            <g className="pu-tense" fill="none" stroke="var(--tc)" strokeWidth="5" strokeLinecap="round">
              <path d="M268,206 l22,-8 M272,232 l26,0 M266,258 l22,8" />
            </g>
          </g>
          {region("fi", PU_FIST, [186, 62, 252, 128], fist, 53)}
          {/* grip tape in the habit's color */}
          <polygon points="186,70 250,79 248,92 184,83" fill="var(--tc)" className="art-acc" opacity="0.9" />
        </g>
      </g>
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
      <ellipse cx="306" cy="150" rx="46" ry="12" fill="var(--tc)" className="art-acc egg-open" />
      {/* on hover: the yolk spills over the cracked rim */}
      <path className="egg-spill" d="M284,150 C280,170 288,182 282,204 C278,218 292,222 294,206 C298,186 304,170 300,150 Z M318,150 C322,166 330,170 328,188 C327,200 340,200 340,188 C340,172 334,160 334,150 Z" fill="var(--tc)" />
      <g className="egg-cap">
      <g>
      <g>
        <path d={`M210,150 ${crack} C390,120 380,62 306,40 C238,42 214,100 210,150 Z`} fill={PAPER} stroke={INK} strokeWidth="5" strokeLinejoin="round" />
        <path d="M352,58 C376,80 386,110 390,140 L374,152 C372,120 366,90 352,58 Z" fill={`url(#${ids.tone})`} />
        <path d="M250,70 C262,56 276,50 290,48" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      </g>
      </g>
      </g>
      {[
        [196, 96, 18],
        [432, 70, -30],
        [450, 130, 40],
        [180, 60, 60],
      ].map(([x, y, r], i) => (
        <path key={i} className="egg-open" d="M0,-9 L10,-2 L4,10 L-8,6 Z" fill={PAPER} stroke={INK} strokeWidth="2.5" transform={`translate(${x},${y}) rotate(${r})`} />
      ))}
      {/* at rest: one whole egg, rocking a little; it gives way to the cracked one on hover */}
      <g className="egg-whole">
        <g className="art-wobble">
          <path d="M306,40 C378,60 404,150 404,212 C404,268 360,300 306,300 C252,300 208,268 208,212 C208,150 236,42 306,40 Z" fill={PAPER} stroke={INK} strokeWidth="5" />
          <path d="M330,300 C380,292 404,256 404,212 C404,170 398,120 376,84 C392,150 380,240 330,300 Z" fill={`url(#${ids.tone})`} />
          <path d="M252,92 C262,74 276,62 292,56" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
        </g>
      </g>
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
const ART: Record<string, [(p: { ids: Ids; hero?: boolean }) => ReactElement, number]> = {
  steps: [Steps, 108],
  run: [Run, 112],
  ride: [Ride, 24],
  swim: [Swim, 50],
  workouts: [Workouts, 72],
  protein: [Protein, 92],
};

export function HabitArt({ kind, hero = false, run }: { kind: string; hero?: boolean; run?: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(currentTheme() === "manga" && !isAnime());
  }, []);
  const base = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  if (!on) return null;
  const ids: Ids = { tone: `${base}t`, fine: `${base}f`, hatch: `${base}h`, glow: `${base}g` };
  const [Art, top] = ART[kind] ?? [Focus, 75];
  // Dec 28: he chose the ninja as the running art, so it is the default (the other trials stay in git history).
  const runPick = kind === "run" ? (run ?? "ninja") : null;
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
        <Art ids={ids} hero={hero} />
      )}
    </svg>
  );
}
