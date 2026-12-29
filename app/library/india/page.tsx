import Link from "next/link";
import "./india.css";

export const metadata = { title: "Sadak: India design system · Accountability" };

/**
 * Dec 29 (his call): a second design system, drawn from everyday India: auto rickshaws in yellow and green, food,
 * architecture, rangoli. A mood board of credited reference photos, then the tokens taken from them, then the
 * system's own original art and components. Static, no data. Nothing here changes the live app.
 */

type Ref = { key: string; title: string; src: string; page: string; credit: string; license: string; took: string };

const REFS: Ref[] = [
  {
    key: "auto",
    title: "Auto rickshaw, Bengaluru",
    src: "https://upload.wikimedia.org/wikipedia/commons/6/67/Autorickshaw_Bangalore.jpg",
    page: "https://commons.wikimedia.org/wiki/File:Autorickshaw_Bangalore.jpg",
    credit: "Muhammad Mahdi Karim",
    license: "GFDL 1.2",
    took: "Canopy yellow, body black, the rounded canopy that becomes the button shape, the chrome trim line.",
  },
  {
    key: "cng",
    title: "CNG auto rickshaw, New Delhi",
    src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/45/Autorickshaw_on_Raj_Path_New_Delhi.JPG/960px-Autorickshaw_on_Raj_Path_New_Delhi.JPG",
    page: "https://commons.wikimedia.org/wiki/File:Autorickshaw_on_Raj_Path_New_Delhi.JPG",
    credit: "Warren Apel",
    license: "CC BY-SA 2.5",
    took: "Delhi's gas-run autos wear green below a yellow canopy. The deep bottle green of the body is CNG green.",
  },
  {
    key: "hawa",
    title: "Hawa Mahal, Jaipur",
    src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/98/Hawa_Mahal%2C_Jaipur%2C_India.jpg/960px-Hawa_Mahal%2C_Jaipur%2C_India.jpg",
    page: "https://commons.wikimedia.org/wiki/File:Hawa_Mahal,_Jaipur,_India.jpg",
    credit: "Janwiki",
    license: "Public domain",
    took: "Sandstone pink and terracotta, the jharokha arch window that tops every card, the honeycomb of small windows.",
  },
  {
    key: "dosa",
    title: "Masala dosa with sambar and chutney",
    src: "https://upload.wikimedia.org/wikipedia/commons/f/ff/MasalaDosa.jpg",
    page: "https://commons.wikimedia.org/wiki/File:MasalaDosa.jpg",
    credit: "Aviral sharma",
    license: "CC BY-SA 4.0",
    took: "The warm neutrals: dosa gold, coconut chutney cream for paper, sambar orange for warnings.",
  },
  {
    key: "rangoli",
    title: "Rangoli",
    src: "https://thumb.wikimedia.org/wikipedia/commons/thumb/6/66/Rangoli_indian.jpg/960px-Rangoli_indian.jpg",
    page: "https://commons.wikimedia.org/wiki/File:Rangoli_indian.jpg",
    credit: "Yamireddy",
    license: "CC BY-SA 4.0",
    took: "Magenta, parrot green and indigo, the white chalk outline, radial symmetry for progress rings and badges.",
  },
  {
    key: "baori",
    title: "Chand Baori stepwell, Abhaneri",
    src: "https://upload.wikimedia.org/wikipedia/commons/e/ee/ChandBaori.jpg",
    page: "https://commons.wikimedia.org/wiki/File:ChandBaori.jpg",
    credit: "Doron",
    license: "CC BY-SA 3.0",
    took: "Stone brown, the stepped zigzag used for dividers and bar charts, the 8 px step that sets all spacing.",
  },
];

const PALETTE = [
  { name: "Auto yellow", hex: "#F6C400", ink: "#141414", from: "auto", role: "Primary actions, today, the main number" },
  { name: "CNG green", hex: "#1B7342", ink: "#FFFFFF", from: "cng", role: "Done, goal met, success" },
  { name: "Auto black", hex: "#17140F", ink: "#FFFFFF", from: "auto", role: "Text, outlines, the header bar" },
  { name: "Sandstone", hex: "#E0794B", ink: "#141414", from: "hawa", role: "Cards' arch tops, running" },
  { name: "Gulabi pink", hex: "#F2B7A0", ink: "#141414", from: "hawa", role: "Soft panels, hover" },
  { name: "Chutney cream", hex: "#F7F0DE", ink: "#141414", from: "dosa", role: "Page and card paper" },
  { name: "Dosa gold", hex: "#C9832C", ink: "#141414", from: "dosa", role: "Records and bests" },
  { name: "Sambar orange", hex: "#C4521C", ink: "#FFFFFF", from: "dosa", role: "Warnings, over a limit" },
  { name: "Rangoli magenta", hex: "#C2185B", ink: "#FFFFFF", from: "rangoli", role: "Workouts, highlights" },
  { name: "Parrot green", hex: "#7DC242", ink: "#141414", from: "rangoli", role: "Biking, small wins" },
  { name: "Neel indigo", hex: "#2E3192", ink: "#FFFFFF", from: "rangoli", role: "Swimming, links" },
  { name: "Baori stone", hex: "#8A7760", ink: "#FFFFFF", from: "baori", role: "Muted text, gridlines, no data" },
];

const HABITS = [
  { name: "Steps", value: "7,420", unit: "steps", color: "#F6C400", pct: 0.92 },
  { name: "Running", value: "12.4", unit: "mi", color: "#E0794B", pct: 0.62 },
  { name: "Biking", value: "18.0", unit: "mi", color: "#7DC242", pct: 0.45 },
  { name: "Swimming", value: "1,200", unit: "m", color: "#2E3192", pct: 0.8 },
  { name: "Workouts", value: "3", unit: "this week", color: "#C2185B", pct: 0.75 },
];

/** The jharokha arch: the top edge of every card and frame. */
function Arch({ color, className }: { color: string; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 40 V30 Q20 30 30 18 Q40 4 60 4 Q75 4 85 12 Q100 -6 115 12 Q125 4 140 4 Q160 4 170 18 Q180 30 200 30 V40 Z" fill={color} />
    </svg>
  );
}

/** Rangoli: radial petals, used for progress rings and badges. `done` of 8 petals are filled. */
function Rangoli({ done = 8, color = "#C2185B", size = 96 }: { done?: number; color?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-50 -50 100 100" aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => (
        <g key={i} transform={`rotate(${i * 45})`}>
          <path d="M0 -8 C10 -18 10 -34 0 -44 C-10 -34 -10 -18 0 -8 Z" fill={i < done ? color : "#F7F0DE"} stroke="#17140F" strokeWidth="2.5" />
          <circle cx="0" cy="-26" r="3" fill={i < done ? "#F7F0DE" : "#8A7760"} />
        </g>
      ))}
      <circle r="9" fill="#F6C400" stroke="#17140F" strokeWidth="2.5" />
      {Array.from({ length: 16 }, (_, i) => (
        <circle key={i} cx={Math.cos((i / 16) * Math.PI * 2) * 47} cy={Math.sin((i / 16) * Math.PI * 2) * 47} r="1.6" fill="#17140F" />
      ))}
    </svg>
  );
}

/** A small auto rickshaw in the system's flat style: original art, three shapes and three wheels' worth of circles. */
function AutoIcon({ size = 120 }: { size?: number }) {
  return (
    <svg width={size} height={size * 0.75} viewBox="0 0 160 120" aria-hidden="true">
      <path d="M22 70 C22 30 52 14 92 14 L122 14 C138 14 146 26 146 40 L146 82 L22 82 Z" fill="#F6C400" stroke="#17140F" strokeWidth="4" strokeLinejoin="round" />
      <path d="M22 66 L146 66 L146 92 C146 96 142 100 138 100 L30 100 C26 100 22 96 22 92 Z" fill="#1B7342" stroke="#17140F" strokeWidth="4" strokeLinejoin="round" />
      <path d="M44 28 C54 24 70 22 84 22 L84 62 L36 62 C36 46 38 34 44 28 Z" fill="#F7F0DE" stroke="#17140F" strokeWidth="3" />
      <path d="M96 22 L126 22 C134 22 138 28 138 36 L138 62 L96 62 Z" fill="#F7F0DE" stroke="#17140F" strokeWidth="3" />
      <path d="M22 76 L146 76" stroke="#F7F0DE" strokeWidth="2" opacity="0.8" />
      <circle cx="44" cy="102" r="13" fill="#17140F" />
      <circle cx="44" cy="102" r="5" fill="#F7F0DE" />
      <circle cx="124" cy="102" r="13" fill="#17140F" />
      <circle cx="124" cy="102" r="5" fill="#F7F0DE" />
      <circle cx="18" cy="74" r="6" fill="#F6C400" stroke="#17140F" strokeWidth="3" />
    </svg>
  );
}

/** A kulhad (clay chai cup), original art. */
function KulhadIcon({ size = 72 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" aria-hidden="true">
      <path d="M30 20 C34 14 30 10 34 6 M42 20 C46 14 42 10 46 6" fill="none" stroke="#8A7760" strokeWidth="3" strokeLinecap="round" />
      <path d="M14 26 L66 26 L58 70 C57 73 55 74 52 74 L28 74 C25 74 23 73 22 70 Z" fill="#C4521C" stroke="#17140F" strokeWidth="3.5" strokeLinejoin="round" />
      <ellipse cx="40" cy="26" rx="26" ry="6" fill="#C9832C" stroke="#17140F" strokeWidth="3.5" />
      <path d="M20 42 L60 42" stroke="#F7F0DE" strokeWidth="2.5" strokeDasharray="4 5" />
    </svg>
  );
}

/** A marigold, original art: the system's "done" flourish. */
function Marigold({ size = 56 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-30 -30 60 60" aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => (
        <ellipse key={i} rx="7" ry="13" cy="-12" transform={`rotate(${i * 30})`} fill={i % 2 ? "#F6C400" : "#E8930C"} stroke="#17140F" strokeWidth="2" />
      ))}
      <circle r="8" fill="#C4521C" stroke="#17140F" strokeWidth="2" />
    </svg>
  );
}

/** The stepwell divider: a zigzag of 8 px steps. */
function Steps({ color = "#8A7760" }: { color?: string }) {
  const d = Array.from({ length: 60 }, (_, i) => `h8 v${i % 6 < 3 ? -8 : 8}`).join(" ");
  return (
    <svg className="ind-steps" viewBox="0 0 480 32" preserveAspectRatio="none" aria-hidden="true">
      <path d={`M0 24 ${d} V32 H0 Z`} fill={color} />
    </svg>
  );
}

export default function IndiaLibraryPage() {
  return (
    <div className="ind">
      <div className="ind-top">
        <Link href="/library/" className="ind-back" aria-label="Back to the visual library">
          ←
        </Link>
        <h1 className="ind-h1">Sadak</h1>
      </div>
      <p className="ind-lede">
        A design system drawn from the street: the auto rickshaw&apos;s yellow and Delhi green, a plate of dosa, the windows of the
        Hawa Mahal, a rangoli at the door and the steps of a stepwell. Each color, shape and pattern below says which photo
        it came from. The photos are references only; every drawing in the system is original.
      </p>

      <section className="ind-sec" aria-labelledby="ind-mood">
        <h2 id="ind-mood" className="ind-h2">
          Mood board
        </h2>
        <ul className="ind-mood">
          {REFS.map((r) => (
            <li key={r.key} className={`ind-ref ind-ref-${r.key}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={r.src} alt={r.title} loading="lazy" />
              <div className="ind-ref-body">
                <strong>{r.title}</strong>
                <p>{r.took}</p>
                <p className="ind-credit">
                  Photo:{" "}
                  <a href={r.page} target="_blank" rel="noopener noreferrer">
                    {r.credit}, Wikimedia Commons
                  </a>
                  , {r.license}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <Steps />

      <section className="ind-sec" aria-labelledby="ind-color">
        <h2 id="ind-color" className="ind-h2">
          Color
        </h2>
        <p className="ind-p">Twelve colors, each from one reference. Auto yellow and auto black do most of the work; the rest name a habit or a state.</p>
        <ul className="ind-swatches">
          {PALETTE.map((c) => (
            <li key={c.hex}>
              <span className="ind-swatch" style={{ background: c.hex, color: c.ink }}>
                {c.name}
              </span>
              <code>{c.hex}</code>
              <span className="ind-why">{c.role}</span>
              <span className="ind-from">From: {REFS.find((r) => r.key === c.from)?.title}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="ind-sec" aria-labelledby="ind-type">
        <h2 id="ind-type" className="ind-h2">
          Type
        </h2>
        <div className="ind-type">
          <div>
            <p className="ind-type-big">7,420 steps</p>
            <p className="ind-small">Baloo 2, ExtraBold, for numbers and headings. Rounded like hand-painted signboards, made by an Indian type foundry, with Devanagari to match: <span lang="hi">आज के कदम</span>.</p>
          </div>
          <div>
            <p className="ind-type-body">Your morning walk counted 3,100 of today&apos;s steps.</p>
            <p className="ind-small">Body text in Baloo 2, Regular, on chutney cream. Labels in small caps with wide spacing, like the lettering on an auto&apos;s back.</p>
          </div>
        </div>
      </section>

      <Steps color="#E0794B" />

      <section className="ind-sec" aria-labelledby="ind-shape">
        <h2 id="ind-shape" className="ind-h2">
          Shapes and patterns
        </h2>
        <ul className="ind-shapes">
          <li>
            <div className="ind-shape-demo">
              <div className="ind-archcard-mini">
                <Arch color="#E0794B" className="ind-arch" />
              </div>
            </div>
            <strong>Jharokha arch</strong>
            <span className="ind-why">From the Hawa Mahal&apos;s windows. Tops every card and the page header.</span>
          </li>
          <li>
            <div className="ind-shape-demo">
              <button type="button" className="ind-btn">
                Log a walk
              </button>
            </div>
            <strong>Canopy button</strong>
            <span className="ind-why">From the auto&apos;s rounded canopy: rounded on top, square at the base, a black outline.</span>
          </li>
          <li>
            <div className="ind-shape-demo">
              <Rangoli done={5} />
            </div>
            <strong>Rangoli ring</strong>
            <span className="ind-why">Progress as eight petals, filled one by one. Here, 5 of 8.</span>
          </li>
          <li>
            <div className="ind-shape-demo ind-shape-steps">
              <Steps color="#8A7760" />
            </div>
            <strong>Stepwell steps</strong>
            <span className="ind-why">Dividers and bar charts climb in 8 px steps, the system&apos;s spacing unit.</span>
          </li>
          <li>
            <div className="ind-shape-demo ind-jaali" />
            <strong>Jaali screen</strong>
            <span className="ind-why">A light lattice of small arches behind headers, like the Hawa Mahal&apos;s honeycomb.</span>
          </li>
          <li>
            <div className="ind-shape-demo ind-chalk">Chalk line</div>
            <strong>Chalk outline</strong>
            <span className="ind-why">From rangoli: a dotted white line inside dark shapes to show focus and selection.</span>
          </li>
        </ul>
      </section>

      <section className="ind-sec" aria-labelledby="ind-art">
        <h2 id="ind-art" className="ind-h2">
          Illustration
        </h2>
        <p className="ind-p">Flat shapes, a 3 to 4 px black outline like the auto&apos;s body, symmetric where the source is symmetric, and one cream detail line per object. No gradients, no photos inside the app.</p>
        <div className="ind-art">
          <AutoIcon />
          <KulhadIcon />
          <Marigold />
          <Rangoli done={8} color="#1B7342" size={84} />
        </div>
      </section>

      <Steps color="#1B7342" />

      <section className="ind-sec" aria-labelledby="ind-comp">
        <h2 id="ind-comp" className="ind-h2">
          Components
        </h2>
        <p className="ind-p">Home&apos;s habit list in this system, with made-up numbers. Each row gets its habit color on the arch, a rangoli ring for its goal and the number in Baloo.</p>
        <ul className="ind-habits">
          {HABITS.map((h) => (
            <li key={h.name} className="ind-habit">
              <Arch color={h.color} className="ind-arch" />
              <div className="ind-habit-body">
                <span className="ind-habit-name">{h.name}</span>
                <span className="ind-habit-num">
                  {h.value} <small>{h.unit}</small>
                </span>
                <Rangoli done={Math.round(h.pct * 8)} color={h.color} size={64} />
              </div>
            </li>
          ))}
        </ul>
        <div className="ind-row">
          <button type="button" className="ind-btn">
            Log today
          </button>
          <button type="button" className="ind-btn ind-btn-green">
            Goal met
          </button>
          <button type="button" className="ind-btn ind-btn-quiet">
            Later
          </button>
          <span className="ind-chip">
            <Marigold size={22} /> 5 day streak
          </span>
          <span className="ind-chip ind-chip-warn">Over your fat limit</span>
        </div>
      </section>

      <section className="ind-sec" aria-labelledby="ind-rules">
        <h2 id="ind-rules" className="ind-h2">
          Rules
        </h2>
        <ul className="ind-rules">
          <li>Auto yellow means &quot;today&quot; or &quot;press here&quot;, and nothing else.</li>
          <li>CNG green is only for done and goal met; sambar orange only for going over a limit.</li>
          <li>Every card starts with an arch; every section ends with stepwell steps.</li>
          <li>Spacing climbs in 8 px steps: 8, 16, 24, 32, 48.</li>
          <li>Back arrow and page title sit top left, as on every page of the app.</li>
        </ul>
      </section>
    </div>
  );
}
