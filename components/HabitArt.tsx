"use client";

import { useEffect, useId, useState, type ReactElement } from "react";
import { currentTheme } from "@/lib/theme";
import { Ninja } from "./RunArt";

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
      {/* Dec 29: taps spin the wheel up, then it shoots off the frame and rolls back (see .ride-roll) */}
      <g className="ride-roll">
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

/** Workouts (Dec 29, his pick): a bench press in side view, in the ninja's fluid filled ink. He lies on the bench,
 *  feet planted, and presses the bar (seen end-on as a plate with the habit's color ring) from his chest to lockout and
 *  back. A steady rep at rest, quicker on hover or tap. */
function Workouts({ ids, hero = false }: { ids: Ids; hero?: boolean }) {
  const place = hero ? "translate(340 150) scale(0.8) translate(-6 -116)" : "translate(300 150) scale(0.74) translate(-6 -116)";
  const torso = "M-46,136 C-30,128 -4,124 18,122 C30,120 40,124 44,132 C44,142 36,148 22,150 C0,152 -24,152 -44,150 Z";
  return (
    <>
      <g className="art-pulse">{focusLines(300, 140, 40, 120, 520, 2)}</g>
      <g transform={place}>
        <ellipse cx="0" cy="120" rx="170" ry="110" fill={`url(#${ids.glow})`} opacity="0.6" />
        <ellipse cx="-10" cy="206" rx="120" ry="6" fill={INK} opacity="0.45" />
        {/* The lifter and the bench: one figure, so the dashboard banner can give it one clean edge. */}
        <g className="art-figure">
        {/* the bench, in two halves so taps can break it (Dec 29): strain, a crack, then it snaps and resets */}
        <g className="bp-benchL">
          <path d="M-96,150 L-8,150 L-12,156 L-6,162 L-96,162 Z" fill={INK} />
          <path d="M-96,152.5 L-9,152.5" stroke={PAPER} strokeWidth="1.6" opacity="0.7" />
          <path d="M-74,162 L-68,204" stroke={INK} strokeWidth="8" strokeLinecap="round" />
        </g>
        <g className="bp-benchR">
          <path d="M-8,150 L76,150 L76,162 L-6,162 L-12,156 Z" fill={INK} />
          <path d="M-8,152.5 L76,152.5" stroke={PAPER} strokeWidth="1.6" opacity="0.7" />
          <path d="M54,162 L60,204" stroke={INK} strokeWidth="8" strokeLinecap="round" />
        </g>
        <path className="bp-crack" d="M-20,146 L-12,152 L-18,156 L-8,160 L-14,166 M2,146 L-4,152 L4,157" fill="none" stroke="var(--tc)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        {/* legs: thigh up to the knee, shin down to a planted foot */}
        {limbW(-42, 142, -80, 122, 22, 16)}
        {limbW(-80, 122, -94, 196, 15, 11)}
        <path d="M-102,192 C-96,190 -84,192 -78,198 L-78,203 L-104,203 Z" fill={INK} />
        {/* torso, chest up, with its halftone shadow and a paper highlight along the chest */}
        <g className="bp-chest">
          <path d={torso} fill={INK} />
          <path d={torso} fill={`url(#${ids.tone})`} opacity="0.3" transform="translate(3,4)" />
          <path d="M-36,131 C-14,126 8,122 30,121" fill="none" stroke={PAPER} strokeWidth="2" strokeLinecap="round" opacity="0.7" />
        </g>
        {/* head resting on the bench, headband in the habit's color */}
        <ellipse cx="60" cy="134" rx="13" ry="12" fill={INK} />
        <path d="M54,123 C60,121 66,122 70,126 L68,129 C64,126 59,125 54,127 Z" fill="var(--tc)" />
        <path className="art-flutter art-acc" d="M72,128 C82,132 88,140 98,142 C88,144 80,140 70,133 Z" fill="var(--tc)" />
        {/* arms at lockout */}
        <g className="bp-top">
          {limbW(32, 130, 30, 96, 15, 12)}
          {limbW(30, 96, 28, 66, 12, 10)}
        </g>
        {/* arms at the bottom: elbows dropped, the bar at the chest */}
        <g className="bp-bot">
          {limbW(32, 130, 16, 146, 15, 12)}
          {limbW(16, 146, 24, 112, 12, 10)}
        </g>
        </g>
        {/* the bar end-on: a plate with the habit's color ring */}
        <g className="bp-bar">
          <circle cx="28" cy="60" r="30" fill={INK} stroke={PAPER} strokeWidth="2.4" />
          <circle cx="28" cy="60" r="23" fill={`url(#${ids.tone})`} opacity="0.5" />
          <circle cx="28" cy="60" r="14" fill="none" stroke="var(--tc)" strokeWidth="5" className="art-acc art-ring" />
          <circle cx="28" cy="60" r="5" fill={PAPER} />
          <path d="M-12,48 l-12,-4 M-14,62 l-14,0 M-12,76 l-12,4" stroke={PAPER} strokeWidth="2" strokeLinecap="round" opacity="0.55" />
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

/**
 * Daily goals (his Dec 30 call, a new banner): a day rising over a dark horizon, with one big brush check mark
 * sweeping across the sun. Filled ink shapes only.
 */
/** Annular wedge of a dartboard, centred at (cx, cy), between radii r0 and r1, from angle a0 to a1 (degrees, 0 = up). */
function sector(cx: number, cy: number, r0: number, r1: number, a0: number, a1: number) {
  const p = (r: number, a: number) => `${(cx + r * Math.sin((a * Math.PI) / 180)).toFixed(2)},${(cy - r * Math.cos((a * Math.PI) / 180)).toFixed(2)}`;
  return `M${p(r1, a0)} A${r1},${r1} 0 0 1 ${p(r1, a1)} L${p(r0, a1)} A${r0},${r0} 0 0 0 ${p(r0, a0)} Z`;
}

/**
 * Dec 31 (his call): "Instead of the tick mark in the daily goal banner, have a dartboard. As a illustration." The
 * dashboard's Daily goals banner shows an ink dartboard (twenty wedges, double and treble rings, bull) with one dart
 * in the bullseye; the Daily goals detail pages keep the tick. Both sit in the drawing, and CSS shows one: the tick by
 * default, the dartboard inside the dashboard's Daily goals card (IndiaDash.module.css). The board doesn't bob.
 */
function Daily({ ids }: { ids: Ids }) {
  const tick =
    "M268,140 C284,146 300,164 318,190 C356,138 414,98 498,72 C510,68 516,80 506,86 C442,124 384,178 330,236 C322,244 312,244 306,236 C292,210 278,184 262,162 C254,150 258,136 268,140 Z";
  // Dec 31 (his call): anime ink like the ninja and lifter, the board angled (turned away, an ellipse), only part of
  // it showing, running off the right and top/bottom, and one dart flying in from the left with its tip pointing right.
  // The board is drawn flat round (0, 0) at radius 100 and squashed by BOARD into place.
  const [BX, BY] = [345, 172];
  const BOARD = `translate(${BX} ${BY}) rotate(-14) scale(0.37 0.6)`;
  const DART = 0.42; // the dart's size against the board
  const wedges = Array.from({ length: 20 }, (_, i) => {
    const a0 = i * 18 - 9;
    const a1 = a0 + 18;
    const odd = i % 2 === 1;
    return (
      <g key={i}>
        <path d={sector(0, 0, 13, 52, a0, a1)} fill={odd ? PAPER : INK} />
        {odd && <path d={sector(0, 0, 13, 52, a0, a1)} fill={`url(#${ids.fine})`} opacity="0.55" />}
        <path d={sector(0, 0, 52, 60, a0, a1)} fill={odd ? INK : "var(--tc)"} />
        <path d={sector(0, 0, 60, 84, a0, a1)} fill={odd ? PAPER : INK} />
        {odd && <path d={sector(0, 0, 60, 84, a0, a1)} fill={`url(#${ids.fine})`} opacity="0.55" />}
        <path d={sector(0, 0, 84, 92, a0, a1)} fill={odd ? INK : "var(--tc)"} />
      </g>
    );
  });
  // The dart, in screen space: tip in the bull, barrel and shaft back to the upper left, flights at the tail.
  const [TX, TY] = [BX - 3, BY];
  const ang = 0; // level: the dart comes in from the right, tip pointing left into the face, flights to the right
  const pt = (d: number, off = 0) => {
    const x = TX + Math.cos(ang) * d - Math.sin(ang) * off;
    const y = TY + Math.sin(ang) * d + Math.cos(ang) * off;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  };
  return (
    <>
      <g className="art-pulse art-rays art-tick-set">{focusLines(430, 190, 46, 90, 560, 4)}</g>
      <g className="art-pulse art-rays art-dart-set">{focusLines(BX, BY, 56, 90, 560, 4)}</g>
      <ellipse cx="430" cy="196" rx="190" ry="150" fill={`url(#${ids.glow})`} />
      <g className="art-tick-set">
        <path d="M346,206 A84,84 0 0 1 514,206 Z" fill="var(--tc)" stroke={INK} strokeWidth="5" className="art-acc" />
        <path d="M372,206 A58,58 0 0 1 430,148" fill="none" stroke={PAPER} strokeWidth="5" strokeLinecap="round" opacity="0.8" />
      </g>
      <path d="M0,214 C140,200 300,196 640,206 L640,320 L0,320 Z" fill={INK} />
      <path d="M0,232 C160,220 320,218 640,226 L640,320 L0,320 Z" fill={`url(#${ids.tone})`} opacity="0.5" />
      <g className="art-bob art-figure art-tick-set">
        <path className="art-tick-shadow" d={tick} transform="translate(8 8)" fill="var(--tc)" opacity="0.55" />
        <path d={tick} fill={INK} />
        <path d="M276,150 C290,160 304,178 318,200 M330,196 C370,148 420,112 488,86" fill="none" stroke={PAPER} strokeWidth="3" strokeLinecap="round" opacity="0.75" />
      </g>
      <g className="art-dart-set">
        {/* speed lines trailing the dart, like the ninja's and the wheel's */}
        {Array.from({ length: 7 }, (_, i) => (
          <path key={i} d={`M${396 + (i % 3) * 12},${112 + i * 9} l${70 + (i % 4) * 18},0`} fill="none" stroke={i % 3 === 1 ? "var(--tc)" : PAPER} strokeWidth={i % 3 === 1 ? 4 : 2.2} strokeLinecap="round" opacity="0.85" />
        ))}
      </g>
      <g className="art-figure art-dart-set">
        {/* dart-stand: the board and its own dart, which tip over together when the board is knocked down */}
        <g className="dart-stand">
        {/* the board's side edge, seen because it is turned away, then its face */}
        <g transform={`translate(-10 3)`}>
          <ellipse transform={BOARD} rx="104" ry="104" fill={INK} />
        </g>
        <g transform={BOARD} className="dart-board">
          <circle r="104" fill={INK} />
          <circle r="100" fill="none" stroke={PAPER} strokeWidth="2" opacity="0.6" />
          {/* Jan 1 (his call): on the dashboard the face turns very slowly round the bull, inside the board's tilt; the
              rim, the light and the shadow stay put (demo-styles.css, .dart-spin). */}
          <g className="dart-spin">
            {wedges}
            <circle r="13" fill="var(--tc)" stroke={INK} strokeWidth="2" />
            <circle r="6" fill={INK} />
          </g>
          {/* a hard highlight on the rim and a tone shadow on the lower right, for depth */}
          <path d="M-74,-74 A105,105 0 0 1 30,-100" fill="none" stroke={PAPER} strokeWidth="6" strokeLinecap="round" />
          <path d="M98,30 A104,104 0 0 1 20,102" fill="none" stroke={`url(#${ids.tone})`} strokeWidth="14" />
        </g>
        <g transform={`translate(${TX} ${TY}) scale(${DART}) translate(${-TX} ${-TY})`}>
        {/* a small impact flash where the dart went in */}
        <path d={`M${TX + 2},${TY - 20} L${TX + 6},${TY - 6} L${TX + 20},${TY - 10} L${TX + 9},${TY} L${TX + 18},${TY + 14} L${TX + 4},${TY + 6} L${TX - 2},${TY + 20} L${TX - 3},${TY + 6}Z`} fill={PAPER} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
        {/* shadow of the dart on the board */}
        <path d={`M${pt(6, 8)} L${pt(84, 18)}`} stroke={INK} strokeWidth="8" strokeLinecap="round" opacity="0.5" />
        <g strokeLinecap="round" strokeLinejoin="round">
          <path d={`M${pt(0)} L${pt(16)}`} stroke={PAPER} strokeWidth="3" />
          {/* a light metal barrel with a heavy ink outline and dark grip rings, so it reads against the dark board */}
          <path d={`M${pt(16, -6)} L${pt(78, -8)} L${pt(86, -4)} L${pt(86, 4)} L${pt(78, 8)} L${pt(16, 6)} Z`} fill={PAPER} stroke={INK} strokeWidth="3" />
          {[30, 40, 50, 60].map((d) => (
            <path key={d} d={`M${pt(d, -6.5)} L${pt(d, 6.5)}`} stroke={INK} strokeWidth="2.6" />
          ))}
          <path d={`M${pt(18, 3.5)} L${pt(76, 5)}`} stroke={`url(#${ids.fine})`} strokeWidth="4" />
          <path d={`M${pt(86)} L${pt(146)}`} stroke={INK} strokeWidth="6" />
          <path d={`M${pt(86)} L${pt(146)}`} stroke={PAPER} strokeWidth="1.6" opacity="0.8" />
          {/* two flights in an X, angled with the throw */}
          <path d={`M${pt(124)} L${pt(140, -28)} L${pt(172, -32)} L${pt(154)} Z`} fill="var(--tc)" stroke={INK} strokeWidth="3" />
          <path d={`M${pt(124)} L${pt(138, 22)} L${pt(166, 30)} L${pt(154)} Z`} fill="var(--tc)" stroke={INK} strokeWidth="3" />
          <path d={`M${pt(130, -4)} L${pt(160, -24)}`} stroke={PAPER} strokeWidth="2" opacity="0.85" />
        </g>
        </g>
        </g>
      </g>
      {[
        [196, 120, 9],
        [560, 120, 7],
        [150, 170, 5],
        [580, 170, 5],
        [236, 92, 4],
      ].map(([x, y, r], i) => (
        <path key={i} d={`M${x},${y - r * 2} L${x + r * 0.5},${y - r * 0.5} L${x + r * 2},${y} L${x + r * 0.5},${y + r * 0.5} L${x},${y + r * 2} L${x - r * 0.5},${y + r * 0.5} L${x - r * 2},${y} L${x - r * 0.5},${y - r * 0.5} Z`} fill={PAPER} stroke={INK} strokeWidth="1.5" className="art-acc" />
      ))}
    </>
  );
}

/** Each drawing and the band of it that a strip shows (a 600 by 150 crop of its 600 by 300 page). */

/**
 * Weight (his Dec 30 call: a new banner, no rays): an ink bathroom scale whose needle wobbles. Taps spin the needle;
 * enough taps and it snaps off and flies out, then a fresh one pops back in.
 */
function Weight({ ids }: { ids: Ids }) {
  const ticks = Array.from({ length: 11 }, (_, i) => {
    const a = (-120 + i * 24) * (Math.PI / 180);
    return <line key={i} x1={430 + Math.sin(a) * 30} y1={140 - Math.cos(a) * 30} x2={430 + Math.sin(a) * 38} y2={140 - Math.cos(a) * 38} stroke={INK} strokeWidth={i % 5 === 0 ? 4 : 2} strokeLinecap="round" />;
  });
  return (
    <>
      <ellipse cx="430" cy="160" rx="170" ry="110" fill={`url(#${ids.glow})`} opacity="0.5" />
      <g className="sc-body">
        <rect x="338" y="92" width="184" height="126" rx="26" fill={INK} />
        <rect x="352" y="196" width="156" height="10" rx="5" fill={PAPER} opacity="0.25" />
        <circle cx="430" cy="140" r="44" fill={PAPER} stroke="var(--tc)" strokeWidth="6" />
        {ticks}
        <g className="sc-needle" style={{ transformOrigin: "430px 140px" }}>
          <path d="M427,142 L430,104 L433,142 Z" fill="var(--tc)" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
        </g>
        <circle cx="430" cy="140" r="6" fill={INK} />
        <rect x="352" y="214" width="26" height="10" rx="4" fill={INK} />
        <rect x="482" y="214" width="26" height="10" rx="4" fill={INK} />
      </g>
    </>
  );
}

/** Water (his Dec 30 call): an ink bottle with water gently moving inside. Enough taps and it tips over and spills. */
function Water({ ids }: { ids: Ids }) {
  const body = "M402,112 C402,100 412,96 416,92 L416,80 L444,80 L444,92 C448,96 458,100 458,112 L460,206 C460,216 452,222 442,222 L418,222 C408,222 400,216 400,206 Z";
  return (
    <>
      <defs>
        <clipPath id={`${ids.tone}wb`}>
          <path d={body} />
        </clipPath>
      </defs>
      <ellipse cx="430" cy="170" rx="160" ry="100" fill={`url(#${ids.glow})`} opacity="0.5" />
      <ellipse className="wb-puddle" cx="330" cy="226" rx="70" ry="8" style={{ transformOrigin: "400px 226px" }} fill="var(--tc)" opacity="0" />
      {/* Jan 1 (last list): smaller about its base, so the cap sits inside the banner, clear of the top edge and the switch. */}
      <g transform="translate(430 222) scale(0.7) translate(-430 -222)">
      <g className="wb-bottle" style={{ transformOrigin: "400px 222px" }}>
        <path d={body} fill={PAPER} />
        <g clipPath={`url(#${ids.tone}wb)`}>
          <g className="wb-wave">
            <path d="M340,146 C360,138 380,154 400,146 C420,138 440,154 460,146 C480,138 500,154 520,146 L520,240 L340,240 Z" fill="var(--tc)" />
          </g>
        </g>
        <path d={body} fill="none" stroke={INK} strokeWidth="7" strokeLinejoin="round" />
        <rect x="412" y="66" width="36" height="18" rx="5" fill={INK} />
        <path d="M414,124 C412,150 412,178 414,200" fill="none" stroke={PAPER} strokeWidth="5" strokeLinecap="round" opacity="0.7" />
      </g>
      </g>
    </>
  );
}

/**
 * Cooking (his Dec 30 call): a pan on a stove with a small flame always flickering under it and steam rising. Each
 * tap makes the flame bigger.
 */
function Cooking({ ids }: { ids: Ids }) {
  const flame = (x: number, s: number, k: number) => (
    <path key={k} className={`ck-tongue ck-t${k}`} style={{ transformOrigin: `${x}px 206px` }} d={`M${x},206 C${x - 12 * s},196 ${x - 10 * s},180 ${x},${206 - 34 * s} C${x + 10 * s},180 ${x + 12 * s},196 ${x},206 Z`} fill={k % 2 ? "#ffd23f" : "#ff7a1a"} stroke={INK} strokeWidth="2" />
  );
  return (
    <>
      <ellipse cx="430" cy="170" rx="170" ry="100" fill={`url(#${ids.glow})`} opacity="0.45" />
      <g className="ck-steam" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" opacity="0.55">
        <path className="ck-s1" d="M400,128 C392,116 408,108 400,96" />
        <path className="ck-s2" d="M430,124 C422,110 438,102 430,88" />
        <path className="ck-s3" d="M460,128 C452,116 468,108 460,96" />
      </g>
      <g className="ck-flame" style={{ transformOrigin: "430px 206px" }}>
        {flame(404, 0.8, 0)}
        {flame(430, 1.1, 1)}
        {flame(456, 0.8, 2)}
        {flame(418, 0.6, 3)}
        {flame(442, 0.6, 4)}
      </g>
      <g className="ck-pan">
        <path d="M360,150 L500,150 C498,176 478,190 430,190 C382,190 362,176 360,150 Z" fill={INK} />
        <rect x="498" y="146" width="92" height="12" rx="6" fill={INK} />
        <ellipse cx="430" cy="150" rx="70" ry="10" fill="var(--tc)" stroke={INK} strokeWidth="4" />
        <circle cx="414" cy="147" r="6" fill={PAPER} stroke={INK} strokeWidth="2" />
        <circle cx="444" cy="149" r="5" fill="#ffd23f" stroke={INK} strokeWidth="2" />
      </g>
      <rect x="350" y="206" width="160" height="14" rx="5" fill={INK} />
      <rect x="370" y="220" width="12" height="10" fill={INK} />
      <rect x="478" y="220" width="12" height="10" fill={INK} />
    </>
  );
}

/**
 * Move, Exercise and Stand (his Dec 31 ask for one page of all three): three rings in their own colours, inked like
 * the dashboard's rings, each part way round. No motion of its own.
 */
const RING_COLORS = ["#ef3e6d", "#5fbf1f", "#16b3cf"];
function Rings({ ids }: { ids: Ids }) {
  const [cx, cy] = [430, 166];
  const arc = (r: number, f: number) => {
    const a = f * Math.PI * 2 - Math.PI / 2;
    const big = f > 0.5 ? 1 : 0;
    return `M${cx},${cy - r} A${r},${r} 0 ${big} 1 ${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`;
  };
  const rings: [number, number][] = [[58, 0.82], [40, 0.68], [22, 0.9]];
  return (
    <>
      <ellipse cx={cx} cy={cy} rx="170" ry="100" fill={`url(#${ids.glow})`} opacity="0.5" />
      <circle cx={cx} cy={cy} r="72" fill={INK} />
      {rings.map(([r, f], i) => (
        <g key={r}>
          <circle cx={cx} cy={cy} r={r} fill="none" stroke={RING_COLORS[i]} strokeOpacity="0.28" strokeWidth="14" />
          <path d={arc(r, f)} fill="none" stroke={RING_COLORS[i]} strokeWidth="14" strokeLinecap="round" />
        </g>
      ))}
      <circle cx={cx} cy={cy} r="72" fill="none" stroke={PAPER} strokeWidth="3" />
    </>
  );
}

const ART: Record<string, [(p: { ids: Ids; hero?: boolean }) => ReactElement, number]> = {
  steps: [Steps, 108],
  run: [Ninja, 112],
  ride: [Ride, 24],
  swim: [Swim, 50],
  workouts: [Workouts, 72],
  protein: [Protein, 92],
  daily: [Daily, 90],
  weight: [Weight, 82],
  water: [Water, 82],
  cooking: [Cooking, 82],
  rings: [Rings, 86],
};

export function HabitArt({ kind, hero = false }: { kind: string; hero?: boolean }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(currentTheme() === "manga");
  }, []);
  const base = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  if (!on) return null;
  const ids: Ids = { tone: `${base}t`, fine: `${base}f`, hatch: `${base}h`, glow: `${base}g` };
  const [Art, top] = ART[kind] ?? [Focus, 75];
  return (
    <svg className={hero ? "habit-art" : `habit-art art-center art-${kind}`} viewBox={`0 ${top} 600 150`} preserveAspectRatio={hero ? "xMidYMid slice" : "xMidYMid meet"} aria-hidden="true" focusable="false">
      <Defs ids={ids} />
      <Art ids={ids} hero={hero} />
    </svg>
  );
}
