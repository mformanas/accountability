"use client";

import { useEffect, useId, useState, type ReactElement } from "react";
import { currentTheme, isAnime } from "@/lib/theme";

/**
 * Anime background art for the manga theme's Home strips (version 10): one original painted scene per kind
 * of habit, drawn the way TV and film anime paint their backgrounds. That means gradient skies, cel-shaded
 * clouds with a lit top and a cool shadowed underside, flat shadow shapes, light bloom, lens flares and
 * sparkles. No characters and nothing from any series. Decoration only (aria-hidden). Nothing renders outside
 * the manga theme, so the current look is untouched. The scenes keep their focus on the right so the words
 * on the left stay readable; on a phone the left of each scene is cropped.
 */

type P = { id: (s: string) => string };

/** A four-point sparkle, the anime glint. */
const star = (r: number) => `M0,${-r} Q0,0 ${r},0 Q0,0 0,${r} Q0,0 ${-r},0 Q0,0 0,${-r} Z`;

function Sparkles({ pts, fill = "#ffffff" }: { pts: [number, number, number, number][]; fill?: string }) {
  return (
    <g>
      {pts.map(([x, y, r, d], i) => (
        <g key={i} transform={`translate(${x},${y})`}>
          <path className="aa-twinkle" d={star(r)} fill={fill} style={{ animationDelay: `${d}s` }} />
        </g>
      ))}
    </g>
  );
}

/** A cumulus cloud: lit tops over a cool shadowed base, cut with a hard cel edge. */
function Cloud({ p, k, x, y, s, lit = "#ffffff", shade = "#c9cdf2", drift = 0 }: { p: P; k: string; x: number; y: number; s: number; lit?: string; shade?: string; drift?: number }) {
  const puffs: [number, number, number][] = [[-60, 6, 26], [-30, -10, 34], [8, -20, 40], [46, -6, 32], [74, 8, 22], [0, 10, 30], [-40, 12, 22], [40, 12, 24]];
  const cid = p.id(`cl${k}`);
  return (
    <g className={drift ? "aa-drift" : undefined} style={drift ? { animationDuration: `${drift}s` } : undefined}>
      <g transform={`translate(${x},${y}) scale(${s})`}>
        <clipPath id={cid}>
          {puffs.map(([a, b, r], i) => <circle key={i} cx={a} cy={b} r={r} />)}
          <rect x="-70" y="6" width="150" height="26" rx="13" />
        </clipPath>
        <g clipPath={`url(#${cid})`}>
          <rect x="-110" y="-70" width="220" height="110" fill={shade} />
          {puffs.map(([a, b, r], i) => <circle key={i} cx={a - 6} cy={b - 9} r={r * 0.92} fill={lit} />)}
        </g>
      </g>
    </g>
  );
}

/** Sun with bloom and an anamorphic lens flare streak. */
function Sun({ p, x, y, r, core = "#fffbe8", glow = "#ffe3a3" }: { p: P; x: number; y: number; r: number; core?: string; glow?: string }) {
  return (
    <g>
      <radialGradient id={p.id("bloom")}>
        <stop offset="0" stopColor={core} stopOpacity="1" />
        <stop offset="0.25" stopColor={glow} stopOpacity="0.85" />
        <stop offset="1" stopColor={glow} stopOpacity="0" />
      </radialGradient>
      <linearGradient id={p.id("streak")} x1="0" x2="1">
        <stop offset="0" stopColor={core} stopOpacity="0" />
        <stop offset="0.5" stopColor={core} stopOpacity="0.9" />
        <stop offset="1" stopColor={core} stopOpacity="0" />
      </linearGradient>
      <circle className="aa-flare" cx={x} cy={y} r={r * 5} fill={`url(#${p.id("bloom")})`} />
      <circle cx={x} cy={y} r={r} fill={core} />
      <ellipse className="aa-flare" cx={x} cy={y} rx={r * 14} ry={r * 0.18} fill={`url(#${p.id("streak")})`} />
      <g className="aa-flare" opacity="0.5">
        <circle cx={x - r * 6} cy={y + r * 1.4} r={r * 0.9} fill={glow} opacity="0.35" />
        <circle cx={x - r * 9} cy={y + r * 2.1} r={r * 0.4} fill="#ffffff" opacity="0.45" />
        <circle cx={x - r * 12} cy={y + r * 2.8} r={r * 1.4} fill="none" stroke={glow} strokeWidth="1.5" opacity="0.4" />
      </g>
    </g>
  );
}

/** Steps: a hill road at golden hour, utility poles and wires, petals in the air. */
function Steps({ p }: { p: P }) {
  const poles = [[1185, 22, 7], [1092, 56, 5], [1036, 84, 3.6], [1004, 102, 2.6], [986, 112, 1.8]];
  return (
    <g>
      <linearGradient id={p.id("sky")} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#6c8cf0" />
        <stop offset="0.45" stopColor="#f6a6b8" />
        <stop offset="0.75" stopColor="#ffc98f" />
      </linearGradient>
      <rect width="1200" height="200" fill={`url(#${p.id("sky")})`} />
      <Cloud p={p} k="a" x={520} y={42} s={0.8} lit="#fff1e6" shade="#d79bb8" drift={40} />
      <Cloud p={p} k="b" x={820} y={30} s={0.55} lit="#fff1e6" shade="#d79bb8" drift={55} />
      <Sun p={p} x={960} y={118} r={16} core="#fffbe8" glow="#ffd08a" />
      <path d="M0,140 L60,128 L90,134 L150,120 L210,132 L260,118 L330,130 L400,116 L470,128 L540,114 L620,126 L700,118 L780,128 L860,120 L930,128 L1000,122 L1080,130 L1200,120 L1200,200 L0,200 Z" fill="#c98fb2" />
      <path d="M0,156 L80,146 L120,152 L200,140 L260,150 L340,138 L420,150 L500,142 L560,152 L640,140 L720,150 L800,144 L880,152 L960,146 L1200,148 L1200,200 L0,200 Z" fill="#9b6a92" />
      <path d="M980,120 L1200,176 L1200,200 L760,200 Z" fill="#6e5072" />
      <path d="M980,120 L1200,176 L1200,186 L1040,200 L980,200 Z" fill="#5a4060" />
      <path d="M980,120 L860,200" stroke="#ffe7c2" strokeWidth="3" strokeDasharray="14 12" opacity="0.8" />
      {poles.map(([x, top, w], i) => (
        <g key={i}>
          <rect x={x - w / 2} y={top} width={w} height={200 - top} fill="#3a2742" />
          <rect x={x - w * 3} y={top + w * 2} width={w * 6} height={w * 0.7} fill="#3a2742" />
        </g>
      ))}
      <path d="M1185,36 Q1140,58 1092,66 Q1062,82 1036,92 Q1018,104 1004,108 Q994,114 986,116 M1185,36 Q1000,40 -20,20" fill="none" stroke="#3a2742" strokeWidth="1.6" />
      <path d="M1185,44 Q1140,68 1092,72 Q1060,88 1036,96 M1185,44 Q980,52 -20,46" fill="none" stroke="#3a2742" strokeWidth="1.2" />
      {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
        <ellipse key={i} className="aa-petal" cx={560 + i * 82} cy={-10} rx="4.5" ry="2.6" fill="#ffd3e2" style={{ animationDelay: `${(i * 0.9) % 6}s`, animationDuration: `${5 + (i % 3)}s` }} />
      ))}
      <Sparkles pts={[[900, 60, 6, 0], [1120, 90, 4, 0.8], [760, 100, 5, 1.6]]} />
    </g>
  );
}

/** Workouts: a gym at dusk, light shafts through tall windows onto a barbell, dust in the light. */
function Workouts({ p }: { p: P }) {
  const plate = (x: number, h: number, w: number) => (
    <g>
      <rect x={x - w / 2} y={150 - h / 2} width={w} height={h} rx={w * 0.35} fill="#1c1538" />
      <rect x={x - w / 2} y={150 - h / 2} width={w * 0.35} height={h} rx={w * 0.2} fill="#a98cff" />
      <rect x={x - w / 2 + w * 0.12} y={150 - h / 2 + 8} width="2" height={h * 0.45} fill="#ffffff" opacity="0.8" />
    </g>
  );
  return (
    <g>
      <linearGradient id={p.id("wall")} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#1e1748" />
        <stop offset="1" stopColor="#4a2f9a" />
      </linearGradient>
      <linearGradient id={p.id("ray")} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ffe9fb" stopOpacity="0.75" />
        <stop offset="1" stopColor="#ffe9fb" stopOpacity="0" />
      </linearGradient>
      <rect width="1200" height="200" fill={`url(#${p.id("wall")})`} />
      <rect y="128" width="1200" height="72" fill="#2a1f5e" />
      <rect y="128" width="1200" height="3" fill="#6d55d6" opacity="0.6" />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={860 + i * 110} y="10" width="80" height="92" fill="#fbe7ff" />
          <rect x={898 + i * 110} y="10" width="4" height="92" fill="#4a2f9a" />
          <rect x={860 + i * 110} y="52" width="80" height="4" fill="#4a2f9a" />
          <rect x={860 + i * 110} y="10" width="80" height="92" fill="none" stroke="#2a1f5e" strokeWidth="6" />
        </g>
      ))}
      <g className="aa-rays">
        <path d="M860,102 L1190,102 L1080,200 L640,200 Z" fill={`url(#${p.id("ray")})`} />
        <path d="M870,20 L940,20 L700,200 L600,200 Z" fill={`url(#${p.id("ray")})`} opacity="0.5" />
      </g>
      <ellipse cx="960" cy="186" rx="200" ry="10" fill="#120c2c" opacity="0.6" />
      <rect x="770" y="147" width="380" height="6" rx="3" fill="#cfc6ff" />
      <rect x="770" y="147" width="380" height="2" fill="#ffffff" opacity="0.8" />
      {plate(820, 74, 22)}
      {plate(848, 58, 16)}
      {plate(1100, 74, 22)}
      {plate(1072, 58, 16)}
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
        <circle key={i} className="aa-float" cx={700 + ((i * 97) % 420)} cy={110 + ((i * 37) % 70)} r={1.2 + (i % 3) * 0.6} fill="#fff4ff" style={{ animationDelay: `${(i * 0.7) % 5}s` }} />
      ))}
      <Sparkles pts={[[1100, 113, 7, 0.3], [820, 113, 5, 1.2], [960, 148, 4, 0.7]]} />
    </g>
  );
}

/** Run: a stadium track at sunset, lanes rushing to the horizon, the sun flaring on the bend. */
function Run({ p }: { p: P }) {
  const vx = 1010;
  const vy = 118;
  return (
    <g>
      <linearGradient id={p.id("sky")} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#2c2770" />
        <stop offset="0.45" stopColor="#d9466f" />
        <stop offset="0.6" stopColor="#ffb46b" />
      </linearGradient>
      <linearGradient id={p.id("track")} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#ff8a5c" />
        <stop offset="1" stopColor="#a8293a" />
      </linearGradient>
      <rect width="1200" height="200" fill={`url(#${p.id("sky")})`} />
      <Cloud p={p} k="a" x={640} y={40} s={0.7} lit="#ffd2c4" shade="#9a3f7a" drift={45} />
      <Sun p={p} x={vx} y={vy - 4} r={20} core="#fff4d6" glow="#ffb36b" />
      <path d="M0,118 L0,100 L120,98 L130,86 L260,86 L270,98 L520,96 L530,84 L700,84 L710,96 L1200,98 L1200,118 Z" fill="#5a1e4a" />
      {[60, 340, 620, 1150].map((x, i) => (
        <g key={i}>
          <rect x={x} y="40" width="3" height="60" fill="#5a1e4a" />
          <rect x={x - 12} y="34" width="27" height="8" rx="2" fill="#fff1d6" />
          <circle className="aa-flare" cx={x + 1.5} cy="38" r="16" fill="#fff1d6" opacity="0.35" />
        </g>
      ))}
      <rect y={vy} width="1200" height={200 - vy} fill={`url(#${p.id("track")})`} />
      {[-900, -500, -150, 180, 500, 820, 1150, 1500, 1900].map((x, i) => (
        <path key={i} d={`M${vx},${vy} L${x},200`} stroke="#fff6ec" strokeWidth={i % 4 === 0 ? 2 : 3} opacity="0.85" />
      ))}
      <path d={`M0,${vy} L1200,${vy}`} stroke="#ffe3b8" strokeWidth="2" />
      <g className="aa-streak">
        {[[300, 140, 260], [80, 162, 320], [520, 182, 240], [180, 120, 180]].map(([x, y, w], i) => (
          <rect key={i} x={x} y={y} width={w} height="2.5" rx="1.25" fill="#ffffff" opacity="0.7" />
        ))}
      </g>
      <Sparkles pts={[[1080, 70, 6, 0.2], [900, 60, 4, 1.1]]} fill="#fff4d6" />
    </g>
  );
}

/** Ride: a coast road under summer clouds, the rail rushing past a bicycle with spinning wheels. */
function Ride({ p }: { p: P }) {
  const wheel = (cx: number) => (
    <g>
      <circle cx={cx} cy="150" r="30" fill="none" stroke="#1d2b3a" strokeWidth="5" />
      <circle cx={cx} cy="150" r="30" fill="none" stroke="#7fe3d4" strokeWidth="1.5" strokeDasharray="20 70" opacity="0.9" />
      <g className="aa-spin">
        {[0, 30, 60, 90, 120, 150].map((a) => (
          <line key={a} x1={cx + Math.cos((a * Math.PI) / 180) * 28} y1={150 + Math.sin((a * Math.PI) / 180) * 28} x2={cx - Math.cos((a * Math.PI) / 180) * 28} y2={150 - Math.sin((a * Math.PI) / 180) * 28} stroke="#cfd8e0" strokeWidth="1" />
        ))}
      </g>
      <circle cx={cx} cy="150" r="4" fill="#1d2b3a" />
    </g>
  );
  return (
    <g>
      <linearGradient id={p.id("sky")} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#2f7fe0" />
        <stop offset="0.5" stopColor="#8fd0ff" />
        <stop offset="0.62" stopColor="#e6fbff" />
      </linearGradient>
      <rect width="1200" height="200" fill={`url(#${p.id("sky")})`} />
      <Cloud p={p} k="a" x={760} y={58} s={1.15} lit="#ffffff" shade="#b8cdf2" drift={60} />
      <Cloud p={p} k="b" x={1080} y={40} s={0.75} lit="#ffffff" shade="#b8cdf2" drift={70} />
      <Cloud p={p} k="c" x={470} y={36} s={0.55} lit="#ffffff" shade="#b8cdf2" drift={80} />
      <rect y="112" width="1200" height="18" fill="#1f7fb0" />
      <rect y="112" width="1200" height="3" fill="#bdf1ff" opacity="0.8" />
      <Sparkles pts={[[700, 120, 4, 0], [860, 118, 3, 0.6], [980, 122, 4, 1.2], [1120, 119, 3, 1.8], [560, 121, 3, 0.9]]} />
      <path d="M0,130 L1200,130 L1200,150 L0,158 Z" fill="#5cc28d" />
      <path d="M0,150 L1200,142 L1200,150 L0,158 Z" fill="#3f9a72" />
      <rect y="158" width="1200" height="42" fill="#4a5466" />
      <path d="M0,186 L1200,182" stroke="#f4f7fa" strokeWidth="3" />
      <g className="aa-scroll">
        <rect x="0" y="134" width="1400" height="4" fill="#e9eef3" />
        <rect x="0" y="138" width="1400" height="2" fill="#9aa6b4" />
        {Array.from({ length: 24 }, (_, i) => (
          <rect key={i} x={i * 60} y="134" width="5" height="26" fill="#d3dbe4" />
        ))}
      </g>
      <ellipse cx="985" cy="182" rx="80" ry="6" fill="#2a3240" opacity="0.6" />
      {wheel(935)}
      {wheel(1035)}
      <path d="M935,150 L968,150 L1000,114 L960,114 Z M968,150 L952,108 M1000,114 L1035,150 M1000,114 L996,100" fill="none" stroke="#2a9d8f" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M968,150 L1000,114 M960,114 L1000,114" fill="none" stroke="#b6fff3" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M942,106 L962,106" stroke="#1d2b3a" strokeWidth="5" strokeLinecap="round" />
      <path d="M990,100 L1008,96" stroke="#1d2b3a" strokeWidth="4" strokeLinecap="round" />
      <circle cx="968" cy="150" r="7" fill="none" stroke="#1d2b3a" strokeWidth="3" />
    </g>
  );
}

/** Swim: a pool from above, light dancing on the floor, the lane rope bobbing, sun glints on the water. */
function Swim({ p }: { p: P }) {
  return (
    <g>
      <linearGradient id={p.id("water")} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#0a5db8" />
        <stop offset="1" stopColor="#2cc4f0" />
      </linearGradient>
      <pattern id={p.id("caustic")} width="90" height="46" patternUnits="userSpaceOnUse">
        <path d="M0,23 C15,8 30,38 45,23 C60,8 75,38 90,23 M22,0 C30,14 14,30 22,46 M67,0 C75,14 59,30 67,46" fill="none" stroke="#c8f6ff" strokeWidth="2.2" opacity="0.55" />
      </pattern>
      <rect width="1200" height="200" fill={`url(#${p.id("water")})`} />
      <g className="aa-caustic">
        <rect x="-90" y="-46" width="1400" height="300" fill={`url(#${p.id("caustic")})`} />
      </g>
      <rect y="52" width="1200" height="12" fill="#063f86" opacity="0.6" />
      <rect x="1150" y="40" width="12" height="36" fill="#063f86" opacity="0.6" />
      <g className="aa-bob">
        {Array.from({ length: 40 }, (_, i) => (
          <g key={i}>
            <ellipse cx={i * 32 + 10} cy="134" rx="13" ry="7" fill={i % 6 < 3 ? "#ffffff" : "#ff5a6e"} />
            <ellipse cx={i * 32 + 6} cy="131" rx="6" ry="2" fill="#ffffff" opacity="0.8" />
            <ellipse cx={i * 32 + 12} cy="138" rx="10" ry="3" fill="#0a3f80" opacity="0.25" />
          </g>
        ))}
      </g>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <circle key={i} className="aa-rise" cx={900 + i * 40} cy="190" r={2 + (i % 3)} fill="none" stroke="#e8fcff" strokeWidth="1.5" style={{ animationDelay: `${i * 0.6}s` }} />
      ))}
      <Sparkles pts={[[820, 90, 7, 0], [960, 70, 5, 0.5], [1080, 100, 8, 1], [740, 170, 5, 1.5], [1150, 170, 6, 0.8], [640, 100, 4, 1.8]]} />
    </g>
  );
}

/** Protein: the anime food shot, a glossy fried egg on a plate with steam and sparkles. */
function Protein({ p }: { p: P }) {
  return (
    <g>
      <radialGradient id={p.id("bg")} cx="0.8" cy="0.5" r="0.7">
        <stop offset="0" stopColor="#fff3c4" />
        <stop offset="0.35" stopColor="#ffc24d" />
        <stop offset="1" stopColor="#e07a12" />
      </radialGradient>
      <rect width="1200" height="200" fill={`url(#${p.id("bg")})`} />
      <g className="aa-turn" style={{ transformOrigin: "960px 110px" }}>
        {Array.from({ length: 18 }, (_, i) => {
          const a = (i / 18) * Math.PI * 2;
          const b = a + 0.09;
          return <path key={i} d={`M960,110 L${960 + Math.cos(a) * 700},${110 + Math.sin(a) * 700} L${960 + Math.cos(b) * 700},${110 + Math.sin(b) * 700} Z`} fill="#fff6d6" opacity="0.22" />;
        })}
      </g>
      <ellipse cx="960" cy="160" rx="190" ry="36" fill="#b85c0e" opacity="0.35" />
      <ellipse cx="960" cy="150" rx="180" ry="40" fill="#fffaf2" />
      <ellipse cx="960" cy="156" rx="180" ry="34" fill="#efe3d6" />
      <ellipse cx="960" cy="146" rx="128" ry="26" fill="#fffaf2" />
      <path d="M860,140 C850,118 890,104 930,108 C960,96 1010,100 1040,116 C1070,128 1060,152 1030,158 C990,168 930,166 895,160 C870,156 864,150 860,140 Z" fill="#ffffff" />
      <path d="M864,146 C880,160 930,166 990,164 C1030,162 1058,152 1060,140 C1062,156 1040,164 1000,168 C950,172 890,166 864,146 Z" fill="#eadfcf" />
      <g className="aa-wobble">
        <circle cx="966" cy="126" r="30" fill="#ffae00" />
        <path d="M940,138 A30,30 0 0 0 994,136 A34,30 0 0 1 940,138 Z" fill="#f07c00" />
        <ellipse cx="955" cy="114" rx="11" ry="6" fill="#ffffff" opacity="0.9" transform="rotate(-20 955 114)" />
        <circle cx="976" cy="112" r="2.5" fill="#ffffff" />
      </g>
      {[0, 1, 2].map((i) => (
        <path key={i} className="aa-steam" d={`M${920 + i * 40},96 C${910 + i * 40},80 ${935 + i * 40},68 ${922 + i * 40},50 C${912 + i * 40},38 ${930 + i * 40},26 ${924 + i * 40},14`} fill="none" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" opacity="0.7" style={{ animationDelay: `${i * 0.8}s` }} />
      ))}
      <Sparkles pts={[[1050, 92, 10, 0], [870, 110, 7, 0.7], [1100, 150, 6, 1.3], [780, 80, 5, 0.4], [1150, 60, 8, 1]]} />
    </g>
  );
}

/** Cooking: a pan over a blue flame in a warm kitchen glow, steam curling up. */
function Cooking({ p }: { p: P }) {
  return (
    <g>
      <radialGradient id={p.id("bg")} cx="0.8" cy="0.6" r="0.7">
        <stop offset="0" stopColor="#ffd9b8" />
        <stop offset="1" stopColor="#b8432c" />
      </radialGradient>
      <rect width="1200" height="200" fill={`url(#${p.id("bg")})`} />
      <rect y="160" width="1200" height="40" fill="#5a2a22" />
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} className="aa-flicker" d={`M${900 + i * 30},166 Q${892 + i * 30},150 ${900 + i * 30},138 Q${908 + i * 30},150 ${900 + i * 30},166 Z`} fill="#4fb3ff" style={{ animationDelay: `${i * 0.15}s` }} />
      ))}
      <ellipse cx="960" cy="132" rx="110" ry="18" fill="#1f1a22" />
      <ellipse cx="960" cy="126" rx="100" ry="13" fill="#3a3340" />
      <rect x="1060" y="122" width="110" height="10" rx="5" fill="#1f1a22" />
      <path d="M880,124 Q960,110 1040,124" stroke="#9c92a8" strokeWidth="2" fill="none" />
      {[0, 1, 2].map((i) => (
        <path key={i} className="aa-steam" d={`M${920 + i * 40},110 C${910 + i * 40},94 ${935 + i * 40},80 ${922 + i * 40},60 C${912 + i * 40},48 ${930 + i * 40},34 ${924 + i * 40},20`} fill="none" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" opacity="0.7" style={{ animationDelay: `${i * 0.8}s` }} />
      ))}
      <Sparkles pts={[[1040, 80, 7, 0], [860, 90, 5, 0.8]]} />
    </g>
  );
}

/** Anything else: an open summer sky. */
function Sky({ p }: { p: P }) {
  return (
    <g>
      <linearGradient id={p.id("sky")} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#3a7fe6" />
        <stop offset="1" stopColor="#d9f3ff" />
      </linearGradient>
      <rect width="1200" height="200" fill={`url(#${p.id("sky")})`} />
      <Cloud p={p} k="a" x={820} y={90} s={1.2} drift={60} />
      <Cloud p={p} k="b" x={1080} y={60} s={0.7} drift={70} />
      <Sun p={p} x={1000} y={40} r={14} />
      <Sparkles pts={[[900, 50, 6, 0], [1120, 130, 5, 1]]} />
    </g>
  );
}

const SCENES: Record<string, (props: { p: P }) => ReactElement> = {
  steps: Steps,
  workouts: Workouts,
  run: Run,
  ride: Ride,
  swim: Swim,
  protein: Protein,
  cooking: Cooking,
};

export function AnimeArt({ kind }: { kind: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(currentTheme() === "manga" && isAnime()), []);
  const raw = useId().replace(/[^a-zA-Z0-9]/g, "");
  if (!on) return null;
  const p: P = { id: (s) => `aa${raw}${s}` };
  const Scene = SCENES[kind] ?? Sky;
  return (
    <svg className="habit-art anime-art" data-kind={kind} viewBox="0 0 1200 200" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false">
      <Scene p={p} />
    </svg>
  );
}
