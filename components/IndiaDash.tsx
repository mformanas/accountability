/**
 * Dec 31 (his call, demo only): the home page as a KPI dashboard with Indian colors and structure. A marigold toran
 * hangs across the top; the day's score is a rangoli, one petal per goal, filled when the goal is met; each section
 * sits under a jharokha arch with a block-print band; numbers are set in an Indian display serif.
 * Dec 31 (his next call): the same dashboard in the comic look (look="comic"): ink frames, halftone dots, his habit
 * colours, comic lettering, a starburst for the day's score and DONE! badges. Not a book: no spread, no page turns.
 * Dec 31 (his later call): one more theme, look="watercolor": cream paper, soft painted washes, painted progress
 * bars, washi tape and the watercolor stickers from the journal, with black handwritten notes.
 * Dec 31 (his next call, "more ... like watercolor spreading on the paper, strokes of the brush"): look="paint" goes
 * further: cold-press paper, washes that bloom into it with darker wet edges and grain, colours bleeding into each
 * other, and brush strokes for the progress bars and headings.
 * Dec 31 (his later call, "anime style but not comic"): look="anime": an anime dusk sky with glows and light flares,
 * clean game-HUD panels with glowing edges in his habit colours, a glowing score gauge, no ink, dots or panels.
 * Dec 31 (his next call, "take inspiration from the detail page banners"): look="banner": every section opens with
 * its detail page banner, the same live animated scene (ninja runner, bike, swim ripples, bench, egg), the KPI tiles
 * are small banner strips with the habit art, and the rows sit on clean light panels.
 */
import { createPortal } from "react-dom";
import { demoStyle, setDemoStyle } from "@/lib/demoStyle";
import { Fragment, useEffect, useRef, useState, type CSSProperties } from "react";
import type { Row } from "./GoalProgressView";
import s from "./IndiaDash.module.css";
import { isDemo } from "@/lib/demo";
import { doodleFor } from "./JournalDoodle";
import { WatercolorSticker } from "./WatercolorSticker";
import { HabitHero } from "./HabitScene";
import { HabitArt } from "./HabitArt";

const num = (n: number, fine = false) => (fine ? (Math.round(n * 10) / 10).toLocaleString("en-US") : Math.round(n).toLocaleString("en-US"));
type W = { now?: number; start: number; target: number };
type Open = (el: HTMLElement, d: Row) => void;
type Look = "india" | "comic" | "watercolor" | "paint" | "anime" | "banner";

/** Section colours: saffron, peacock teal, rani pink, turmeric, with indigo ink throughout. */
const HUE_INDIA = { daily: "#e2711d", cardio: "#0f7c7c", strength: "#c2185b", food: "#d99a00", weight: "#2b3a8c" };
/** Comic look: his habit hues (steps orange, swimming blue, workouts pink, protein green, weight teal). */
const HUE_COMIC = { daily: "#ff8a1f", cardio: "#12b5d8", strength: "#d6409f", food: "#2e9e4f", weight: "#0e7490" };
/** Watercolor look: soft painted hues. Macros keep his colours, softened: protein green, carbs purple, fat yellow. */
const HUE_WC = { daily: "#e79a6a", cardio: "#7fa9c4", strength: "#d98c95", food: "#8fae78", weight: "#8f9fc4" };
const GOAL_WC: Record<string, string> = { steps: "#eea073", run: "#df8a6c", ride: "#8fae78", swim: "#86b2cf", kcal: "#eea073", protein: "#86ad73", carbs: "#a995d6", fat: "#e3c25a" };
/** Anime look: vivid versions of his habit colours. */
const HUE_ANIME = { daily: "#ff9a3c", cardio: "#3fd0ff", strength: "#ff5fb0", food: "#4fe08a", weight: "#9b8cff" };
const GOAL_ANIME: Record<string, string> = { steps: "#ff9a3c", run: "#ff6a4f", ride: "#39e0b0", swim: "#3fd0ff", kcal: "#ff9a3c", protein: "#4fe08a", carbs: "#a98bff", fat: "#ffd84a" };
/** Banner look: his habit hues as on the banners. */
const HUE_BANNER = { daily: "#ff8a1f", cardio: "#12b5d8", strength: "#d6409f", food: "#2e9e4f", weight: "#0e7490" };
/** Comic look: each goal's own ink, as on the comic pages. */
const GOAL_INK: Record<string, string> = { steps: "#ff8a1f", run: "#ff5a36", ride: "#1fb89a", swim: "#12b5d8", kcal: "#ff8a1f", protein: "#2e9e4f", carbs: "#7c5cff", fat: "#e6b400" };
/** His macro colours stay: protein green, carbs purple, fat yellow, calories orange. */
const MACRO: Record<string, string> = { kcal: "#e2711d", protein: "#2e8b57", carbs: "#6a4fc9", fat: "#d4a106" };

const unitOf = (d: Row) => (d.unit === "days" || d.unit === "steps" || d.unit === "reps" ? (d.unit === "days" ? "" : d.unit) : d.unit);
const met = (d: Row) => !!d.target && !d.limit && d.done >= d.target;
const over = (d: Row) => !!d.target && !!d.limit && d.done > d.target;

function Rangoli({ total, done }: { total: number; done: number }) {
  const n = Math.max(total, 1);
  const petals = Array.from({ length: n }, (_, i) => {
    const a = (360 / n) * i;
    return (
      <g key={i} transform={`rotate(${a} 60 60)`}>
        <path d="M60 10 C69 22 69 34 60 44 C51 34 51 22 60 10 Z" fill={i < done ? "#e2711d" : "#fff7e8"} stroke="#2b3a8c" strokeWidth="1.2" />
        <circle cx="60" cy="6" r="1.8" fill={i < done ? "#c2185b" : "#2b3a8c"} />
      </g>
    );
  });
  return (
    <svg className={s.rangoli} viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="57" fill="none" stroke="#d99a00" strokeWidth="1" strokeDasharray="2 4" />
      {petals}
      <circle cx="60" cy="60" r="17" fill="#fff7e8" stroke="#2b3a8c" strokeWidth="1.2" />
      <circle cx="60" cy="60" r="13" fill="none" stroke="#0f7c7c" strokeWidth="1" strokeDasharray="1.5 2.5" />
    </svg>
  );
}

function Burst({ total, done }: { total: number; done: number }) {
  const n = Math.max(total, 1);
  const pts: string[] = [];
  const spikes = n * 2;
  for (let i = 0; i < spikes; i++) {
    const a = (Math.PI * 2 * i) / spikes - Math.PI / 2;
    const r = i % 2 === 0 ? 56 : 40;
    pts.push(`${60 + r * Math.cos(a)},${60 + r * Math.sin(a)}`);
  }
  const wedges = Array.from({ length: n }, (_, i) => {
    const a0 = (Math.PI * 2 * (2 * i - 1)) / spikes - Math.PI / 2;
    const a1 = (Math.PI * 2 * (2 * i + 1)) / spikes - Math.PI / 2;
    const am = (Math.PI * 2 * (2 * i)) / spikes - Math.PI / 2;
    return (
      <polygon
        key={i}
        points={`60,60 ${60 + 40 * Math.cos(a0)},${60 + 40 * Math.sin(a0)} ${60 + 56 * Math.cos(am)},${60 + 56 * Math.sin(am)} ${60 + 40 * Math.cos(a1)},${60 + 40 * Math.sin(a1)}`}
        fill={i < done ? "#ffd400" : "#fffdf7"}
      />
    );
  });
  return (
    <svg className={s.rangoli} viewBox="0 0 120 120" aria-hidden="true">
      {wedges}
      <polygon points={pts.join(" ")} fill="none" stroke="#141414" strokeWidth="3" strokeLinejoin="round" />
      <circle cx="60" cy="60" r="22" fill="#fffdf7" stroke="#141414" strokeWidth="3" />
    </svg>
  );
}

/** Paint look: the filters that make pigment bloom into the paper and brush strokes drag. Rendered once. */
function PaintDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false">
      <filter id="wcBloom" x="-25%" y="-25%" width="150%" height="150%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="3" seed="4" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="40" xChannelSelector="R" yChannelSelector="G" result="shape" />
        <feGaussianBlur in="shape" stdDeviation="2.2" result="soft" />
        <feGaussianBlur in="soft" stdDeviation="10" result="inner" />
        <feComposite in="soft" in2="inner" operator="arithmetic" k1="0" k2="1.9" k3="-1.05" k4="0" result="rim" />
        <feTurbulence type="fractalNoise" baseFrequency="0.62" numOctaves="2" seed="11" result="g" />
        <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.25 1.5" result="gm" />
        <feComposite in="rim" in2="gm" operator="in" />
      </filter>
      <filter id="wcBrush" x="-4%" y="-80%" width="108%" height="260%" colorInterpolationFilters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency="0.035 0.08" numOctaves="2" seed="7" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="8" xChannelSelector="R" yChannelSelector="G" result="shape" />
        <feTurbulence type="fractalNoise" baseFrequency="0.008 0.55" numOctaves="2" seed="3" result="streak" />
        <feColorMatrix in="streak" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.7 1.75" result="sm" />
        <feComposite in="shape" in2="sm" operator="in" result="streaked" />
        <feGaussianBlur in="streaked" stdDeviation="0.5" />
      </filter>
    </svg>
  );
}

/** Paint look: a loose wash behind a tile or panel, two pigments bleeding into each other. */
const WASH = [
  [{ cx: "30%", cy: "38%", rx: "42%", ry: "40%" }, { cx: "78%", cy: "72%", rx: "30%", ry: "34%" }],
  [{ cx: "62%", cy: "34%", rx: "44%", ry: "36%" }, { cx: "22%", cy: "76%", rx: "28%", ry: "30%" }],
  [{ cx: "40%", cy: "60%", rx: "46%", ry: "38%" }, { cx: "84%", cy: "24%", rx: "24%", ry: "30%" }],
  [{ cx: "54%", cy: "46%", rx: "40%", ry: "42%" }, { cx: "16%", cy: "20%", rx: "26%", ry: "26%" }],
];
function Wash({ hue, hue2, v = 0, strong = 0.5 }: { hue: string; hue2?: string; v?: number; strong?: number }) {
  const [a, b] = WASH[v % WASH.length];
  return (
    <svg className={s.wash} aria-hidden="true">
      <g filter="url(#wcBloom)">
        <ellipse {...a} fill={hue} opacity={strong} />
        <ellipse {...b} fill={hue2 ?? hue} opacity={strong * 0.8} />
      </g>
    </svg>
  );
}

/** Paint look: the progress bar as one brush stroke that sweeps out to its length. */
function BrushBar({ d, color }: { d: Row; color: string }) {
  const t = d.target ?? 0;
  const pct = t ? Math.max(2, Math.min(100, (d.done / t) * 100)) : 0;
  return (
    <svg className={s.brushBar} aria-hidden="true">
      <rect x="0" y="35%" width="100%" height="30%" rx="5" fill={color} opacity="0.14" filter="url(#wcBrush)" />
      <rect className={s.brushFill} x="0" y="14%" width={`${pct}%`} height="72%" rx="8" fill={color} opacity="0.88" filter="url(#wcBrush)" />
    </svg>
  );
}

/** Paint look: the day's score as a brushed ring. */
function BrushRing({ total, done }: { total: number; done: number }) {
  const pct = total ? done / total : 0;
  const c = 2 * Math.PI * 44;
  return (
    <svg className={s.rangoli} viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="44" fill="none" stroke="#eeb4a8" strokeOpacity="0.35" strokeWidth="13" filter="url(#wcBrush)" />
      <circle cx="60" cy="60" r="44" fill="none" stroke="#e07f52" strokeOpacity="0.9" strokeWidth="15" strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 60 60)" strokeLinecap="round" filter="url(#wcBrush)" />
    </svg>
  );
}

/** Anime look: a glowing gauge, one tick per goal. */
function AnimeRing({ total, done }: { total: number; done: number }) {
  const n = Math.max(total, 1);
  const pct = total ? done / total : 0;
  const c = 2 * Math.PI * 46;
  return (
    <svg className={s.rangoli} viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <linearGradient id="anGauge" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7ff6ff" />
          <stop offset="0.5" stopColor="#9b8cff" />
          <stop offset="1" stopColor="#ff7ac8" />
        </linearGradient>
        <filter id="anGlow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="3.2" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <circle cx="60" cy="60" r="46" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="9" />
      <circle cx="60" cy="60" r="46" fill="none" stroke="url(#anGauge)" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 60 60)" filter="url(#anGlow)" />
      {Array.from({ length: n }, (_, i) => (
        <rect key={i} x="59" y="4" width="2" height="5" rx="1" fill={i < done ? "#ffffff" : "rgba(255,255,255,0.3)"} transform={`rotate(${(360 / n) * i + 180 / n} 60 60)`} />
      ))}
      <circle cx="60" cy="60" r="34" fill="rgba(10,16,48,0.55)" stroke="rgba(255,255,255,0.12)" />
    </svg>
  );
}

function WashRing({ total, done }: { total: number; done: number }) {
  const pct = total ? done / total : 0;
  const c = 2 * Math.PI * 44;
  return (
    <svg className={s.rangoli} viewBox="0 0 120 120" aria-hidden="true">
      <g filter="url(#wcPaint)">
        <circle cx="60" cy="60" r="54" fill="#f6ead2" />
        <circle cx="60" cy="60" r="44" fill="none" stroke="#eeb4a8" strokeOpacity="0.45" strokeWidth="14" />
        <circle cx="60" cy="60" r="44" fill="none" stroke="#e79a6a" strokeWidth="14" strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 60 60)" strokeLinecap="round" />
      </g>
      <circle cx="60" cy="60" r="34" fill="#fbf8f1" />
    </svg>
  );
}

const isYesNo = (d: Row) => d.target === 1 && d.unit === "days";

/** Dec 31 (his call): "When I change the date on the dashboard... each digit should like change like a slot machine."
 *  Each digit is a reel that spins down to its number; the dashboard remounts on a date change, so it spins again. */
function Slot({ v }: { v: string | number }) {
  const str = String(v);
  return (
    // Keyed by its value: a new number spins once, an unchanged one stays still.
    <span className={s.slot} key={str}>
      <span className="visually-hidden">{str}</span>
      {[...str].map((ch, i) =>
        /\d/.test(ch) ? (
          <span key={i} className={s.reel} aria-hidden="true">
            <span className={s.strip} style={{ "--d": Number(ch), "--i": i } as CSSProperties}>
              {"01234567890123456789".split("").map((n, k) => (
                <span key={k}>{n}</span>
              ))}
            </span>
          </span>
        ) : (
          <span key={i} aria-hidden="true">{ch}</span>
        ),
      )}
    </span>
  );
}

function Bar({ d, color }: { d: Row; color: string }) {
  const t = d.target ?? 0;
  const pct = t ? Math.min(100, (d.done / t) * 100) : 0;
  return (
    <span className={s.bar} aria-hidden="true" style={{ "--pct": pct, "--pcti": Math.round(t ? (d.done / t) * 100 : 0) } as CSSProperties}>
      <span className={s.fill} style={{ width: `${pct}%`, background: color }} />
    </span>
  );
}

function GoalRow({ d, color, open, week, look }: { d: Row; color: string; open: Open; week?: Row; look: Look }) {
  const wcl = look === "watercolor" || look === "paint";
  const t = d.target;
  const u = unitOf(d);
  const yesno = t === 1 && d.unit === "days";
  const wk = week?.target ? Math.round((week.done / week.target) * 100) : null;
  const quiet = look === "banner" && met(d) && !over(d); // his Dec 31 call: just "Done", no "Goal met"
  const note = !t ? "Rest day" : yesno ? (met(d) ? "Done" : "Not yet") : over(d) ? `${num(d.done - t, d.fine)} over` : met(d) ? "Goal met" : `${num(t - d.done, d.fine)} ${d.limit ? "left" : "to go"}`;
  return (
    <button type="button" className={s.row} style={{ "--ink": color } as CSSProperties} onClick={(e) => open(e.currentTarget, d)} data-met={met(d) || undefined}>
      <span className={s.rowTop}>
        <span className={s.label}>{d.label}</span>
        {wk !== null && <span className={s.week}>Week <Slot v={`${wk}%`} /></span>}
        {over(d) ? <span className={s.stamp}>Over</span> : met(d) ? <span className={s.flower} aria-label="Done">{look === "comic" ? "Done!" : look === "banner" ? "Done" : look === "anime" ? "Clear" : wcl ? "done!" : "✿"}</span> : null}
      </span>
      {t && !yesno ? (
        <span className={s.value}>
          <b><Slot v={num(d.done, d.fine)} /></b> / <Slot v={num(t, d.fine)} /> {u} {!quiet && <i>· {note}</i>}
        </span>
      ) : quiet ? null : (
        <span className={s.value}>
          <i>{note}</i>
        </span>
      )}
      {t && !yesno ? look === "paint" ? <BrushBar d={d} color={color} /> : <Bar d={d} color={color} /> : null}
      {wcl && <WatercolorSticker kind={doodleFor(d.id, d.kind, d.label)} className={s.rowSticker} />}
    </button>
  );
}

/** Banner look: weight as a row in Daily goals (his Dec 31 call). His later call: taking the weight is a daily
 *  yes/no goal, like cooking. The target shows, and once today's weight is logged the row is Done. */
function WeightRow({ w, color, open }: { w: W; color: string; open: (el: HTMLElement) => void }) {
  const has = w.now !== undefined;
  return (
    <button type="button" className={s.row} style={{ "--ink": color } as CSSProperties} onClick={(e) => open(e.currentTarget)} data-met={has || undefined}>
      <span className={s.rowTop}>
        <span className={s.label}>Weight</span>
        {has && <span className={s.flower} aria-label="Done">Done</span>}
      </span>
      <span className={s.value}>
        {has ? (
          <>
            <b>{num(w.now!, true)}</b> lb <i>· goal {num(w.target, true)}</i>
          </>
        ) : (
          <i>Not yet · goal {num(w.target, true)} lb</i>
        )}
      </span>
    </button>
  );
}

/** Banner look, his Dec 31 call ("maybe combined yes and no goal together"): the yes/no daily goals (cooking,
 *  weighing in) sit together as check tiles, filled in with a big tick once done. */
function CheckTile({ label, done, sub, color, onOpen }: { label: string; done: boolean; sub?: string; color: string; onOpen: (el: HTMLElement) => void }) {
  return (
    <button type="button" className={s.check} data-met={done || undefined} style={{ "--ink": color } as CSSProperties} onClick={(e) => onOpen(e.currentTarget)} aria-label={`${label} ${done ? "Done" : "Not yet"}`}>
      <span className={s.checkBox} aria-hidden="true">
        {done && (
          <svg viewBox="0 0 24 24"><path d="M4 12.5l5 5L20 6" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        )}
      </span>
      <span className={s.checkText}>
        <span className={s.checkLabel}>{label}</span>
        <span className={s.checkSub}>{done ? sub || "Done" : sub ? `Not yet · ${sub}` : "Not yet"}</span>
      </span>
    </button>
  );
}

/** Dec 31 (his call: "Explore more font style as well as chart and graph style. For anime."): switchable
 *  font and chart styles on the banner dashboard, kept until a page refresh. */
const FONTS = [
  ["now", "Current"],
  ["hud", "Game HUD"],
  ["sport", "Sports anime"],
  ["round", "Rounded UI"],
  ["title", "Title card"],
] as const;
const CHARTS = [
  ["now", "Current"],
  ["hp", "HP segments"],
  ["slash", "Slash bar"],
  ["ring", "Power ring"],
  ["pips", "Energy pips"],
] as const;
// His Dec 31 call: he liked the font (Game HUD, the default then) and none of those four charts. The font is
// now fixed; the earlier charts stay in the CSS but leave the picker, which offers a fresh set.
let pickedFont = "hud";
let pickedChart = "fill";
// His Dec 31 references (a flat yellow fashion poster, a torn red-and-navy split panel, an indigo woodblock print):
// three dashboard looks inspired by their style only, with original shapes. "Banner" is the look before them.
let pickedTheme = "poster";
// His Dec 31 notes: "I liked the post[er] look the most ... keep that, and give more color pallete options to choose,
// as well as charts type such as default, big number, stat column" / "remove other styles." Poster is the only look;
// the other looks leave the Style button (their code stays in git history and the CSS).
let pickedPal = "mustard";
let pickedPosterChart = "default";
const PALETTES = [
  ["mustard", "Mustard", "#f1c40f"],
  ["coral", "Coral", "#ff7a59"],
  ["mint", "Mint", "#4fd1a5"],
  ["sky", "Sky", "#7cc6f2"],
  ["pink", "Pink", "#ff9cbc"],
  ["lilac", "Lilac", "#b9a6ff"],
] as const;
// His later note: "i like the new woodblock style too, keep that too". Two looks stay: Poster and the ink Woodblock.
const LOOKS = [
  ["poster", "Poster"],
  ["wood", "Woodblock"],
] as const;
const POSTER_CHARTS = [
  ["default", "Default"],
  ["meter", "Big number"],
  ["column", "Stat column"],
] as const;
const THEMES = [
  ["poster", "Poster"],
  ["wood", "Woodblock"],
  ["print", "Indigo print"],
  ["banner", "Banner"],
] as const;
const CHARTS_NEW = [
  ["fill", "Energy fill"],
  ["meter", "Big number"],
  ["column", "Stat column"],
  ["power", "Power level"],
] as const;

function StylePicker({ theme, pal, chart, setTheme, setPal, setChart }: { theme: string; pal: string; chart: string; setTheme: (v: string) => void; setPal: (v: string) => void; setChart: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => setReady(true), []);
  useEffect(() => {
    if (!open) return;
    const off = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", off);
    return () => document.removeEventListener("pointerdown", off);
  }, [open]);
  if (!ready) return null;
  // Portaled to the body: the dashboard sits inside a transformed wrapper, which would pin a fixed box to it.
  return createPortal(
    <div className={s.picker} ref={box}>
      {open && (
        <div className={s.pickPanel} role="group" aria-label="Dashboard style">
          <p>Look</p>
          <div>
            {LOOKS.map(([k, name]) => (
              <button key={k} type="button" aria-pressed={theme === k} onClick={() => setTheme(k)}>{name}</button>
            ))}
          </div>
        </div>
      )}
      <button type="button" className={s.pickBtn} aria-expanded={open} onClick={() => setOpen(!open)}>Style</button>
    </div>,
    document.body,
  );
}

function Card({ title, hue, score, children, wide, paint, hue2, v, art }: { title: string; hue: string; score: string; children: React.ReactNode; wide?: boolean; paint?: boolean; hue2?: string; v?: number; art?: { kind: string; kinds?: string[] } }) {
  return (
    <section className={s.card} style={{ "--hue": hue } as CSSProperties} data-wide={wide || undefined} data-title={title}>
      {art && (
        <div className={`habit-stats ${s.bannerWrap}`} data-kind={art.kind}>
          <HabitHero kind={art.kind} kinds={art.kinds} noNumber />
          <dl className="stats visually-hidden">
            <div>
              <dt>{title}</dt>
              <dd>{score}</dd>
            </div>
          </dl>
          <span className={s.bannerScore}><Slot v={score} /></span>
        </div>
      )}
      {paint && <Wash hue={hue} hue2={hue2} v={v} strong={0.42} />}
      <header className={s.arch}>
        {paint && (
          <svg className={s.swash} aria-hidden="true">
            <rect x="0" y="22%" width="96%" height="62%" rx="10" fill={hue} opacity="0.55" filter="url(#wcBrush)" />
          </svg>
        )}
        <h2 className={s.cardTitle}>{title}</h2>
        <span className={s.score}>{score}</span>
      </header>
      <div className={s.print} aria-hidden="true" />
      <div className={s.rows}>{children}</div>
    </section>
  );
}

/** Dec 31 (his call): Move, Exercise and Stand as rings, like an Apple Watch, with the numbers beside.
 *  Poster draws each ring as ten blocks like its bars (white when empty, the ring's colour when filled). */
const RING_INK: Record<string, string> = { move: "#ef3e6d", exercise: "#5fbf1f", stand: "#16b3cf" };
const arc = (r: number, a0: number, a1: number) => {
  const p = (a: number) => `${50 + r * Math.cos(a)} ${50 + r * Math.sin(a)}`;
  return `M ${p(a0)} A ${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${p(a1)}`;
};
function Rings({ rows }: { rows: Row[] }) {
  const R = [42, 30, 18];
  const SEG = 10;
  return (
    <div className={s.rings}>
      <svg viewBox="0 0 100 100" className={s.ringArt} role="img" aria-label={rows.map((d) => `${d.label} ${num(d.done)} of ${num(d.target ?? 0)} ${d.unit}`).join(", ")}>
        {rows.map((d, i) => {
          const r = R[i] ?? 12;
          const c = 2 * Math.PI * r;
          const f = d.target ? Math.min(1, d.done / d.target) : 0;
          const lit = Math.floor(f * SEG + 1e-9);
          return (
            <g key={d.id}>
              <g className={s.ringSmooth} transform="rotate(-90 50 50)">
                <circle cx="50" cy="50" r={r} className={s.ringTrack} style={{ stroke: RING_INK[d.id] }} />
                <circle cx="50" cy="50" r={r} className={s.ringFill} style={{ stroke: RING_INK[d.id], strokeDasharray: `${c * f} ${c}` }} />
              </g>
              <g className={s.ringBlocks}>
                {Array.from({ length: SEG }, (_, k) => {
                  const a0 = -Math.PI / 2 + (k / SEG) * 2 * Math.PI;
                  const a1 = a0 + (2 * Math.PI) / SEG;
                  const dpath = arc(r, a0, a1);
                  return (
                    <g key={k}>
                      <path d={dpath} className={s.blockEdge} />
                      <path d={dpath} className={s.blockFace} style={{ stroke: k < lit ? RING_INK[d.id] : "#fff" }} />
                    </g>
                  );
                })}
              </g>
            </g>
          );
        })}
      </svg>
      <dl className={s.ringList}>
        {rows.map((d) => (
          <div key={d.id}>
            <dt style={{ color: RING_INK[d.id] }}>{d.label}</dt>
            <dd>
              <strong>{num(d.done)}</strong> / {num(d.target ?? 0)} {d.unit}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function IndiaDash({ pairs, weight, open, openWeight, openRest, look = "india" }: { pairs: { d: Row; w: Row }[]; weight?: W; open: Open; openWeight: (el: HTMLElement) => void; openRest: (el: HTMLElement) => void; look?: Look }) {
  const comic = look === "comic";
  const anime = look === "anime";
  const banner = look === "banner";
  const paint = look === "paint";
  const wc = look === "watercolor" || paint;
  const HUE = comic ? HUE_COMIC : wc ? HUE_WC : anime ? HUE_ANIME : banner ? HUE_BANNER : HUE_INDIA;
  const inkOf = (d: Row, fallback: string) => (comic ? GOAL_INK[d.id] ?? fallback : wc ? GOAL_WC[d.id] ?? fallback : anime ? GOAL_ANIME[d.id] ?? fallback : banner ? (d.id === "water" || /water/i.test(d.label) ? "#1e88e5" : GOAL_INK[d.id]) ?? fallback : fallback);
  const day = pairs.map((p) => p.d);
  const set = day.filter((r) => r.target && !r.limit);
  const done = set.filter(met).length;
  // Demo only: ?hide=cardio,strength hides sections, for checking the layout with fewer columns.
  const hide = typeof window !== "undefined" && isDemo() ? (new URLSearchParams(window.location.search).get("hide") ?? "").split(",") : [];
  const g0 = (gs: string[]) => pairs.filter(({ d, w }) => gs.includes(d.group) && (d.target || (d.group === "cardio" && w?.target)));
  const g = (gs: string[]) => (gs.some((x) => hide.includes(x === "workouts" ? "strength" : x === "calories" || x === "macros" ? "nutrition" : x)) ? [] : g0(gs));
  const daily = g(["daily"]);
  const cardio = g(["cardio"]);
  const food = g(["calories", "macros"]);
  const str = g(["workouts"]);
  const dayPlan = str.filter(({ d }) => ["legs", "push", "pull"].includes(d.id));
  const reps = str.filter(({ d }) => !["legs", "push", "pull"].includes(d.id));
  const scoreOf = (rows: { d: Row }[]) => {
    const t = rows.filter(({ d }) => d.target);
    const ok = t.filter(({ d }) => (d.limit ? !over(d) : met(d))).length;
    return t.length ? `${ok}/${t.length}` : "Rest";
  };
  /** Banner look: weight counts as one more daily goal, done once today's weight is logged. */
  const dailyWithWeight = () => {
    const t = daily.filter(({ d }) => d.target);
    const ok = t.filter(({ d }) => (d.limit ? !over(d) : met(d))).length + (weight?.now !== undefined ? 1 : 0);
    return `${ok}/${t.length + 1}`;
  };
  const cardioAvg = cardio.filter(({ w }) => w?.target).map(({ w }) => Math.min(100, (w.done / w.target!) * 100));
  const cheer = !set.length ? "" : done === set.length ? (comic ? "Every goal! YATTA!" : anime || banner ? "Mission complete!" : wc ? "Every goal met. Lovely day." : "Every goal met. Shabash!") : done * 2 >= set.length ? "More than halfway there." : "Every bit counts.";
  const gap = weight?.now !== undefined ? Math.round(Math.abs(weight.now - weight.target) * 10) / 10 : null;
  const dayName = (id: string) => (id === "legs" ? "Leg day" : id === "push" ? "Push day" : "Pull day");
  const [font] = useState(pickedFont);
  const [theme, setThemeState] = useState<string>("poster");
  // The saved look is read after the first paint, so the static page and the browser agree.
  useEffect(() => {
    setThemeState(demoStyle());
    // Dec 31 (his call): "Put the style option in the three dots." The menu sets it; follow along here.
    const on = (e: Event) => { const v = (e as CustomEvent<string>).detail; pickedTheme = v; setThemeState(v); };
    window.addEventListener("demo-style", on);
    return () => window.removeEventListener("demo-style", on);
  }, []);
  const setTheme = (v: string) => { pickedTheme = v; setThemeState(v); setDemoStyle(v as "poster" | "wood"); };
  // His later call: "remove the other color options and chart options. Only keep the default." Poster stays
  // mustard with its default charts; the Style button only picks Poster or Woodblock.
  const [pal, setPalState] = useState("mustard");
  const setPal = (v: string) => { pickedPal = v; setPalState(v); };
  const [pchart, setPchartState] = useState("default");
  const setPchart = (v: string) => { pickedPosterChart = v; setPchartState(v); };
  const [chart, setChartState] = useState(pickedChart);
  const setChart = (v: string) => { pickedChart = v; setChartState(v); };
  return (
    <div className={s.dash} data-look={paint ? "watercolor" : look} data-paint={paint || undefined} data-font={banner ? font : undefined} data-chart={banner && theme === "banner" ? chart : banner && theme === "poster" && pchart !== "default" ? pchart : undefined} data-theme={banner && theme !== "banner" ? theme : undefined} data-pal={banner && theme === "poster" ? pal : undefined}>
      {/* Dec 31 (his call): the Style button moved into the three-dot menu. */}
      {false && banner && <StylePicker theme={theme} pal={pal} chart={pchart} setTheme={setTheme} setPal={setPal} setChart={setPchart} />}
      {paint && <PaintDefs />}
      {!comic && !wc && !anime && !banner && <div className={s.toran} aria-hidden="true" />}
      <div className={s.hero}>
        <div className={s.scoreBox}>
          {paint && <Wash hue="#eeb4a8" hue2="#e3b25a" v={0} strong={0.45} />}
          {banner && (
            <span className={s.kpiArt}>
              <HabitArt kind="daily" hero />
            </span>
          )}
          {anime || banner ? <AnimeRing total={set.length} done={done} /> : comic ? <Burst total={set.length} done={done} /> : paint ? <BrushRing total={set.length} done={done} /> : wc ? <WashRing total={set.length} done={done} /> : <Rangoli total={set.length} done={done} />}
          <div className={s.scoreText}>
            <span className={s.big}>
              <Slot v={done} />
              <small>/<Slot v={set.length} /></small>
            </span>
            <span className={s.sub}>goals met</span>
            <span className={s.cheer}>{cheer}</span>
          </div>
        </div>
        <div className={s.kpis}>
          <Kpi hue={HUE.daily} label="Daily goals" value={scoreOf(daily)} art={wc ? "shoe" : undefined} paint={paint} v={0} scene={banner ? "steps" : undefined} />
          <Kpi scene={banner ? "run" : undefined} paint={paint} v={1} art={wc ? "bike" : undefined} hue={HUE.cardio} label="Cardio this week" value={cardioAvg.length ? `${Math.round(cardioAvg.reduce((a, b) => a + b, 0) / cardioAvg.length)}%` : "–"} />
          <Kpi hue={HUE.strength} label="Strength" value={scoreOf(str)} art={wc ? "dumbbell" : undefined} paint={paint} v={2} scene={banner ? "workouts" : undefined} />
          <Kpi hue={HUE.food} label="Nutrition in range" value={scoreOf(food)} art={wc ? "apple" : undefined} paint={paint} v={3} scene={banner ? "protein" : undefined} />
          {weight && (
            <button type="button" className={s.kpi} style={{ "--hue": HUE.weight } as CSSProperties} onClick={(e) => openWeight(e.currentTarget)}>
              {paint && <Wash hue={HUE.weight} v={1} strong={0.5} />}
              {banner && (
                <span className={s.kpiArt} data-kind="weight">
                  <HabitArt kind="weight" hero />
                </span>
              )}
              {wc && <WatercolorSticker kind="scale" className={s.kpiSticker} />}
              <span className={s.kpiLabel}>Weight</span>
              <span className={s.kpiValue}>{weight.now !== undefined ? num(weight.now, true) : "–"}</span>
              <span className={s.kpiSub}>{gap !== null ? `goal ${num(weight.target, true)} lb · ${num(gap, true)} to go` : "no weigh-in today"}</span>
            </button>
          )}
        </div>
      </div>
      <div className={s.grid}>
        {(daily.length > 0 || (banner && weight)) && (
          <Card title="Daily goals" hue={HUE.daily} score={banner && weight ? dailyWithWeight() : scoreOf(daily)} paint={paint} hue2={HUE.food} v={0} art={banner ? { kind: "daily" } : undefined}>
            {banner ? (
              <>
                {daily.some(({ d }) => d.kind === "ring") && <Rings rows={daily.filter(({ d }) => d.kind === "ring").map(({ d }) => d)} />}
                {daily.filter(({ d }) => !isYesNo(d) && d.kind !== "ring").map(({ d }) => (
                  <GoalRow key={d.id} d={d} color={inkOf(d, (d.id === "steps" && "#e2711d") || HUE.daily)} open={open} look={look} />
                ))}
                <div className={s.checks}>
                  {weight && <CheckTile label="Weigh-in" done={weight.now !== undefined} sub={weight.now !== undefined ? `${num(weight.now, true)} lb · goal ${num(weight.target, true)}` : `goal ${num(weight.target, true)} lb`} color={HUE.weight} onOpen={openWeight} />}
                  {daily.filter(({ d }) => isYesNo(d)).map(({ d }) => (
                    <CheckTile key={d.id} label={d.label} done={met(d)} color={inkOf(d, HUE.daily)} onOpen={(el) => open(el, d)} />
                  ))}
                </div>
              </>
            ) : (
              daily.map(({ d }) => <GoalRow key={d.id} d={d} color={inkOf(d, (d.id === "steps" && "#e2711d") || HUE.daily)} open={open} look={look} />)
            )}
          </Card>
        )}
        {food.length > 0 && (
          <Card title="Nutrition" hue={HUE.food} score={scoreOf(food)} paint={paint} hue2={HUE.daily} v={1} art={banner ? { kind: "protein" } : undefined}>
            {food.map(({ d }) => (
              <GoalRow key={d.id} d={d} color={inkOf(d, MACRO[d.id] ?? HUE.food)} open={open} look={look} />
            ))}
          </Card>
        )}
          {/* Dec 31 (his call): "in the cardio banner, it should be only the running ninja, not all three combined together." */}
        {cardio.length > 0 && (
          <Card art={banner ? { kind: "run" } : undefined} paint={paint} hue2={HUE.weight} v={2} title="Cardio" hue={HUE.cardio} score={cardioAvg.length ? `${Math.round(cardioAvg.reduce((a, b) => a + b, 0) / cardioAvg.length)}%` : "–"}>
            {cardio.map(({ d, w }) => (
              <GoalRow key={d.id} d={d} week={w} color={inkOf(d, HUE.cardio)} open={open} look={look} />
            ))}
          </Card>
        )}
        {str.length > 0 && (
          <Card title="Strength" hue={HUE.strength} score={scoreOf(str)} paint={paint} hue2={HUE.daily} v={3} art={banner ? { kind: "workouts" } : undefined}>
            {dayPlan.length ? (
              dayPlan.map(({ d }) => (
                <button key={d.id} type="button" className={s.dayRow} data-met={d.done >= 1 || undefined} onClick={(e) => open(e.currentTarget, d)}>
                  <span className={s.label}>{dayName(d.id)}</span>
                  <i>{d.done >= 1 ? (comic ? "Done!" : banner ? "Done" : anime ? "Clear" : wc ? "done!" : "Done ✿") : "Planned today"}</i>
                </button>
              ))
            ) : (
              <button type="button" className={s.dayRow} onClick={(e) => openRest(e.currentTarget)}>
                <span className={s.label}>Rest day</span>
                <i>No split planned</i>
              </button>
            )}
            {reps.map(({ d }) => (
              <GoalRow key={d.id} d={d} color={HUE.strength} open={open} look={look} />
            ))}
          </Card>
        )}
      </div>
    </div>
  );
}

function Kpi({ hue, label, value, art, paint, v, scene }: { hue: string; label: string; value: string; art?: string; paint?: boolean; v?: number; scene?: string }) {
  return (
    <div className={s.kpi} style={{ "--hue": hue } as CSSProperties}>
      {scene && (
        <span className={s.kpiArt} data-kind={scene}>
          <HabitArt kind={scene} hero />
        </span>
      )}
      {paint && <Wash hue={hue} v={v} strong={0.5} />}
      {art && <WatercolorSticker kind={art} className={s.kpiSticker} />}
      <span className={s.kpiLabel}>{label}</span>
      <span className={s.kpiValue}>{value}</span>
    </div>
  );
}
