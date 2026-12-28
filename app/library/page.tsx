import "./library.css";

export const metadata = { title: "Visual library · Accountability" };

/**
 * The comic theme's visual library: the rules every screen follows, so color and shape always mean the same
 * thing. A page to review before the rules are applied. Static, no data, no sign-in.
 */

const HEAT = [
  { step: 1, name: "Calm", hex: "#a9d4f5", ink: "#141414", eg: "Zone 1, a short walk, a light day" },
  { step: 2, name: "Easy", hex: "#5b9be6", ink: "#141414", eg: "Zone 2, an easy run, below your usual" },
  { step: 3, name: "Steady", hex: "#7a5fd0", ink: "#ffffff", eg: "Zone 3, a normal day for you" },
  { step: 4, name: "Hard", hex: "#c9302f", ink: "#ffffff", eg: "Zone 4, a long run, above your usual" },
  { step: 5, name: "Max", hex: "#8e0b24", ink: "#ffffff", eg: "Zone 5, your biggest days" },
];

const IDENTITY = [
  ["Drawing", "Each habit keeps its own ink drawing: shoe prints, track, wheel, wave, barbell, egg."],
  ["Name plate", "The black plate always names the habit."],
  ["Place", "Habits keep the same order on Home, and the same spot on every page."],
];

const STATES = [
  { name: "Minimum met", hex: "#0b6e55", mark: "check", rule: "A green check. Only for hitting your minimum or goal. Green is not on the heat scale." },
  { name: "Personal best", hex: "#ffc400", mark: "burst", rule: "A gold burst. Only for a record. Gold is not on the heat scale and means nothing else." },
  { name: "Below minimum", hex: "#8a8a8a", mark: "open", rule: "Gray, an open circle. Not red, so a slow day reads as calm, not as an alarm." },
  { name: "No data", hex: "#d6d2c6", mark: "dotted", rule: "A dotted outline on paper. Nothing logged, nothing drawn." },
];

function Mark({ type, color }: { type: string; color: string }) {
  switch (type) {
    case "check":
      return (
        <svg viewBox="0 0 40 40" className="vl-mark" aria-hidden="true">
          <circle cx="20" cy="20" r="16" fill={color} stroke="#141414" strokeWidth="3" />
          <path d="M12 20 l6 6 l11 -12" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "burst":
      return (
        <svg viewBox="0 0 40 40" className="vl-mark" aria-hidden="true">
          <polygon points="20,2 24,13 35,8 29,18 38,23 27,25 29,37 20,29 11,37 13,25 2,23 11,18 5,8 16,13" fill={color} stroke="#141414" strokeWidth="2.5" strokeLinejoin="round" />
        </svg>
      );
    case "open":
      return (
        <svg viewBox="0 0 40 40" className="vl-mark" aria-hidden="true">
          <circle cx="20" cy="20" r="14" fill="none" stroke={color} strokeWidth="4" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 40 40" className="vl-mark" aria-hidden="true">
          <rect x="6" y="6" width="28" height="28" fill="none" stroke="#8a8a8a" strokeWidth="2.5" strokeDasharray="3 4" />
        </svg>
      );
  }
}

const C = "#7a5fd0";
const H = ["#a9d4f5", "#5b9be6", "#7a5fd0", "#c9302f", "#8e0b24"];

const SHAPES: { name: string; means: string; svg: React.ReactElement }[] = [
  {
    name: "Slanted bar",
    means: "An amount in a day, week or month: steps, miles, grams. Each bar is filled with its own heat step, so a big day is warm.",
    svg: (
      <svg viewBox="0 0 120 60" aria-hidden="true">
        {[22, 38, 14, 46, 30].map((h, i) => (
          <polygon key={i} points={`${8 + i * 22},56 ${24 + i * 22},56 ${24 + i * 22},${56 - h - 4} ${8 + i * 22},${56 - h}`} fill={H[[1, 3, 0, 4, 2][i]]} stroke="#141414" strokeWidth="2" />
        ))}
      </svg>
    ),
  },
  {
    name: "Line",
    means: "Something that changes over time and isn't added up: pace, heart rate, weight. An ink line, with each point's dot in its heat step.",
    svg: (
      <svg viewBox="0 0 120 60" aria-hidden="true">
        <polyline points="6,40 30,30 54,36 78,18 102,24 116,12" fill="none" stroke="#141414" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
        {[[6, 40, 1], [30, 30, 2], [54, 36, 1], [78, 18, 3], [102, 24, 3], [116, 12, 4]].map(([x, y, k], i) => <circle key={i} cx={x} cy={y} r="4" fill={H[k]} stroke="#141414" strokeWidth="1.5" />)}
      </svg>
    ),
  },
  {
    name: "Dot",
    means: "One single session: a run, a ride, a workout. Bigger and warmer dot, longer or harder session.",
    svg: (
      <svg viewBox="0 0 120 60" aria-hidden="true">
        {[[16, 34, 5, 1], [40, 22, 8, 3], [66, 40, 4, 0], [92, 26, 7, 4]].map(([x, y, r, k], i) => (
          <circle key={i} cx={x} cy={y} r={r} fill={H[k]} stroke="#141414" strokeWidth="2" />
        ))}
      </svg>
    ),
  },
  {
    name: "Dashed line",
    means: "Your minimum or goal. Always ink black, always dashed, labeled at the right end.",
    svg: (
      <svg viewBox="0 0 120 60" aria-hidden="true">
        <line x1="4" y1="28" x2="96" y2="28" stroke="#141414" strokeWidth="2.5" strokeDasharray="7 5" />
        <text x="100" y="32" fontSize="11" fontWeight="800" fill="#141414">MIN</text>
      </svg>
    ),
  },
  {
    name: "Burst",
    means: "A personal best. Gold, and only ever a record.",
    svg: (
      <svg viewBox="0 0 120 60" aria-hidden="true">
        <g transform="translate(40 10)"><polygon points="20,2 24,13 35,8 29,18 38,23 27,25 29,37 20,29 11,37 13,25 2,23 11,18 5,8 16,13" fill="#ffc400" stroke="#141414" strokeWidth="2.5" strokeLinejoin="round" /></g>
      </svg>
    ),
  },
  {
    name: "Triangle",
    means: "Change from the last period. Up is filled ink, down is an outline. Size never exaggerates the change.",
    svg: (
      <svg viewBox="0 0 120 60" aria-hidden="true">
        <polygon points="30,14 46,42 14,42" fill="#141414" />
        <polygon points="74,42 90,14 58,14" fill="none" stroke="#141414" strokeWidth="3" transform="translate(16 0)" />
      </svg>
    ),
  },
  {
    name: "Slanted strip",
    means: "One habit. Every habit lives in a strip, on Home and at the top of its own page. The strip's glow takes this period's heat step.",
    svg: (
      <svg viewBox="0 0 120 60" aria-hidden="true">
        <polygon points="0,10 120,4 120,54 0,58" fill="#4b4b53" />
        <polygon points="10,20 52,20 48,32 6,32" fill="#141414" />
        <rect x="10" y="20" width="3" height="12" fill={C} />
      </svg>
    ),
  },
  {
    name: "Plate",
    means: "A label: habit name, section title, tile name. Black, slanted, with a stripe in the heat step of the number it labels.",
    svg: (
      <svg viewBox="0 0 120 60" aria-hidden="true">
        <polygon points="16,18 108,18 100,42 8,42" fill="#141414" />
        <rect x="8" y="18" width="5" height="24" fill={C} />
        <text x="26" y="35" fontSize="13" fill="#fff" fontFamily="Bangers, Impact, sans-serif" letterSpacing="1">STEPS</text>
      </svg>
    ),
  },
];

const SPACE = [4, 8, 12, 16, 24, 32, 48];

const MOTION = [
  { name: "Press", cls: "vl-m-press", spec: "100 ms · Snap", use: "The instant a control is pressed." },
  { name: "Quick", cls: "vl-m-quick", spec: "200 ms · Glide", use: "Hover, switching Day, Week, Month, Year." },
  { name: "Enter", cls: "vl-m-enter", spec: "320 ms · Glide", use: "Strips, tiles and panels arriving; page changes." },
  { name: "Hit", cls: "vl-m-hit", spec: "320 ms · Snap", use: "Tap bursts, a goal met, a record." },
  { name: "Count", cls: "vl-m-count", spec: "600 ms · Glide", use: "Numbers counting up, charts growing." },
  { name: "Loop", cls: "vl-m-loop", spec: "2.4 s · Steady", use: "Drawings that keep moving, like the wheel." },
];

const INK = "#141414";
const RUNS: { name: string; why: string; svg: React.ReactElement }[] = [
  {
    name: "A. Winged spike",
    why: "A sprint spike with wings at the heel, kicking dust off the track. A shoe that wants to fly.",
    svg: (
      <svg viewBox="0 0 300 120" aria-hidden="true">
        <rect width="300" height="120" fill="#8f8f97" />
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
      </svg>
    ),
  },
  {
    name: "B. Track serpent",
    why: "The running track curls up into a racing serpent, lane lines down its back, the finish tape in its teeth.",
    svg: (
      <svg viewBox="0 0 300 120" aria-hidden="true">
        <rect width="300" height="120" fill="#9a9aa3" />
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
      </svg>
    ),
  },
  {
    name: "C. Stopwatch sprinter",
    why: "A stopwatch on two legs, mid-sprint and sweating, racing its own clock. Running against time, as a character.",
    svg: (
      <svg viewBox="0 0 300 120" aria-hidden="true">
        <rect width="300" height="120" fill="#8f8f97" />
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
      </svg>
    ),
  },
];

const TYPE = [
  { role: "Name and page titles", sample: "MANAS!", cls: "vl-t-title", spec: "Bangers, 56 to 60 px, white with ink outline and a drop in the habit's color, slanted 9°." },
  { role: "Hero number", sample: "6.4 MI", cls: "vl-t-hero", spec: "Bangers, 96 px, drawn in dots on the top strip. The only place dots are used." },
  { role: "Strip number", sample: "107,071", cls: "vl-t-strip", spec: "Bangers, 56 px, solid, white with a drop in the habit's color." },
  { role: "Tile number", sample: "13:57 /MI", cls: "vl-t-tile", spec: "Bangers, 32 px, same treatment as the strip number." },
  { role: "Plate", sample: "STEPS", cls: "vl-t-plate", spec: "Bangers, 16 px, white on black, uppercase." },
  { role: "Sentence", sample: "Distance is down 86% on the same days last month.", cls: "vl-t-body", spec: "M PLUS Rounded, 16 px, regular, ink." },
  { role: "Axis and small labels", sample: "DEC 6   DEC 13   DEC 20", cls: "vl-t-axis", spec: "M PLUS Rounded, 12 px, bold, gray 600." },
];

const FIXES = [
  ["Cut angles", "Every strip, tile, card and the top panel has its own slant (10, 12, 34 px and more). One slant of 4° everywhere, alternating direction."],
  ["Number position", "Home flips numbers left and right on every other strip; detail pages keep them left. Numbers always sit right after the plate, on the left."],
  ["Color says nothing today", "Panel shadows cycle red, blue, purple, orange by their position on the page, and each habit has its own hue. Color now only means intensity."],
  ["Gold means four things", "Selected tab, tile numbering, protein and goal met. Gold now means only a personal best; the selected tab becomes a black plate."],
  ["Red means three things", "Run's color, the theme's warning and shadow color. Red now means only the hot end of the heat scale."],
  ["Two number styles", "Dot numbers on Home, solid numbers in tiles. Dots only on the top strip of a habit's page; solid lettered numbers everywhere else."],
  ["Counters that mean nothing", "#01, #02 on plates is just the order on screen. Removed, plates show the name only."],
  ["Mixed button styles", "Back and Refresh are square ink buttons with drop shadows; the rest are slanted plates. All controls become plates."],
  ["Spacing by eye", "Gaps of 6, 10, 14, 22 px sit side by side. Only the steps of the spacing scale are used."],
  ["Three fonts in play", "Bangers, M PLUS Rounded and the app's Nunito on Refresh, Back and loading text, plus small labels at 11, 12, 13 and 14 px. Two fonts and the seven sizes above."],
  ["Motion timings vary", "Today taps take 320 ms, flashes 420, slashes 340 and 380, hover 250, and loops anywhere from 0.7 to 3 seconds, with several different curves. Six settings, three curves."],
  ["Running art reads as a flash", "Pick a new drawing in section 8. Swim stays as it is, since it is the benchmark. Steps (plain shoe prints) and protein (a cracked shell) are the next weakest and would get the same playful treatment."],
];

export default function LibraryPage() {
  return (
    <div className="vl">
      <header className="vl-head">
        <p className="vl-kicker">Comic theme</p>
        <h1 className="vl-h1">Visual library</h1>
        <p className="vl-lede">One rule for each color, shape, size and space, so every screen reads the same way and nothing on a chart is random. This page is a proposal to review; nothing has been applied yet.</p>
      </header>

      <section className="vl-sec" aria-labelledby="vl-c">
        <h2 id="vl-c" className="vl-plate">1. Color means intensity</h2>
        <p className="vl-p">Color tells you how much or how hard, never which habit. Cooler is less, warmer is more: a long run, a big number or a hard heart-rate zone runs warm. Five steps, used the same way on every chart, zone, strip and number.</p>
        <ol className="vl-heat">
          {HEAT.map((h) => (
            <li key={h.step}>
              <span className="vl-heat-chip" style={{ background: h.hex, color: h.ink }}>
                {h.step} · {h.name}
              </span>
              <code>{h.hex}</code>
              <span className="vl-why">{h.eg}</span>
            </li>
          ))}
        </ol>
        <div className="vl-heat-bar" aria-hidden="true" style={{ background: `linear-gradient(90deg, ${HEAT.map((h) => h.hex).join(", ")})` }}>
          <span>less</span>
          <span>more</span>
        </div>
        <ul className="vl-rules">
          <li>Each step is darker than the one before, so the order still reads in grayscale and for color-blind eyes. Blue to purple to red avoids the red-green pair that most color-blind people confuse.</li>
          <li>The steps are measured against your own history for that habit, so a normal day for you is step 3 whatever the habit.</li>
          <li>Heart-rate zones 1 to 5 use steps 1 to 5 directly, matching how most watches color zones, cool to hot.</li>
          <li>No rainbow scales: they change brightness unevenly and invent edges in the data.</li>
        </ul>
        <h3 className="vl-h3">Which habit is which, without color</h3>
        <p className="vl-p">Because hue is kept for intensity, a habit is known by its drawing, its name plate and its place. Strips and plates stay ink and gray; only the heat of the numbers inside them changes.</p>
        <ul className="vl-fixes">
          {IDENTITY.map(([t, d]) => (
            <li key={t}>
              <strong>{t}</strong>
              <span>{d}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="vl-sec" aria-labelledby="vl-s">
        <h2 id="vl-s" className="vl-plate">2. State colors and marks</h2>
        <p className="vl-p">States never borrow a habit color, and each always comes with its own mark, so it reads without color too.</p>
        <ul className="vl-states">
          {STATES.map((s) => (
            <li key={s.name}>
              <Mark type={s.mark} color={s.hex} />
              <div>
                <strong>{s.name}</strong>
                <span>{s.rule}</span>
              </div>
            </li>
          ))}
        </ul>
        <p className="vl-p vl-small">Neutrals: ink #141414 for lines and text, paper #fffdf7, strip gray #4b4b53, gray 600 #5a5a5a for small labels.</p>
      </section>

      <section className="vl-sec" aria-labelledby="vl-sh">
        <h2 id="vl-sh" className="vl-plate">3. Shapes</h2>
        <p className="vl-p">A shape always stands for the same kind of thing.</p>
        <ul className="vl-shapes">
          {SHAPES.map((s) => (
            <li key={s.name}>
              {s.svg}
              <strong>{s.name}</strong>
              <span>{s.means}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="vl-sec" aria-labelledby="vl-ch">
        <h2 id="vl-ch" className="vl-plate">4. Charts</h2>
        <ul className="vl-rules">
          <li>Color is the heat step of each value, never a decoration. A bar, dot or zone takes the step its value falls in.</li>
          <li>Heat is measured against your own history for that habit: step 3 is a normal day for you, 4 and 5 are bigger than usual, 1 and 2 smaller. Heart-rate zones map straight onto the five steps.</li>
          <li>Comparing two periods: this period in heat colors, last period as an ink outline only.</li>
          <li>Ink axes, 2 px. Gridlines are 1 px gray dots, horizontal only, at most 4.</li>
          <li>Axis labels at 12 px bold gray; the latest value is labeled at the end of the line or top of the bar.</li>
          <li>Your minimum is the dashed ink line; days that meet it get the green check above the bar.</li>
          <li>A record gets the gold burst on its bar or dot, and nowhere else.</li>
          <li>No legend when there is one series. With two, the legend sits top right as small plates.</li>
          <li>Empty days show a dotted outline at the baseline, never a missing gap.</li>
          <li>Charts animate up once when they come into view; tapping a bar shows its value in a plate.</li>
        </ul>
        <div className="vl-chart" aria-hidden="true">
          <svg viewBox="0 0 520 200">
            <line x1="40" y1="170" x2="510" y2="170" stroke="#141414" strokeWidth="2" />
            <line x1="40" y1="20" x2="40" y2="170" stroke="#141414" strokeWidth="2" />
            {[60, 100, 140].map((y) => <line key={y} x1="40" y1={y} x2="510" y2={y} stroke="#bdbdbd" strokeWidth="1" strokeDasharray="1 5" />)}
            <line x1="40" y1="96" x2="470" y2="96" stroke="#141414" strokeWidth="2.5" strokeDasharray="8 6" />
            <text x="476" y="100" fontSize="12" fontWeight="800" fill="#141414">MIN</text>
            {[60, 90, 0, 120, 75, 140, 40, 100].map((h, i) => {
              const x = 56 + i * 56;
              if (!h) return <rect key={i} x={x} y="160" width="30" height="10" fill="none" stroke="#8a8a8a" strokeDasharray="3 3" />;
              const met = h >= 74;
              const k = h >= 130 ? 4 : h >= 100 ? 3 : h >= 74 ? 2 : h >= 50 ? 1 : 0;
              return (
                <g key={i}>
                  <polygon points={`${x},170 ${x + 30},170 ${x + 30},${170 - h - 6} ${x},${170 - h}`} fill={H[k]} stroke="#141414" strokeWidth="2" />
                  {met && h !== 140 && <g transform={`translate(${x + 5} ${170 - h - 30}) scale(0.5)`}><circle cx="20" cy="20" r="16" fill="#0b6e55" stroke="#141414" strokeWidth="3" /><path d="M12 20 l6 6 l11 -12" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" /></g>}
                  {h === 140 && <g transform={`translate(${x + 1} ${170 - h - 38}) scale(0.7)`}><polygon points="20,2 24,13 35,8 29,18 38,23 27,25 29,37 20,29 11,37 13,25 2,23 11,18 5,8 16,13" fill="#ffc400" stroke="#141414" strokeWidth="2.5" /></g>}
                </g>
              );
            })}
            {["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN", "MON"].map((d, i) => <text key={i} x={71 + i * 56} y="188" fontSize="11" fontWeight="700" fill="#5a5a5a" textAnchor="middle">{d}</text>)}
          </svg>
          <p className="vl-small">Example: steps per day. Small days are cool blue, big days warm red, the dashed line is your minimum, checks mark days that met it, the gold burst marks the record day, and the empty day is a dotted outline.</p>
        </div>
      </section>

      <section className="vl-sec" aria-labelledby="vl-t">
        <h2 id="vl-t" className="vl-plate">5. Type</h2>
        <p className="vl-p">Two typefaces only, at these sizes only. Bangers for names, plates and numbers; M PLUS Rounded for sentences and small labels. Line height is 1 for Bangers and 1.5 for sentences.</p>
        <ul className="vl-type">
          {TYPE.map((t) => (
            <li key={t.role}>
              <span className={t.cls}>{t.sample}</span>
              <strong>{t.role}</strong>
              <span className="vl-small">{t.spec}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="vl-sec" aria-labelledby="vl-l">
        <h2 id="vl-l" className="vl-plate">6. Space and layout</h2>
        <p className="vl-p">Every gap is a step on this scale. Nothing in between.</p>
        <ul className="vl-space">
          {SPACE.map((s) => (
            <li key={s}>
              <span style={{ width: s * 2, height: s * 2 }} />
              <code>{s}</code>
            </li>
          ))}
        </ul>
        <ul className="vl-rules">
          <li>Content is 1120 px wide at most, with 24 px page margins on a computer and 16 px on a phone. Only habit strips and the top panel of a habit page run edge to edge.</li>
          <li>One slant for every cut edge: 4°, alternating direction strip by strip. Corners are square; no rounded corners and no drop shadows.</li>
          <li>Inside a strip: plate on the left at the page margin, the number 16 px after it, the drawing in the right half fading in from the left. Same on Home and on a habit's page.</li>
          <li>Tiles: 2 per row on a phone, 4 on a computer, all the same height, 8 px apart.</li>
          <li>Sections sit 32 px apart. A plate sits 12 px above what it names.</li>
          <li>Controls are plates: 40 px tall, at least 44 px wide to tap. The selected one is black with white letters.</li>
        </ul>
        <div className="vl-anatomy" aria-hidden="true">
          <div className="vl-anat-strip">
            <span className="vl-anat-plate">STEPS</span>
            <span className="vl-anat-num">107,071</span>
            <span className="vl-anat-art">drawing</span>
          </div>
          <p className="vl-small">Strip anatomy: plate, number, drawing. Same order and spacing everywhere.</p>
        </div>
      </section>

      <section className="vl-sec" aria-labelledby="vl-m">
        <h2 id="vl-m" className="vl-plate">7. Motion</h2>
        <p className="vl-p">Four speeds and three curves, nothing else. Each demo below loops with its own setting.</p>
        <ul className="vl-motion">
          {MOTION.map((m) => (
            <li key={m.name}>
              <div className="vl-stage"><span className={`vl-ball ${m.cls}`} /></div>
              <strong>{m.name}</strong>
              <code>{m.spec}</code>
              <span className="vl-small">{m.use}</span>
            </li>
          ))}
        </ul>
        <ul className="vl-rules">
          <li>Items arriving together start 60 ms apart, at most 6 in a row; the rest arrive with the sixth.</li>
          <li>Numbers count up over 600 ms with Glide. Charts grow over 600 ms with Glide, bars 30 ms apart.</li>
          <li>Only position, size and fade move, so everything stays at 60 frames a second. Drawings pause when off screen.</li>
          <li>When your phone asks for less motion, nothing moves; things simply fade in over 100 ms.</li>
        </ul>
      </section>

      <section className="vl-sec" aria-labelledby="vl-r">
        <h2 id="vl-r" className="vl-plate">8. Running art: pick one</h2>
        <p className="vl-p">The current run drawing reads as a flash. The benchmark is the swim strip&rsquo;s wave creature: playful and imaginative, but you know at a glance it&rsquo;s water. Three options in that spirit, none of them a person, all in the same ink style.</p>
        <ul className="vl-runs">
          {RUNS.map((r) => (
            <li key={r.name}>
              <div className="vl-run-frame">{r.svg}</div>
              <strong>{r.name}</strong>
              <span>{r.why}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="vl-sec" aria-labelledby="vl-f">
        <h2 id="vl-f" className="vl-plate">9. What this fixes in the comic preview today</h2>
        <ul className="vl-fixes">
          {FIXES.map(([t, d]) => (
            <li key={t}>
              <strong>{t}</strong>
              <span>{d}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="vl-sec" aria-labelledby="vl-src">
        <h2 id="vl-src" className="vl-plate">Sources</h2>
        <ul className="vl-src">
          <li><a href="https://www.nature.com/articles/s41467-020-19160-7">Crameri, Shephard and Heron, The misuse of colour in science communication, Nature Communications (2020)</a>: use scales that change brightness evenly and work for color-blind readers; avoid rainbow.</li>
          <li><a href="https://colorbrewer2.org/learnmore/schemes_full.html">Brewer, ColorBrewer scheme types</a>: sequential scales for less-to-more data, diverging for above and below a middle.</li>
          <li><a href="https://www8.garmin.com/manuals/webhelp/forerunner225/EN-US/GUID-DA94D501-8DA7-46A4-93D4-34504337272C.html">Garmin, heart rate color zones</a>: zones colored cool to hot, from easy to maximum.</li>
          <li><a href="https://m1.material.io/motion/duration-easing.html">Material Design, duration and easing</a>: a small fixed set of speeds and curves, shorter for small moves.</li>
        </ul>
      </section>
    </div>
  );
}
