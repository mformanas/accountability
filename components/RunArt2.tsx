"use client";

import type { ReactElement } from "react";

/**
 * Six more running directions for the comic theme, drawn the way the swim art is: a bold ink silhouette with
 * screentone, a glow and one accent stroke in the habit's color (--tc), paper highlights, and a few parts that
 * move. Drawn in HabitArt's own 600-wide space; the run art shows rows 112 to 262, and the Home strip shows
 * roughly 140 to 235 of that, so each focal point sits there.
 */

export type Ids = { tone: string; fine: string; hatch: string; glow: string };
const INK = "#111114";
const PAPER = "#f3f3f6";

function speed(x0: number, x1: number, y0: number, y1: number, n: number, seed = 1) {
  const out: ReactElement[] = [];
  for (let i = 0; i < n; i++) {
    const y = y0 + ((y1 - y0) * i) / (n - 1);
    const len = (x1 - x0) * (0.45 + 0.55 * Math.abs(Math.sin(i * 7.3 + seed)));
    const w = 1 + (Math.abs(Math.sin(i * 3.1 + seed)) * 3);
    out.push(<rect key={i} x={x1 - len} y={y} width={len} height={w} fill={i % 5 === 2 ? PAPER : INK} opacity={i % 5 === 2 ? 0.8 : 0.7} />);
  }
  return out;
}

/** A. Dust spirit: a little ink creature sprinting so fast its legs are a blur wheel, the old comic shorthand. */
function Blur({ ids }: { ids: Ids }) {
  return (
    <>
      <ellipse cx="320" cy="190" rx="190" ry="90" fill={`url(#${ids.glow})`} opacity="0.7" />
      <g className="art-streak">{speed(20, 250, 150, 232, 12, 2)}</g>
      {[[170, 214, 16], [140, 206, 11], [118, 220, 8], [200, 226, 10]].map(([x, y, r], i) => (
        <circle key={i} className="art-step" style={{ animationDelay: `${i * 0.2}s` }} cx={x} cy={y} r={r} fill={PAPER} stroke={INK} strokeWidth="2" />
      ))}
      <g transform="translate(318 222)">
        <g className="art-spin" style={{ animationDuration: "0.35s" }}>
          {[0, 60, 120, 180, 240, 300].map((a) => (
            <path key={a} d="M0,-26 A26,26 0 0 1 22,-13" transform={`rotate(${a})`} fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />
          ))}
          <ellipse cx="24" cy="-6" rx="9" ry="5" fill="var(--tc)" stroke={INK} strokeWidth="2" />
          <ellipse cx="-22" cy="10" rx="9" ry="5" fill="var(--tc)" stroke={INK} strokeWidth="2" />
        </g>
        <circle r="30" fill="none" stroke={PAPER} strokeWidth="1.5" strokeDasharray="4 8" opacity="0.7" />
      </g>
      <g className="art-bob">
        <path d="M268,178 C262,140 296,122 330,126 C372,130 384,160 376,188 C370,206 346,212 318,210 C290,208 272,198 268,178 Z" fill={INK} />
        <path d="M268,178 C262,140 296,122 330,126 C372,130 384,160 376,188 C370,206 346,212 318,210 C290,208 272,198 268,178 Z" fill={`url(#${ids.tone})`} opacity="0.3" transform="translate(4 3)" />
        <path d="M290,132 C300,118 310,112 318,104 M306,128 C318,114 330,110 340,100" stroke={INK} strokeWidth="5" strokeLinecap="round" />
        <ellipse cx="332" cy="160" rx="14" ry="17" fill={PAPER} />
        <ellipse cx="358" cy="162" rx="11" ry="15" fill={PAPER} />
        <circle cx="338" cy="163" r="6" fill={INK} />
        <circle cx="362" cy="165" r="5" fill={INK} />
        <path d="M318,140 L344,148 M350,148 L370,144" stroke={PAPER} strokeWidth="4" strokeLinecap="round" />
        <path d="M334,186 Q352,198 370,184" fill={PAPER} stroke={INK} strokeWidth="2" />
        <path d="M282,150 q-6,10 0,14 q6,-4 0,-14 z" fill={PAPER} />
        <path d="M282,186 C268,184 256,174 250,162" fill="none" stroke="var(--tc)" strokeWidth="4" strokeLinecap="round" className="art-acc" />
      </g>
    </>
  );
}

/** B. Long road: a road winding over the hills toward a rising sun, mile posts flicking past. */
function Road({ ids }: { ids: Ids }) {
  return (
    <>
      <circle className="art-pulse" cx="420" cy="168" r="70" fill={`url(#${ids.glow})`} />
      <circle cx="420" cy="168" r="30" fill="var(--tc)" className="art-acc" />
      <circle cx="420" cy="168" r="30" fill={`url(#${ids.fine})`} opacity="0.35" />
      <path d="M-20,200 C80,176 170,186 250,172 C330,160 380,178 460,174 C530,170 580,180 640,176 L640,320 L-20,320 Z" fill={INK} opacity="0.55" />
      <path d="M-20,222 C90,202 200,214 300,196 C380,184 470,206 640,196 L640,320 L-20,320 Z" fill={INK} />
      <path d="M-20,222 C90,202 200,214 300,196 C380,184 470,206 640,196 L640,320 L-20,320 Z" fill={`url(#${ids.tone})`} opacity="0.25" />
      <path d="M40,270 C150,262 210,240 260,224 C320,206 370,196 412,186 L428,186 C390,198 350,212 300,232 C240,256 190,268 130,280 Z" fill={PAPER} />
      <path d="M90,272 C170,262 230,240 290,222 C340,208 380,196 418,187" fill="none" stroke={INK} strokeWidth="3" strokeDasharray="14 12" />
      {[[150, 258, 20], [232, 236, 14], [300, 218, 10], [350, 206, 7], [386, 196, 5]].map(([x, y, h], i) => (
        <g key={i} className="art-step" style={{ animationDelay: `${(4 - i) * 0.18}s` }}>
          <rect x={x + 30} y={y - h * 2} width={h * 0.35} height={h * 2} fill={PAPER} stroke={INK} strokeWidth="1.5" />
          <rect x={x + 30 - h * 0.3} y={y - h * 2} width={h * 0.95} height={h * 0.55} fill="var(--tc)" stroke={INK} strokeWidth="1" />
        </g>
      ))}
      <g className="art-streak">{[150, 160, 172].map((y, i) => <rect key={i} x={480 - i * 40} y={y - 40} width={60 + i * 20} height="2" fill={PAPER} opacity="0.7" />)}</g>
    </>
  );
}

/** C. Cadence: footfalls in a left-right rhythm, each one kicking a spike into a racing stride line. */
function Beat({ ids }: { ids: Ids }) {
  const xs = [70, 130, 190, 250, 310, 370, 430, 490, 550];
  let d = "M20,196";
  xs.forEach((x, i) => {
    const up = i % 2 ? 34 : 48;
    d += ` L${x - 14},196 L${x - 6},${196 - up} L${x + 2},${214} L${x + 10},196`;
  });
  d += " L620,196";
  return (
    <>
      <ellipse cx="330" cy="190" rx="260" ry="70" fill={`url(#${ids.glow})`} opacity="0.55" />
      <line x1="0" y1="196" x2="620" y2="196" stroke={INK} strokeWidth="1.5" opacity="0.5" />
      {xs.map((x, i) => (
        <g key={i} className="art-step" style={{ animationDelay: `${i * 0.14}s` }} transform={`translate(${x} ${i % 2 ? 236 : 226}) rotate(90) scale(0.42)`}>
          <path d="M0,-30 C11,-30 14,-18 12,-6 C11,4 7,8 7,16 C7,26 3,31 -1,31 C-8,31 -10,25 -9,17 C-8,8 -12,1 -12,-8 C-12,-20 -9,-30 0,-30 Z" fill={INK} />
          <path d="M-7,-18 L7,-18 M-8,-9 L8,-9 M-5,10 L5,10" stroke={PAPER} strokeWidth="3" />
        </g>
      ))}
      <path d={d} fill="none" stroke={INK} strokeWidth="9" strokeLinejoin="round" />
      <path d={d} fill="none" stroke={PAPER} strokeWidth="3" strokeLinejoin="round" />
      <path d={d} fill="none" stroke="var(--tc)" strokeWidth="5" strokeLinejoin="round" strokeDasharray="120 900" className="art-acc art-trace" />
    </>
  );
}

/** D. Spike close-up: a sprint spike driving into the track, low and huge like the wheel, chips flying. */
function Spike({ ids }: { ids: Ids }) {
  return (
    <>
      {[...Array(9)].map((_, i) => (
        <line key={i} x1="640" y1="150" x2={-200 + i * 110} y2="330" stroke={INK} strokeWidth={1 + i * 0.4} opacity="0.55" />
      ))}
      <path d="M-20,236 L640,214 L640,330 L-20,330 Z" fill={`url(#${ids.fine})`} opacity="0.45" />
      <ellipse cx="320" cy="200" rx="230" ry="90" fill={`url(#${ids.glow})`} opacity="0.6" />
      <g className="art-wobble">
        <path d="M120,214 L470,214 Q540,214 548,190 Q546,166 490,156 L388,140 Q350,104 296,98 L216,94 Q170,92 160,126 L140,176 Q126,206 120,214 Z" fill={INK} />
        <path d="M120,214 L470,214 Q540,214 548,190 Q546,166 490,156 L388,140 Q350,104 296,98 L216,94 Q170,92 160,126 L140,176 Q126,206 120,214 Z" fill={`url(#${ids.tone})`} opacity="0.3" transform="translate(5 3)" />
        <path d="M206,110 L330,206 M240,104 L370,200" stroke="var(--tc)" strokeWidth="12" strokeLinecap="round" className="art-acc" />
        <path d="M290,108 l18,-8 M306,122 l18,-8 M322,136 l18,-8 M338,150 l18,-8" stroke={PAPER} strokeWidth="4" strokeLinecap="round" />
        <path d="M168,112 Q180,100 210,100" fill="none" stroke={PAPER} strokeWidth="3" />
        <path d="M478,166 Q530,172 540,188" fill="none" stroke={PAPER} strokeWidth="3" />
        <path d="M112,214 L552,214 Q560,218 554,230 L118,232 Q104,228 112,214 Z" fill={PAPER} stroke={INK} strokeWidth="3" />
        {[330, 370, 410, 450, 490, 528].map((x) => <polygon key={x} points={`${x},232 ${x + 14},232 ${x + 7},250`} fill={INK} />)}
      </g>
      <g className="art-bob">
        {[[560, 236, 0], [584, 222, 30], [600, 246, 60], [548, 252, 15], [612, 230, 80]].map(([x, y, r], i) => (
          <polygon key={i} points="0,-6 7,0 2,7 -6,3" transform={`translate(${x} ${y}) rotate(${r}) scale(${1 + (i % 3) * 0.4})`} fill={i % 2 ? PAPER : "var(--tc)"} stroke={INK} strokeWidth="1" />
        ))}
      </g>
    </>
  );
}

/** E. DASH!!: the sound of running as lettering, leaning into the wind on a field of speed lines. */
function Dash({ ids }: { ids: Ids }) {
  const letters = ["D", "A", "S", "H", "!", "!"];
  return (
    <>
      <g className="art-streak">{speed(0, 640, 132, 252, 22, 4)}</g>
      <ellipse cx="320" cy="190" rx="220" ry="70" fill={`url(#${ids.glow})`} opacity="0.6" />
      <g transform="skewX(-14)" fontFamily="Bangers, Impact, sans-serif" fontSize="104">
        {letters.map((c, i) => {
          const x = 220 + i * (c === "!" ? 34 : 60);
          return (
            <g key={i} className="art-bob" style={{ animationDelay: `${i * 0.12}s` }}>
              <text x={x + 7} y="238" fill="var(--tc)" stroke={INK} strokeWidth="6" paintOrder="stroke">{c}</text>
              <text x={x} y="232" fill={PAPER} stroke={INK} strokeWidth="7" paintOrder="stroke">{c}</text>
              <text x={x} y="232" fill={`url(#${ids.fine})`} opacity="0.25">{c}</text>
            </g>
          );
        })}
      </g>
    </>
  );
}

/** F. Finish tape: the moment the tape snaps, both halves whipping back, a burst and confetti. */
function Tape({ ids }: { ids: Ids }) {
  const burst = Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2;
    const r = i % 2 ? 22 : 46;
    return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`;
  }).join(" ");
  return (
    <>
      <ellipse cx="335" cy="185" rx="200" ry="90" fill={`url(#${ids.glow})`} opacity="0.65" />
      {[...Array(24)].map((_, i) => {
        const a = (i / 24) * Math.PI * 2;
        return <line key={i} className="art-pulse" x1={335 + Math.cos(a) * 60} y1={182 + Math.sin(a) * 40} x2={335 + Math.cos(a) * 280} y2={182 + Math.sin(a) * 190} stroke={INK} strokeWidth={1 + (i % 3)} opacity="0.5" />;
      })}
      <rect x="176" y="126" width="12" height="150" fill={INK} />
      <rect x="486" y="122" width="12" height="150" fill={INK} />
      <g className="art-wobble">
        <path d="M188,170 C230,168 262,190 300,196 L296,206 C258,200 226,182 188,184 Z" fill={PAPER} stroke={INK} strokeWidth="2.5" />
        <path d="M190,176 C232,175 262,194 298,201" fill="none" stroke="var(--tc)" strokeWidth="3" className="art-acc" />
        <path d="M300,196 l8,-4 l-2,8 l8,2 l-10,4 z" fill={PAPER} stroke={INK} strokeWidth="1.5" />
      </g>
      <g className="art-wobble" style={{ animationDelay: "0.3s" }}>
        <path d="M486,166 C446,160 410,140 372,150 L374,160 C410,152 444,172 486,180 Z" fill={PAPER} stroke={INK} strokeWidth="2.5" />
        <path d="M484,172 C446,168 412,148 374,155" fill="none" stroke="var(--tc)" strokeWidth="3" className="art-acc" />
      </g>
      <g className="art-pulse" transform="translate(335 178)">
        <polygon points={burst} fill={PAPER} stroke={INK} strokeWidth="3" />
        <polygon points={burst} fill="var(--tc)" transform="scale(0.45)" />
      </g>
      <g className="art-bob">
        {[[260, 140, 20], [410, 132, -30], [300, 236, 45], [392, 228, 10], [232, 214, -20], [440, 210, 60], [350, 128, 0]].map(([x, y, r], i) => (
          <rect key={i} x={x} y={y} width="10" height="5" transform={`rotate(${r} ${x} ${y})`} fill={i % 2 ? "var(--tc)" : PAPER} stroke={INK} strokeWidth="1" />
        ))}
      </g>
    </>
  );
}


/** A tapered limb as one filled shape, from a (width wa) to b (width wb), with round ends. */
function limb(ax: number, ay: number, bx: number, by: number, wa: number, wb: number, fill: string, key?: string) {
  const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l, ny = dx / l;
  const p = [
    [ax + nx * wa / 2, ay + ny * wa / 2], [bx + nx * wb / 2, by + ny * wb / 2],
    [bx - nx * wb / 2, by - ny * wb / 2], [ax - nx * wa / 2, ay - ny * wa / 2],
  ].map((q) => q.map((v) => v.toFixed(1)).join(",")).join(" ");
  return (
    <g key={key}>
      <polygon points={p} fill={fill} />
      <circle cx={ax} cy={ay} r={wa / 2} fill={fill} />
      <circle cx={bx} cy={by} r={wb / 2} fill={fill} />
    </g>
  );
}

type NinjaInk = { base: string; shade: string; red: string; skin: string };

/** The body of the ninja sprinting straight at the viewer: fist and knee thrust forward (foreshortened, so bigger),
 *  the other arm swung up behind. The head is drawn separately so the body can swap sides each stride. */
function NinjaBody({ c }: { c: NinjaInk }) {
  return (
    <g>
      {/* far leg, kicking back */}
      {limb(362, 204, 374, 228, 17, 13, c.shade)}{limb(374, 228, 372, 254, 12, 9, c.shade)}
      <path d="M366,252 L380,252 L378,260 L364,260 Z" fill={c.shade} />
      {/* far arm, swung up behind */}
      {limb(376, 160, 394, 146, 14, 11, c.shade)}{limb(394, 146, 398, 130, 11, 9, c.shade)}
      <circle cx="398" cy="126" r="6.5" fill={c.shade} />
      {/* torso, leaning at the viewer: wide shoulders, narrow waist */}
      <path d="M320,158 Q350,146 382,156 L372,202 Q352,208 332,202 Z" fill={c.base} />
      <path d="M352,150 L382,156 L372,202 L354,206 Z" fill={c.shade} />
      {/* red scarf at the neck and red sash with hanging ties */}
      <path d="M330,154 Q350,168 372,154 L368,164 Q350,178 334,164 Z" fill={c.red} />
      <path d="M331,196 L373,196 L374,205 Q352,211 330,205 Z" fill={c.red} />
      <path d="M362,204 L370,220 L364,222 L358,206 Z" fill={c.red} />
      {/* near leg: knee driven up at the viewer */}
      {limb(342, 204, 330, 224, 21, 24, c.base)}
      {limb(330, 226, 334, 246, 17, 13, c.base)}
      <path d="M326,236 L342,236 M326,242 L341,242" stroke={c.shade} strokeWidth="2" />
      <ellipse cx="334" cy="250" rx="12" ry="7" fill={c.base} />
      {/* near arm: fist punched forward, big because it is closest */}
      {limb(324, 162, 314, 180, 17, 16, c.base)}
      <circle cx="311" cy="186" r="13" fill={c.base} />
      <path d="M302,182 Q311,178 320,182 M302,188 Q311,184 320,188" fill="none" stroke={c.shade} strokeWidth="1.8" />
    </g>
  );
}

function NinjaHead({ c }: { c: NinjaInk }) {
  return (
    <g>
      <path d="M332,140 Q332,117 350,115 Q370,116 369,140 Q368,157 350,159 Q333,157 332,140 Z" fill={c.base} />
      <path d="M350,115 Q370,116 369,140 Q368,157 350,159 Z" fill={c.shade} opacity="0.6" />
      {/* the eye opening in the mask */}
      <path d="M336,133 Q350,128 364,133 L363,143 Q350,147 337,143 Z" fill={c.skin} />
      <path d="M340,136 L348,139 L347,142 L340,141 Z M360,136 L352,139 L353,142 L360,141 Z" fill="#111114" />
      <path d="M339,133 L348,137 M361,133 L352,137" stroke="#111114" strokeWidth="1.6" />
      <circle cx="345.5" cy="139.6" r="0.9" fill="#fff" /><circle cx="354.5" cy="139.6" r="0.9" fill="#fff" />
    </g>
  );
}

/** The ninja run: an original masked ninja sprinting straight at the viewer out of a big orange sun disc with a
 *  rough brush-splatter edge, cel-shaded with a warm rim light. Mood and composition only from his reference. */
function Ninja({ ids, hero = false }: { ids: Ids; hero?: boolean }) {
  const sun = `${ids.glow}-sun`;
  const ink: NinjaInk = { base: "#23202e", shade: "#121019", red: "#c9302f", skin: "#e9b28c" };
  const rim: NinjaInk = { base: "#ff8a4a", shade: "#ff8a4a", red: "#ff8a4a", skin: "#ff8a4a" };
  const ghost: NinjaInk = { base: "#7a1420", shade: "#7a1420", red: "#7a1420", skin: "#7a1420" };
  // The Home strip only shows about y 120 to 195, so there it is framed as a close-up from the head to the waist.
  const place = hero ? "" : "translate(372 124) scale(0.85) translate(-350 -116)";
  const mirror = "translate(700 0) scale(-1 1)";
  const rays = Array.from({ length: 22 }, (_, i) => {
    const t = (i / 22) * Math.PI * 2 + 0.2, r0 = 78, r1 = 118 + (i % 3) * 22;
    return <line key={i} className="art-step" style={{ animationDelay: `${(i % 5) * 0.08}s`, animationDuration: "0.5s" }} x1={348 + Math.cos(t) * r0} y1={168 + Math.sin(t) * r0} x2={348 + Math.cos(t) * r1} y2={168 + Math.sin(t) * r1} stroke="#111114" strokeWidth={i % 4 === 0 ? 3 : 1.5} opacity="0.7" />;
  });
  return (
    <>
      <defs>
        <radialGradient id={sun} cx="0.55" cy="0.45" r="0.6">
          <stop offset="0" stopColor="#ffd6a6" />
          <stop offset="0.55" stopColor="#ffa36a" />
          <stop offset="1" stopColor="#f0663c" />
        </radialGradient>
      </defs>
      <g transform={place}>
        {rays}
        {/* the sun disc */}
        <circle className="art-breathe" cx="348" cy="168" r="68" fill={`url(#${sun})`} />
        {/* rough brush splatter trailing off the left edge */}
        <g fill="#e8502e">
          <path d="M300,118 Q286,128 292,140 L262,134 L290,150 L248,156 L288,164 L256,178 L292,182 L270,198 L300,196 L296,214 L312,200 Z" />
          <path d="M240,140 l16,-3 l1,4 l-15,3 Z M230,166 l14,-1 l0,4 l-14,1 Z M244,192 l12,-5 l2,4 l-12,5 Z M226,150 l6,-1 l0,3 l-6,1 Z M232,182 l7,0 l0,3 l-7,0 Z" />
        </g>
        <path d="M296,130 Q320,150 304,170 Q322,182 306,204 Q290,180 298,166 Q284,150 296,130 Z" fill="#c4381f" opacity="0.7" />
        {/* afterimages receding into the sun */}
        <g transform="translate(348 168) scale(0.62) translate(-348 -168)" opacity="0.35"><NinjaBody c={ghost} /><NinjaHead c={ghost} /></g>
        <g transform="translate(348 168) scale(0.8) translate(-348 -168)" opacity="0.45"><NinjaBody c={ghost} /><NinjaHead c={ghost} /></g>
        {/* scarf tails streaming back behind the head */}
        <path className="art-flutter" d="M362,124 C378,112 392,118 410,102 C404,118 392,124 380,130 Z" fill="#c9302f" />
        <path className="art-flutter" style={{ animationDelay: "0.12s" }} d="M364,130 C384,128 398,138 420,128 C410,142 390,142 374,138 Z" fill="#a3231f" />
        {/* dust where the feet strike */}
        {[[318, 258, 7], [388, 260, 6], [306, 254, 4]].map(([x, y, r], i) => (
          <circle key={i} className="art-step" style={{ animationDelay: `${i * 0.12}s`, animationDuration: "0.36s" }} cx={x} cy={y} r={r} fill="#111114" stroke="#ff8a4a" strokeWidth="1.2" />
        ))}
        {/* the runner: a rim-light pass, then the body; the two strides swap every 0.18 s */}
        <g className="art-bob" style={{ animationDuration: "0.36s" }}>
          <g className="art-legA">
            <g stroke="#ff8a4a" strokeWidth="5" strokeLinejoin="round"><NinjaBody c={rim} /></g>
            <NinjaBody c={ink} />
          </g>
          <g className="art-legB">
            <g transform={mirror}>
              <g stroke="#ff8a4a" strokeWidth="5" strokeLinejoin="round"><NinjaBody c={rim} /></g>
              <NinjaBody c={ink} />
            </g>
          </g>
          <g stroke="#ff8a4a" strokeWidth="4" strokeLinejoin="round"><NinjaHead c={rim} /></g>
          <NinjaHead c={ink} />
        </g>
      </g>
    </>
  );
}

export const RUN_ART2: Record<string, { name: string; idea: string; Art: (p: { ids: Ids; hero?: boolean }) => ReactElement }> = {
  ninja: { name: "Ninja run", idea: "An original masked ninja sprinting straight at you out of a big orange sun disc with a brush-splatter edge, fist and knee thrust forward.", Art: Ninja },
  blur: { name: "Dust spirit", idea: "A little ink creature sprinting so fast its legs turn into a blur wheel, the classic comic sign for running. Character, like the swim creature.", Art: Blur },
  road: { name: "Long road", idea: "A road winding over the hills toward a rising sun, with mile posts flicking past. Running as a journey.", Art: Road },
  beat: { name: "Cadence", idea: "Footprints in a left-right rhythm, each kicking a spike into a stride line that races along. Running as rhythm.", Art: Beat },
  spike: { name: "Spike close-up", idea: "A sprint spike driving into the track, huge and cropped like the bike wheel, with chips flying. The object as hero.", Art: Spike },
  dash: { name: "DASH!!", idea: "The sound of running as lettering, leaning into the wind on speed lines. Comic lettering as the picture.", Art: Dash },
  tape: { name: "Finish tape", idea: "The moment the finish tape snaps, both halves whipping back, a burst and confetti. One comic panel, one moment.", Art: Tape },
};
