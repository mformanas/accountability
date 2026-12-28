"use client";

/**
 * The three running drawings he is choosing between, drawn in the comic theme's ink style on a 300 x 120 grid
 * with no background, so they sit on a strip's gray frame (HabitArt) or a library card.
 */

const INK = "#141414";

export function RunSpike() {
  return (
    <g>
  {[0, 1, 2, 3, 4, 5, 6].map((i) => (
    <line key={i} x1="0" y1={22 + i * 11} x2={40 + (i % 3) * 22} y2={22 + i * 11} stroke={INK} strokeWidth={1 + (i % 3)} opacity="0.75" />
  ))}
  {[[46, 96, 10], [30, 88, 7], [58, 104, 6]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#d8d8dd" stroke={INK} strokeWidth="2" />)}
  <g transform="rotate(-10 150 70)">
    <path d="M92,34 Q62,8 36,16 Q58,24 64,32 Q42,28 28,38 Q52,40 66,46 Q50,46 42,56 Q66,56 88,54 Z" fill="#f3f3f6" stroke={INK} strokeWidth="2.5" strokeLinejoin="round" />
    <path d="M84,90 L222,90 Q252,90 252,76 Q248,62 216,58 L178,48 Q160,26 136,22 L106,18 Q90,18 88,34 L80,70 Q74,84 84,90 Z" fill={INK} />
    <path d="M92,30 Q98,22 110,24" fill="none" stroke="#f3f3f6" strokeWidth="2.5" />
    <path d="M112,40 L160,82 M128,36 L178,78" stroke="#c9302f" strokeWidth="7" strokeLinecap="round" />
    <path d="M140,34 l10,-4 M150,42 l10,-4 M160,50 l10,-4" stroke="#f3f3f6" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M78,90 L252,90 Q258,92 254,99 L82,100 Q72,98 78,90 Z" fill="#f3f3f6" stroke={INK} strokeWidth="2.5" />
    {[160, 180, 200, 220, 238].map((x) => <polygon key={x} points={`${x},100 ${x + 8},100 ${x + 4},110`} fill={INK} />)}
    <path d="M214,64 Q238,68 244,78" fill="none" stroke="#f3f3f6" strokeWidth="2" opacity="0.8" />
  </g>
    </g>
  );
}

export function RunSerpent() {
  return (
    <g>
  {[0, 1, 2, 3, 4].map((i) => (
    <line key={i} x1={0} y1={20 + i * 8} x2={60 + i * 14} y2={20 + i * 8} stroke={INK} strokeWidth="1.5" opacity="0.6" />
  ))}
  <path d="M-10,118 C60,118 70,60 130,64 S200,104 236,58" fill="none" stroke={INK} strokeWidth="38" strokeLinecap="round" />
  <path d="M-10,118 C60,118 70,60 130,64 S200,104 236,58" fill="none" stroke="#c9302f" strokeWidth="30" strokeLinecap="round" />
  <path d="M-10,110 C60,110 70,52 130,56 S200,96 236,50" fill="none" stroke="#f3f3f6" strokeWidth="2.2" strokeDasharray="10 7" />
  <path d="M-10,126 C60,126 70,68 130,72 S200,112 236,66" fill="none" stroke="#f3f3f6" strokeWidth="2.2" strokeDasharray="10 7" />
  <path d="M224,42 Q246,22 276,30 Q296,36 292,52 L266,56 L290,62 Q288,76 262,78 Q236,80 226,66 Z" fill="#c9302f" stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />
  <circle cx="258" cy="40" r="6" fill="#f3f3f6" stroke={INK} strokeWidth="2.5" />
  <circle cx="260" cy="40" r="2.5" fill={INK} />
  {[270, 278, 286].map((x) => <polygon key={x} points={`${x},56 ${x + 5},56 ${x + 2.5},50`} fill="#f3f3f6" stroke={INK} strokeWidth="1" />)}
  <path d="M268,59 Q286,66 300,58 M284,62 Q296,76 300,80" fill="none" stroke="#f3f3f6" strokeWidth="3" />
  <path d="M232,34 l-6,-12 M244,28 l-2,-13" stroke={INK} strokeWidth="3" strokeLinecap="round" />
    </g>
  );
}

export function RunWatch() {
  return (
    <g>
  {[0, 1, 2, 3, 4, 5].map((i) => (
    <line key={i} x1={20} y1={24 + i * 12} x2={110 + (i % 3) * 16} y2={24 + i * 12} stroke={INK} strokeWidth={1 + (i % 2)} opacity="0.75" />
  ))}
  <ellipse cx="190" cy="112" rx="60" ry="5" fill={INK} opacity="0.35" />
  <path d="M176,80 L150,98 L128,96" fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
  <path d="M200,80 L214,100 L236,104" fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
  <path d="M120,92 q4,-8 14,-4 l2,10 q-14,4 -16,-6 z" fill="#c9302f" stroke={INK} strokeWidth="2" />
  <path d="M232,96 q12,-4 18,4 l-2,8 q-14,2 -18,-4 z" fill="#c9302f" stroke={INK} strokeWidth="2" />
  <rect x="182" y="10" width="14" height="10" fill={INK} />
  <line x1="210" y1="20" x2="218" y2="12" stroke={INK} strokeWidth="5" strokeLinecap="round" />
  <circle cx="189" cy="52" r="34" fill="#f3f3f6" stroke={INK} strokeWidth="5" />
  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => {
    const a = (i / 12) * Math.PI * 2;
    return <line key={i} x1={189 + Math.cos(a) * 26} y1={52 + Math.sin(a) * 26} x2={189 + Math.cos(a) * 30} y2={52 + Math.sin(a) * 30} stroke={INK} strokeWidth={i % 3 ? 1.5 : 3} />;
  })}
  <path d="M189,52 L189,30" stroke="#c9302f" strokeWidth="4" strokeLinecap="round" />
  <path d="M189,52 L203,60" stroke={INK} strokeWidth="3" strokeLinecap="round" />
  <circle cx="189" cy="52" r="4" fill={INK} />
  <path d="M228,30 q6,6 0,10 q-6,-4 0,-10 z M236,46 q5,5 0,8 q-5,-3 0,-8 z" fill="#f3f3f6" stroke={INK} strokeWidth="1.5" />
    </g>
  );
}

export const RUN_ART: Record<string, () => React.ReactElement> = { spike: RunSpike, serpent: RunSerpent, watch: RunWatch };
