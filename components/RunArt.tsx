"use client";

/**
 * The running art he chose (Dec 28): an abstract, fluid ink ninja running right across a warm sun, drawn the way the
 * swim art is: a bold ink silhouette with screentone, a glow and one accent stroke in the habit's color (--tc), paper
 * highlights, and a few parts that move. Drawn in HabitArt's own 600-wide space (rows 112 to 262).
 */

type Ids = { tone: string; fine: string; hatch: string; glow: string };
const INK = "#111114";
const PAPER = "#f3f3f6";

/** The ninja himself: arms, legs in two stride poses (.art-legA, .art-legB), body, scarf and head. Shared by the running
 *  banner and the guide (components/NinjaGuide.tsx), so he is the same everywhere. Feet at y 253, x 104 to 434. */
export function NinjaFigure({ tone, smear = false }: { tone?: string; smear?: boolean }) {
  const body = "M404,146 C392,170 362,192 334,208 C300,214 250,200 200,186 C170,178 140,176 104,172 C146,160 190,158 230,156 C280,154 330,140 360,124 C378,114 396,116 404,128 Z";
  const legA = (
    <>
      <path d="M326,196 C346,198 364,204 374,212 C370,226 362,236 356,250 C351,238 351,228 354,221 C344,217 330,215 316,210 Z" fill={INK} />
      <path d="M332,204 C312,214 296,222 280,227 C266,231 250,235 234,233 C249,226 264,220 275,214 C291,206 305,198 318,193 Z" fill={INK} />
    </>
  );
  const legB = (
    <>
      <path d="M326,196 C341,206 351,218 357,228 C365,234 375,238 388,240 C374,243 361,243 350,239 C343,229 333,219 316,210 Z" fill={INK} />
      <path d="M332,204 C319,218 307,231 297,241 C291,247 284,251 274,253 C279,243 285,234 291,226 C299,214 307,204 318,193 Z" fill={INK} />
    </>
  );
  return (
    <>
        {/* far arm, behind the body */}
        <path d="M392,144 C360,140 320,143 276,148 C314,152 350,157 386,160 Z" fill={INK} opacity="0.85" />
        {/* legs in a sprint stride, swapping each step, with a faint smear of the other pose */}
        {smear && <g opacity="0.2" transform="translate(-10 0)">{legB}</g>}
        <g className="art-legA">{legA}</g>
        <g className="art-legB">{legB}</g>
        {/* the flowing body and tail, with its halftone shadow */}
        <path d={body} fill={INK} />
        {tone && <path d={body} fill={tone} opacity="0.25" transform="translate(6,4)" />}
        {/* accent scarf streaming back */}
        <path className="art-acc art-flutter" d="M398,132 C360,118 320,128 280,120 C250,114 222,118 190,106 C220,128 250,129 280,133 C320,141 362,135 396,143 Z" fill="var(--tc)" />
        {/* near arm: a crescent swept straight back */}
        <path d="M400,130 C370,120 330,115 282,118 C320,127 356,138 394,147 Z" fill={INK} />
        {/* head and swept hair */}
        <circle cx="418" cy="124" r="16" fill={INK} />
        <path d="M412,110 C394,96 368,95 346,102 C368,106 386,113 402,123 Z" fill={INK} />
        {/* paper highlight contours, like the swim art */}
        <path d="M398,121 C372,132 332,148 282,157 C240,164 190,166 140,171" fill="none" stroke={PAPER} strokeWidth="2" strokeLinecap="round" opacity="0.75" />
        <path d="M398,140 C380,166 356,186 332,200" fill="none" stroke={PAPER} strokeWidth="1.5" strokeLinecap="round" opacity="0.5" />
        <path d="M370,124 C340,121 310,120 290,121" fill="none" stroke={PAPER} strokeWidth="1.5" strokeLinecap="round" opacity="0.6" />
        <path d="M422,119 l10,2" stroke={PAPER} strokeWidth="3" strokeLinecap="round" />
    </>
  );
}

/** The ninja run, abstract and fluid, drawn in the same language as the swim, bike and workout art:
 *  one flowing ink mass (body sweeping back into a comet tail), crescent arms swept back, curved filled legs in a
 *  sprint stride, a glowing accent scarf, halftone shadow, paper highlight contours and spray. Runs right across a sun. */
export function Ninja({ ids, hero = false }: { ids: Ids; hero?: boolean }) {
  const sun = `${ids.glow}-sun`;
  const ground = `${ids.glow}-ground`;
  const groundLine = `${ids.glow}-gline`;
  // The Home strip only shows about y 131 to 194, so there the whole scene is drawn smaller and higher.
  const place = hero ? "translate(-10 16)" : "translate(300 187) scale(0.8) translate(-300 -176)";
  return (
    <>
      <defs>
        <linearGradient id={ground} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor={INK} stopOpacity="0" />
          <stop offset="0.2" stopColor={INK} stopOpacity="0.9" />
          <stop offset="0.8" stopColor={INK} stopOpacity="0.9" />
          <stop offset="1" stopColor={INK} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={groundLine} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor={PAPER} stopOpacity="0" />
          <stop offset="0.3" stopColor={PAPER} stopOpacity="0.6" />
          <stop offset="0.7" stopColor={PAPER} stopOpacity="0.6" />
          <stop offset="1" stopColor={PAPER} stopOpacity="0" />
        </linearGradient>
        <radialGradient id={sun} cx="0.5" cy="0.45" r="0.6">
          <stop offset="0" stopColor="#ffd6a6" />
          <stop offset="0.55" stopColor="#ff9a52" />
          <stop offset="1" stopColor="#e8452c" />
        </radialGradient>
      </defs>
      <g transform={place} className="ninja-run">
        {/* the sun sits on the horizon behind him (Dec 29: grounded, so he no longer floats) */}
        <circle className="art-breathe" cx="400" cy="214" r="58" fill={`url(#${sun})`} />
        {[222, 233, 243].map((y, i) => <rect key={y} x="330" y={y} width="140" height={2 + i * 1.5} fill="#8e0b24" opacity="0.8" />)}
        <ellipse cx="320" cy="176" rx="190" ry="80" fill={`url(#${ids.glow})`} opacity="0.6" />
        {/* Dec 29: taps on the Running banner speed him up, then he shoots off and comes back (see .ninja-dash) */}
        <g className="ninja-dash">
        <g className="art-streak">
          {[[120, 150, 2], [138, 110, 3], [226, 130, 2.5], [240, 90, 2]].map(([y, len, w], i) => (
            <path key={i} d={`M${250 - i * 6},${y - w} L${250 - i * 6 - len},${y} L${250 - i * 6},${y + w} Z`} fill={INK} opacity="0.7" />
          ))}
        </g>
        <g className="art-bob ninja-bob art-figure">
          <NinjaFigure tone={`url(#${ids.tone})`} smear />
        </g>
        </g>
        {/* the ground: a horizon line he runs on, with a darker band below that hides the sun's lower half */}
        <rect x="-60" y="253" width="760" height="22" fill={`url(#${ground})`} />
        <rect x="-60" y="253" width="760" height="2" fill={`url(#${groundLine})`} />
        <g className="art-streak">{[[150, 70], [300, 50], [470, 60]].map(([x, len], i) => <rect key={i} x={x} y={259 + (i % 2) * 5} width={len} height="1.6" fill={PAPER} opacity="0.35" />)}</g>
        {/* dust kicked up where the feet strike the ground */}
        {Array.from({ length: 16 }, (_, i) => (
          <circle key={i} className="art-step" style={{ animationDelay: `${(i % 5) * 0.08}s`, animationDuration: "0.6s" }} cx={(250 - (i % 8) * 14 + Math.sin(i * 2.1) * 6).toFixed(1)} cy={(246 + Math.cos(i * 1.7) * 6).toFixed(1)} r={(1 + (i % 3) * 1.1).toFixed(1)} fill={i % 4 === 0 ? "var(--tc)" : PAPER} />
        ))}
      </g>
    </>
  );
}
