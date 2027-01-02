/**
 * The demo dashboard (?demo=1): four sections (Daily goals, Nutrition, Cardio, Strength), each opening with its detail
 * page banner (the same live scene as the detail pages), then the goal rows. It is drawn in one of the two design
 * systems, Poster or Woodblock (data-theme on .dash, picked in the three-dot menu; see docs/DESIGN-SYSTEMS.md).
 * data-look="banner" carries the shared layer under both, data-font="hud" the Game HUD lettering they share.
 */
import { demoStyle } from "@/lib/demoStyle";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { addScores, type Row } from "./GoalProgressView";
import s from "./IndiaDash.module.css";
import { isDemo } from "@/lib/demo";
import { HabitHero } from "./HabitScene";
import { isHomeMeal } from "@/lib/activity";
import { isNewPerson } from "@/lib/session";

const num = (n: number, fine = false) => (fine ? (Math.round(n * 10) / 10).toLocaleString("en-US") : Math.round(n).toLocaleString("en-US"));
type W = { now?: number; start: number; target: number };
type Open = (el: HTMLElement, d: Row) => void;
type Look = "poster" | "wood";

/** Section colours: his habit hues as on the banners (steps orange, swimming blue, workouts pink, protein green, weight teal). */
const HUE = { daily: "#ff8a1f", cardio: "#12b5d8", strength: "#d6409f", food: "#2e9e4f", weight: "#0e7490" };
/** Each goal's own ink, as on the comic pages: protein green, carbs purple, fat yellow, calories orange. */
const GOAL_INK: Record<string, string> = { steps: "#ff8a1f", run: "#ff5a36", ride: "#1fb89a", swim: "#12b5d8", kcal: "#ff8a1f", protein: "#2e9e4f", carbs: "#7c5cff", fat: "#e6b400" };
/** Water is always blue (his call). */
const WATER = "#1e88e5";

const unitOf = (d: Row) => (d.unit === "days" || d.unit === "steps" || d.unit === "reps" ? (d.unit === "days" ? "" : d.unit) : d.unit);
const met = (d: Row) => !!d.target && !d.limit && d.done >= d.target;
const over = (d: Row) => !!d.target && !!d.limit && d.done > d.target;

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

function GoalRow({ d, color, open, week }: { d: Row; color: string; open: Open; week?: Row }) {
  const t = d.target;
  const u = unitOf(d);
  const yesno = t === 1 && d.unit === "days";
  const wk = week?.target ? Math.round((week.done / week.target) * 100) : null;
  const quiet = met(d) && !over(d); // his Dec 31 call: just "Done", no "Goal met"
  // Dec 31: a session logged on an unplanned day shows what was done, not "Rest day".
  const note = !t ? (d.done > 0 ? `${num(d.done, d.fine)} ${u} today` : "Rest day") : yesno ? (met(d) ? "Done" : "Not yet") : over(d) ? `${num(d.done - t, d.fine)} over` : `${num(t - d.done, d.fine)} ${d.limit ? "left" : "to go"}`;
  // Over a limit (calories, carbs, fat) is an OVER tag, never red (his call).
  const tag = over(d) ? <span className={s.stamp}>Over</span> : met(d) ? <span className={s.flower} aria-label="Done">Done</span> : null;
  // Dec 31 (his call): "done should be under the week progress, so that the week progress is right align".
  const under = wk !== null && tag;
  // Jan 1: a weekly distance with no race plan has no number for the day, so the row shows the week itself.
  if (!t && week?.own && week.target) return <WeekRow d={week} day={d} color={color} open={open} />;
  // Jan 1: no goal and no plan for the week: the week's distance so far, with no number to reach.
  if (!t && week && !week.target && d.group === "cardio") return <WeekRow d={week} day={d} color={color} open={open} />;
  const text = t && !yesno ? (
    <>
      <b><Slot v={num(d.done, d.fine)} /></b> / <Slot v={num(t, d.fine)} /> {u} {!quiet && <i>· {note}</i>}
    </>
  ) : quiet ? null : <i>{note}</i>;
  return (
    <button type="button" data-row={pageOf(d)} className={s.row} style={{ "--ink": color } as CSSProperties} onClick={(e) => open(e.currentTarget, d)} data-met={met(d) || undefined}>
      <span className={s.rowTop}>
        <span className={s.label}>{d.label}</span>
        {wk !== null && <span className={s.week} style={{ "--wk": Math.min(100, Math.max(0, wk)) } as CSSProperties}>Week <Slot v={`${wk}%`} /></span>}
        {!under && tag}
      </span>
      {under ? (
        <span className={`${s.value} ${s.valueTag}`}>
          <span>{text}</span>
          {tag}
        </span>
      ) : text ? (
        <span className={s.value}>{text}</span>
      ) : null}
      {t && !yesno ? <Bar d={d} color={color} /> : null}
    </button>
  );
}

/** A weekly distance they set themselves: the week's miles or meters against it, with the same bar and Done stamp. */
function WeekRow({ d, day, color, open }: { d: Row; day: Row; color: string; open: Open }) {
  const t = d.target ?? 0;
  if (!t)
    return (
      <button type="button" data-row={pageOf(d)} className={s.row} style={{ "--ink": color } as CSSProperties} onClick={(e) => open(e.currentTarget, day)}>
        <span className={s.rowTop}>
          <span className={s.label}>{d.label}</span>
        </span>
        <span className={s.value}>
          <b><Slot v={num(d.done, d.fine)} /></b> {unitOf(d)} this week
        </span>
      </button>
    );
  const u = unitOf(d);
  return (
    <button type="button" data-row={pageOf(d)} className={s.row} style={{ "--ink": color } as CSSProperties} onClick={(e) => open(e.currentTarget, day)} data-met={met(d) || undefined}>
      <span className={s.rowTop}>
        <span className={s.label}>{d.label}</span>
        {met(d) && <span className={s.flower} aria-label="Done">Done</span>}
      </span>
      <span className={s.value}>
        <b><Slot v={num(d.done, d.fine)} /></b> / <Slot v={num(t, d.fine)} /> {u} this week {!met(d) && <i>· {num(t - d.done, d.fine)} to go</i>}
      </span>
      <Bar d={d} color={color} />
    </button>
  );
}

/** Dec 31 (his call): "for home meal, don't mark it as done or not. It is just if I have taken home meal for breakfast,
 *  lunch, or dinner or not... So it's view only." Jan 1 (his call): any options goal of their own shows the same way.
 *  One box per option, filled once logged; nothing to tap but the row, which opens its page. */
function OptionBoxes({ d, open }: { d: Row; open: Open }) {
  const opts = d.picks?.options ?? [];
  const mask = d.picks?.mask ?? 0;
  const unnamed = !!d.picks?.unnamed;
  const counts = d.picks?.counts;
  const had = opts.filter((o) => (mask >> o.bit) & 1);
  const said = counts ? opts.map((o, i) => `${o.label} ${counts[i]}`).join(", ") : unnamed ? (isHomeMeal(d.label) ? "a meal at home, which one not noted" : "logged, which one not noted") : had.length ? had.map((o) => o.label).join(", ") : "none logged";
  // Dec 31 (his calls): "It should show three meals, and whatever you take, it will get filled." Jan 2 (his call, "Any
  // meal"): it counts in the done number, done once any option is logged, with the same Done stamp as other goals.
  // A tap opens the goal's page, like every other row.
  const met = !!d.score?.set && d.score.done >= d.score.set;
  return (
    <button type="button" data-row={pageOf(d)} className={`${s.row} ${s.meals}`} data-met={met || undefined} onClick={(e) => open(e.currentTarget, d)} aria-label={`${d.label}: ${said}${met ? ". Done" : ""}`}>
      <span className={s.rowTop}>
        <span className={s.mealsLabel}>{d.label}</span>
        {met && <span className={s.flower} aria-hidden="true">Done</span>}
      </span>
      <span className={s.mealsList} aria-hidden="true">
        {opts.map((o, i) => (
          <span key={o.bit} className={s.meal} data-had={(counts ? counts[i] > 0 : had.includes(o)) || undefined}>
            {o.label}
            {counts && <b className={s.mealCount}>{counts[i]}</b>}
          </span>
        ))}
        {unnamed && <span className={s.mealNote}>{isHomeMeal(d.label) ? "Meal not noted" : "Which one not noted"}</span>}
      </span>
    </button>
  );
}

/** What the page behind a row is called there, so the ninja's tour can say "Open Running" (components/GuidedTour.tsx). */
const pageOf = (d: Row) => ({ run: "Running", ride: "Biking", swim: "Swimming" } as Record<string, string>)[d.id] ?? (d.group === "calories" || d.group === "macros" ? "Nutrition" : d.label);

/** His Dec 31 call ("maybe combined yes and no goal together"): the yes/no daily goals (cooking,
 *  weighing in) sit together as check tiles, filled in with a big tick once done. */
/** Jan 2 (his call): own goals can sit in any section: a number shows as a row, yes or no as a tile, options as boxes. */
const isOwn = (d: Row) => d.id.startsWith("custom-");
function OwnGoals({ rows, color, open }: { rows: Row[]; color: string; open: Open }) {
  const checks = rows.filter(isYesNo);
  return (
    <>
      {rows.filter((d) => !isYesNo(d) && d.kind !== "options").map((d) => (
        <GoalRow key={d.id} d={d} color={color} open={open} />
      ))}
      {checks.length > 0 && (
        <div className={s.checks}>
          {checks.map((d) => (
            <CheckTile key={d.id} label={d.label} done={met(d)} color={color} onOpen={(el) => open(el, d)} />
          ))}
        </div>
      )}
      {rows.filter((d) => d.kind === "options").map((d) => (
        <OptionBoxes key={d.id} d={d} open={open} />
      ))}
    </>
  );
}

function CheckTile({ label, done, sub, color, onOpen }: { label: string; done: boolean; sub?: string; color: string; onOpen: (el: HTMLElement) => void }) {
  return (
    <button type="button" data-row={label === "Weigh-in" ? "Weight" : label} className={s.check} data-met={done || undefined} style={{ "--ink": color } as CSSProperties} onClick={(e) => onOpen(e.currentTarget)} aria-label={`${label} ${done ? "Done" : "Not yet"}`}>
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

/** Dec 31 (his call, a try): the banner number at the top left instead of the top right.
 *  To put it back, set this to "right". */
const SCORE_SIDE: "left" | "right" = "left";

function Card({ title, hue, score, children, art, onBlock }: { title: string; hue: string; score: string; children: React.ReactNode; art: string; onBlock?: (el: HTMLElement) => void }) {
  return (
    <section className={s.card} style={{ "--hue": hue } as CSSProperties} data-title={title}>
      <div className={`habit-stats ${s.bannerWrap}`} data-kind={art}>
        <HabitHero kind={art} noNumber />
        <dl className="stats visually-hidden">
          <div>
            <dt>{title}</dt>
            <dd>{score}</dd>
          </div>
        </dl>
        <span className={s.bannerScore}><Slot v={score} /></span>
      </div>
      {/* Dec 31 (his calls): Nutrition highlights as one block and the whole block opens its page ("only do it for
          nutrition because even in daily goals, each section opens in the specific detail page"). */}
      <div
        className={s.rows}
        data-group={onBlock ? "" : undefined}
        onClick={onBlock ? (e) => { if (!(e.target as HTMLElement).closest("button, a")) onBlock(e.currentTarget); } : undefined}
      >
        {children}
      </div>
    </section>
  );
}

/** Dec 31 (his calls): Move, Exercise and Stand as rings, like an Apple Watch, at half size, with the numbers beside.
 *  "keep it circular. But don't make it like a blocks. Make it a continuous ring color" in both looks. The rings grow
 *  to their value when shown and move to the new value on a date change; the numbers roll like the others. */
const RING_INK: Record<string, string> = { move: "#ef3e6d", exercise: "#5fbf1f", stand: "#16b3cf" };
function Rings({ rows, open }: { rows: Row[]; open: Open }) {
  const R = [42, 30, 18];
  // Start empty, then fill on the next frame, so the ring grows in like the bars.
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const f = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(f);
  }, []);
  return (
    // Dec 31 (his call): the block shows the hand pointer and opens one page with all three ("the detail page should
    // have all three together").
    <button type="button" className={`${s.rings} ${s.ringsBtn}`} onClick={(e) => open(e.currentTarget, { ...rows[0], id: "rings" })} aria-label={`Move, Exercise and Stand: ${rows.map((d) => `${d.label} ${num(d.done)} of ${num(d.target ?? 0)} ${d.unit}`).join(", ")}`}>
      <svg viewBox="0 0 100 100" className={s.ringArt} role="img" aria-label={rows.map((d) => `${d.label} ${num(d.done)} of ${num(d.target ?? 0)} ${d.unit}`).join(", ")}>
        {/* Woodblock only (his Dec 31 call: the rings should "match the style of other bar chart"): the same dry-brush
            streaks the Woodblock bars have, as thin gaps that run along each ring. Poster doesn't use it. */}
        <mask id="ringBrush" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100">
          <rect width="100" height="100" fill="white" />
          <g fill="none" stroke="black" strokeWidth="1.3" strokeLinecap="round">
            {R.flatMap((r) => [r - 2.3, r + 2.1]).map((rr, k) => (
              <circle key={k} cx="50" cy="50" r={rr} strokeDasharray={k % 2 ? "18 9 7 14" : "11 16 24 8"} strokeDashoffset={k * 7} />
            ))}
          </g>
        </mask>
        {rows.map((d, i) => {
          const r = R[i] ?? 12;
          const c = 2 * Math.PI * r;
          const f = shown && d.target ? Math.min(1, d.done / d.target) : 0;
          return (
            <g key={d.id} transform="rotate(-90 50 50)">
              <circle cx="50" cy="50" r={r} className={s.ringTrack} style={{ stroke: RING_INK[d.id] }} />
              {/* Poster (his Dec 31 call): "give rings a very light border strokes", a thin pale edge on both sides. */}
              <circle cx="50" cy="50" r={r + 5} className={s.ringEdge} />
              <circle cx="50" cy="50" r={r - 5} className={s.ringEdge} />
              {/* Nothing done: no fill at all, so the round cap leaves no coloured dot on an empty ring. */}
              <circle cx="50" cy="50" r={r} className={s.ringFill} style={{ stroke: RING_INK[d.id], strokeDasharray: `${c * f} ${c}`, strokeOpacity: f ? 1 : 0 }} />
            </g>
          );
        })}
      </svg>
      <dl className={s.ringList}>
        {rows.map((d) => (
          <div key={d.id} style={{ "--ri": RING_INK[d.id] } as CSSProperties}>
            <dt>{d.label}</dt>
            <dd>
              <strong><Slot v={num(d.done)} /></strong> / <Slot v={num(d.target ?? 0)} /> {d.unit}
            </dd>
          </div>
        ))}
      </dl>
    </button>
  );
}

/**
 * Dec 31 (his call): "When I click multiple times on the goal banner, multiple darts should hit the board." Each click
 * on the Daily goals banner throws one dart: it flies in level from the right, tip to the left, and sticks at once in a
 * different spot on the board's face, at a slightly different angle, drawn like the resting dart with the same white
 * edge. Up to six stay (the oldest goes as a new one lands); three seconds after the last click they fade, and the
 * resting dart in the bull stays. Reduced motion: the dart appears in place without flying. No words, no shake.
 */
const DART_SVG = (() => {
  // Tip at (178, 32), pointing right; the same parts as the banner's resting dart.
  const ink = "#111114";
  const paper = "#f3f3f6";
  const X = (d: number) => (178 - d).toFixed(1);
  const Y = (o: number) => (32 - o).toFixed(1);
  const P = (d: number, o = 0) => `${X(d)},${Y(o)}`;
  const rings = [30, 40, 50, 60].map((d) => `<path d="M${P(d, -6.5)} L${P(d, 6.5)}" stroke="${ink}" stroke-width="2.6"/>`).join("");
  return `<svg viewBox="0 0 180 64" width="100%" height="100%" style="display:block;overflow:visible"><g class="art-figure" stroke-linecap="round" stroke-linejoin="round">
<path d="M${P(0)} L${P(16)}" stroke="${paper}" stroke-width="3"/>
<path d="M${P(16, -6)} L${P(78, -8)} L${P(86, -4)} L${P(86, 4)} L${P(78, 8)} L${P(16, 6)} Z" fill="${paper}" stroke="${ink}" stroke-width="3"/>
${rings}
<path d="M${P(86)} L${P(146)}" stroke="${ink}" stroke-width="6"/>
<path d="M${P(86)} L${P(146)}" stroke="${paper}" stroke-width="1.6" opacity="0.8"/>
<path d="M${P(124)} L${P(140, -28)} L${P(172, -32)} L${P(154)} Z" fill="var(--tc)" stroke="${ink}" stroke-width="3"/>
<path d="M${P(124)} L${P(138, 22)} L${P(166, 30)} L${P(154)} Z" fill="var(--tc)" stroke="${ink}" stroke-width="3"/>
<path d="M${P(130, -4)} L${P(160, -24)}" stroke="${paper}" stroke-width="2" opacity="0.85"/>
</g></svg>`;
})();

function useDarts(root: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let idle = 0;
    let thrown = 0;
    let falling = false;
    let layer: HTMLDivElement | null = null;
    // Jan 1 (his call): the board's face turns slowly, and each thrown dart stays on the spot it hit. A dart keeps its
    // tip's place on the flat, unturned face; each frame it is turned by the face's angle and put back on screen.
    type Stuck = { el: HTMLElement; lx: number; ly: number; w0: number; h: number };
    const stuck: Stuck[] = [];
    let frame = 0;
    const spinOf = (art: SVGSVGElement) => art.querySelector<SVGGElement>(".dart-spin");
    const angleOf = (spin: SVGGElement | null) => {
      const a = spin?.getAnimations()[0];
      const t = a ? Number(a.currentTime ?? 0) : 0;
      return ((t % 60000) / 60000) * Math.PI * 2;
    };
    const follow = () => {
      frame = 0;
      for (let i = stuck.length - 1; i >= 0; i--) if (!stuck[i].el.isConnected) stuck.splice(i, 1);
      if (!stuck.length || !layer) return;
      const hero = layer.parentElement;
      const art = hero?.querySelector<SVGSVGElement>("svg.habit-art");
      const board = art?.querySelector<SVGGElement>(".dart-board");
      const m = board?.getScreenCTM();
      if (hero && art && m && !falling) {
        const hr = hero.getBoundingClientRect();
        const a = angleOf(spinOf(art));
        const [c, s] = [Math.cos(a), Math.sin(a)];
        for (const d of stuck) {
          const p = new DOMPoint(d.lx * c - d.ly * s, d.lx * s + d.ly * c).matrixTransform(m);
          const x = p.x - hr.left;
          // The whole dart stays inside the banner: near the right edge it is drawn a little shorter.
          const w = Math.max(d.w0 * 0.6, Math.min(d.w0, hr.width - 6 - x));
          const h = (d.h * w) / d.w0;
          d.el.style.left = `${x.toFixed(1)}px`;
          d.el.style.top = `${(p.y - hr.top - h / 2).toFixed(1)}px`;
          d.el.style.width = `${w.toFixed(1)}px`;
          d.el.style.height = `${h.toFixed(1)}px`;
        }
      }
      frame = requestAnimationFrame(follow);
    };
    const onClick = (e: MouseEvent) => {
      if (!(e.target as HTMLElement).closest('[data-title="Daily goals"] [data-kind="daily"]')) return;
      const card = (e.target as HTMLElement).closest<HTMLElement>('[data-title="Daily goals"]');
      const hero = card?.querySelector<HTMLElement>('.habit-hero[data-kind="daily"]');
      const art = hero?.querySelector<SVGSVGElement>("svg.habit-art");
      const board = art?.querySelector<SVGGElement>(".dart-board");
      if (!hero || !art || !board) return;
      if (falling) return; // his Dec 31 call: clicks while the board is down do nothing
      if (!layer || !hero.contains(layer)) {
        layer = document.createElement("div");
        layer.className = "dart-layer";
        layer.setAttribute("aria-hidden", "true");
        layer.style.cssText = "position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:3";
        hero.appendChild(layer);
      }
      const cs = getComputedStyle(art);
      const tc = cs.getPropertyValue("--tc");
      if (tc) layer.style.setProperty("--tc", tc);
      const hr = hero.getBoundingClientRect();
      const br = board.getBoundingClientRect();
      // A spot on the board's face, inside the double ring and inside the banner.
      const cx = br.left + br.width / 2 - hr.left;
      // Six fixed spots over the visible face, never the bull: each throw takes the next row and a different depth,
      // so the darts sit apart and can be counted at a glance. Rows run from under the banner's top to above the cloud.
      const ROW = [2, 4, 0, 5, 1, 3];
      const DX = [-0.12, 0.22, -0.34, 0.06, 0.26, -0.22];
      const k = thrown % ROW.length;
      thrown++;
      const top = Math.max(hr.height * 0.22, br.top - hr.top + br.height * 0.18);
      const bot = Math.min(hr.height * 0.76, br.bottom - hr.top - br.height * 0.14);
      const y = top + ((bot - top) * ROW[k]) / (ROW.length - 1);
      let x = cx + DX[k] * (br.width / 2);
      // The whole dart stays inside the banner: move the spot left first, then shorten the dart a little if it still runs out.
      const w0 = br.height * 0.48;
      if (x + w0 > hr.width - 6) x = Math.max(hr.width - 6 - w0, cx - (br.width / 2) * 0.45);
      const w = Math.max(w0 * 0.75, Math.min(w0, hr.width - 6 - x));
      const h = (w * 64) / 180;
      // Level, from the right, tip pointing left into the face (his call: the board faces right).
      const rot = Math.random() * 4 - 2;
      const d = document.createElement("div");
      d.className = "dart-thrown";
      d.style.cssText = `position:absolute;left:${x.toFixed(1)}px;top:${(y - h / 2).toFixed(1)}px;width:${w.toFixed(1)}px;height:${h.toFixed(1)}px;transform-origin:0% 50%;transform:rotate(${rot.toFixed(1)}deg)`;
      d.innerHTML = DART_SVG.replace('style="display:block;overflow:visible"', 'style="display:block;overflow:visible;transform:scaleX(-1)"');
      layer.appendChild(d);
      // Where the tip went in, on the flat face before it turned: the dart keeps that spot as the face turns.
      const bm = board.getScreenCTM();
      if (bm && !still) {
        const a = angleOf(spinOf(art));
        const q = new DOMPoint(x + hr.left, y + hr.top).matrixTransform(bm.inverse());
        stuck.push({ el: d, lx: q.x * Math.cos(-a) - q.y * Math.sin(-a), ly: q.x * Math.sin(-a) + q.y * Math.cos(-a), w0: w, h });
        if (!frame) frame = requestAnimationFrame(follow);
      }
      if (!still) {
        d.animate(
          [
            { transform: `rotate(${rot.toFixed(1)}deg) translateX(${(hr.width * 0.9).toFixed(0)}px)` },
            { transform: `rotate(${rot.toFixed(1)}deg)` },
          ],
          { duration: 170, easing: "cubic-bezier(.5,0,1,1)" },
        );
      }
      while (layer.children.length > 6) layer.firstElementChild?.remove();
      window.clearTimeout(idle);
      const box = layer;
      // Dec 31 (his call): "When I click multiple times on the daily goal banner... the dartboard should fell on the
      // backside." The sixth dart knocks the board over backwards about its bottom edge, darts and all; it lands with a
      // small bounce, lies there a moment, then stands back up with only its own dart. Reduced motion: it just resets.
      if (box.children.length >= 6) {
        falling = true;
        thrown = 0;
        const reset = () => {
          box.replaceChildren();
          falling = false;
        };
        if (still) {
          window.setTimeout(reset, 400);
          return;
        }
        // The board's bottom edge, in the drawing's own units (BOARD in HabitArt: centre 345,172, radius 104 x 0.6).
        const stand = art.querySelector<SVGGElement>(".dart-stand");
        const m = art.getScreenCTM();
        if (!stand || !m) {
          reset();
          return;
        }
        const foot = new DOMPoint(345, 234).matrixTransform(m);
        stand.style.transformBox = "view-box";
        stand.style.transformOrigin = "345px 234px";
        box.style.transformOrigin = `${(foot.x - hr.left).toFixed(1)}px ${(foot.y - hr.top).toFixed(1)}px`;
        // Tipping back about the bottom edge reads, face on, as the face shrinking down onto that edge: slow at first,
        // faster as it goes, a small bounce where it lands, a moment lying flat, then it stands back up.
        const frames: Keyframe[] = [
          { transform: "scale(1, 1)", offset: 0, easing: "cubic-bezier(.6,0,1,.6)" },
          { transform: "scale(1, 0.1)", offset: 0.3, easing: "ease-out" },
          { transform: "scale(1, 0.2)", offset: 0.36, easing: "ease-in" },
          { transform: "scale(1, 0.1)", offset: 0.42 },
          { transform: "scale(1, 0.1)", offset: 0.72, easing: "cubic-bezier(.2,.7,.3,1)" },
          { transform: "scale(1, 1)", offset: 1 },
        ];
        const timing = { duration: 2600, delay: 160 };
        // The face stops turning while the board is down and carries on from there once it stands again.
        const spin = spinOf(art);
        spin?.getAnimations().forEach((x) => x.pause());
        const a = stand.animate(frames, timing);
        box.animate(frames, timing);
        // The thrown darts go while the board lies flat, so it stands back up with only its own dart.
        window.setTimeout(() => box.replaceChildren(), 160 + 2600 * 0.6);
        a.onfinish = () => {
          spin?.getAnimations().forEach((x) => x.play());
          stand.style.transformOrigin = "";
          box.style.transformOrigin = "";
          reset();
        };
        return;
      }
      idle = window.setTimeout(() => {
        for (const n of Array.from(box.children) as HTMLElement[]) {
          if (still) n.remove();
          else n.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: "forwards" }).onfinish = () => n.remove();
        }
      }, 3000);
    };
    el.addEventListener("click", onClick);
    return () => {
      el.removeEventListener("click", onClick);
      window.clearTimeout(idle);
      cancelAnimationFrame(frame);
      layer?.remove();
    };
  }, [root]);
}

/**
 * Dec 31 (his calls): "when on multiple click Ninja runs away, it should run through all the banners and then come
 * back." / "So it should only appear in the banners. Not on the yellow section." / "it always goes right and then
 * leftmost and then come back to cardio." / "when Ninja is leaving the banner, it's a little slow. Make it faster.
 * ... calculate where its head needs to enter. So that it looks like it's just jumping from one banner to another."
 * The usual taps still set it off (HabitScene's data-tap 3). The banners are laid end to end on one track, Cardio first,
 * then the others in page order (wrapping), then Cardio again. One clock moves him along that track at one steady
 * speed; each banner holds a copy of him placed at the track position minus the banner's start, clipped to the banner.
 * So as his head leaves the right edge of one banner it comes in at the left edge of the next, and nothing shows
 * between banners. He slows only at the very end, landing on his own spot in Cardio.
 */
function useNinjaTour(root: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let busy = false;
    let raf = 0;
    let dash: SVGGElement | null = null;
    const layers: HTMLElement[] = [];
    const timers: number[] = [];
    // Demo only, for checking it on screen: ?tour=1&slow=N plays it N times slower.
    const slow = (isDemo() && Number(new URLSearchParams(window.location.search).get("slow"))) || 1;
    const SPEED = 950 / slow; // px a second along the track
    const SETTLE = 0.88; // share of the run at full speed; the rest eases to a stop
    const clear = () => {
      cancelAnimationFrame(raf);
      layers.splice(0).forEach((x) => x.remove());
      if (dash) dash.style.opacity = "";
      busy = false;
    };
    // Full speed from the first frame, then a smooth stop: position over time, both 0..1, speed never jumps.
    const ease = (u: number) => {
      const k = 2 / (1 + SETTLE);
      return u < SETTLE ? k * u : k * SETTLE + k * (u - SETTLE) - (k * (u - SETTLE) ** 2) / (2 * (1 - SETTLE));
    };
    const tour = () => {
      const hero = el.querySelector<HTMLElement>('.habit-hero[data-kind="run"]');
      const d = hero?.querySelector<SVGGElement>(".ninja-dash");
      const svg = d?.ownerSVGElement;
      if (!hero || !d || !svg) return;
      busy = true;
      dash = d;
      const sr = svg.getBoundingClientRect();
      const hr = hero.getBoundingClientRect();
      const left = sr.left - hr.left;
      const top = sr.top - hr.top;
      const cs = getComputedStyle(svg);
      const run = svg.querySelector<SVGGElement>(".ninja-run");
      const runT = run ? getComputedStyle(run).transform : "";
      const heros = [...el.querySelectorAll<HTMLElement>(".habit-hero")];
      const i = heros.indexOf(hero);
      // Jan 1 (his words, phones): "the ninja should just go away and come back in the same banner." Whenever the
      // banners are stacked in one column, he runs off the right of the Cardio banner and back in from its left.
      const stacked = heros.every((h) => h === hero || Math.abs(h.getBoundingClientRect().top - hr.top) > 4);
      const order = stacked ? [hero] : [hero, ...heros.slice(i + 1), ...heros.slice(0, i)];
      // Each stop on the track: its banner and where that banner starts on the track. Cardio comes again at the end.
      let at = 0;
      const stops = order.map((h) => {
        const s = { h, o: at };
        at += h.getBoundingClientRect().width;
        return s;
      });
      const total = at;
      stops.push({ h: hero, o: total });
      const copies = stops.map(({ h, o }) => {
        const box = document.createElement("div");
        box.className = "ninja-tour";
        box.setAttribute("aria-hidden", "true");
        box.style.cssText = "position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:3;";
        const copy = svg.cloneNode(true) as SVGSVGElement;
        copy.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
        const runCopy = copy.querySelector<SVGGElement>(".ninja-run");
        if (runCopy) runCopy.style.transform = runT;
        const dashCopy = copy.querySelector<SVGGElement>(".ninja-dash");
        if (dashCopy) dashCopy.style.visibility = "visible";
        // The copy is the banner's own .habit-art svg (his leg and bob animations hang off that class), which is
        // display:none unless it sits straight in a banner strip, so it is shown here by hand. Only he is visible.
        copy.style.cssText = `display:block;position:absolute;left:${left}px;top:${top}px;width:${sr.width}px;height:${sr.height}px;visibility:hidden;filter:${cs.filter};mix-blend-mode:${cs.mixBlendMode};max-width:none;will-change:transform;`;
        box.appendChild(copy);
        h.appendChild(box);
        layers.push(box);
        return { copy, o };
      });
      d.style.opacity = "0";
      const ms = ((2 / (1 + SETTLE)) * total * 1000) / SPEED;
      const t0 = performance.now();
      const frame = (now: number) => {
        const u = Math.min(1, (now - t0) / ms);
        const x = ease(u) * total; // how far he has run along the track
        for (const c of copies) c.copy.style.transform = `translateX(${x - c.o}px)`;
        if (u < 1) raf = requestAnimationFrame(frame);
        else clear();
      };
      raf = requestAnimationFrame(frame);
    };
    const mo = new MutationObserver((list) => {
      if (busy) return;
      if (list.some((m) => m.target instanceof HTMLElement && m.target.matches('.habit-hero[data-kind="run"]') && m.target.getAttribute("data-tap") === "3")) tour();
    });
    mo.observe(el, { attributes: true, attributeFilter: ["data-tap"], subtree: true });
    // Turning the phone or resizing mid-run: he is back on his own spot at once, never stuck between banners.
    const onResize = () => busy && clear();
    window.addEventListener("resize", onResize);
    // Demo only, like ?hide=: ?tour=1 plays the run once, two seconds after load, for checking it on screen.
    if (isDemo() && new URLSearchParams(window.location.search).get("tour") === "1") timers.push(window.setTimeout(tour, 2000));
    return () => {
      mo.disconnect();
      window.removeEventListener("resize", onResize);
      timers.forEach((x) => window.clearTimeout(x));
      clear();
    };
  }, [root]);
}

export function IndiaDash({ pairs, weight, open, openWeight, openRest, openSection }: { pairs: { d: Row; w: Row }[]; weight?: W; open: Open; openWeight: (el: HTMLElement) => void; openRest: (el: HTMLElement) => void; openSection: (el: HTMLElement, section: "nutrition") => void }) {
  const inkOf = (d: Row, fallback: string) => (d.id === "water" || /water/i.test(d.label) ? WATER : GOAL_INK[d.id]) ?? fallback;
  // Demo only: ?hide=cardio,strength hides sections, for checking the layout with fewer columns.
  const hide = typeof window !== "undefined" && isDemo() ? (new URLSearchParams(window.location.search).get("hide") ?? "").split(",") : [];
  // Home meal has no target (view only, his Dec 31 call) but still shows in Daily goals.
  // Jan 1 (his words): "Just the four sections of daily goal, nutrition, cardio, and strengths." Cardio always shows
  // its three, with the week's distance where no goal or plan sets one; someone new sees only what they set up.
  const g0 = (gs: string[]) => pairs.filter(({ d, w }) => gs.includes(d.group) && (d.target || d.kind === "options" || (d.show && d.done > 0) || (d.group === "cardio" && !isOwn(d) && (w?.target || !isNewPerson()))));
  const g = (gs: string[]) => (gs.some((x) => hide.includes(x === "workouts" ? "strength" : x === "calories" || x === "macros" ? "nutrition" : x)) ? [] : g0(gs));
  const daily = g(["daily"]);
  const cardio = g(["cardio"]);
  const food = g(["calories", "macros"]);
  const str = g(["workouts"]);
  const dayPlan = str.filter(({ d }) => ["legs", "push", "pull"].includes(d.id));
  const reps = str.filter(({ d }) => !["legs", "push", "pull"].includes(d.id));
  const scoreOf = (rows: { d: Row }[]) => {
    const t = addScores(rows.map(({ d }) => d));
    return t.set ? `${t.done}/${t.set}` : "Rest";
  };
  /** Weight counts as one more daily goal, done once today's weight is logged. */
  const dailyWithWeight = () => {
    const t = addScores(daily.map(({ d }) => d));
    return `${t.done + (weight?.now !== undefined ? 1 : 0)}/${t.set + 1}`;
  };
  const cardioAvg = cardio.filter(({ d, w }) => w?.target && !isOwn(d)).map(({ w }) => Math.min(100, (w.done / w.target!) * 100));
  const dayName = (id: string) => (id === "legs" ? "Leg day" : id === "push" ? "Push day" : "Pull day");
  const [theme, setTheme] = useState<Look>("poster");
  // The saved look is read after the first paint, so the static page and the browser agree.
  useEffect(() => {
    setTheme(demoStyle());
    // Dec 31 (his call): "Put the style option in the three dots." The menu sets it; follow along here.
    const on = (e: Event) => setTheme((e as CustomEvent<Look>).detail);
    window.addEventListener("demo-style", on);
    return () => window.removeEventListener("demo-style", on);
  }, []);
  const dashRef = useRef<HTMLDivElement>(null);
  useNinjaTour(dashRef);
  useDarts(dashRef);
  return (
    <div ref={dashRef} className={s.dash} data-look="banner" data-font="hud" data-theme={theme} data-score={SCORE_SIDE}>
      <div className={s.grid}>
        {(daily.length > 0 || weight) && (
          <Card title="Daily goals" hue={HUE.daily} score={weight ? dailyWithWeight() : scoreOf(daily)} art="daily">
            {daily.some(({ d }) => d.kind === "ring") && <Rings rows={daily.filter(({ d }) => d.kind === "ring").map(({ d }) => d)} open={open} />}
            {daily.filter(({ d }) => !isYesNo(d) && d.kind !== "ring" && d.kind !== "options").map(({ d }) => (
              <GoalRow key={d.id} d={d} color={inkOf(d, (d.id === "steps" && "#e2711d") || HUE.daily)} open={open} />
            ))}
            <div className={s.checks}>
              {weight && <CheckTile label="Weigh-in" done={weight.now !== undefined} sub={weight.now !== undefined ? `${num(weight.now, true)} lb · goal ${num(weight.target, true)}` : `goal ${num(weight.target, true)} lb`} color={HUE.weight} onOpen={openWeight} />}
              {daily.filter(({ d }) => isYesNo(d)).map(({ d }) => (
                <CheckTile key={d.id} label={d.label} done={met(d)} color={inkOf(d, HUE.daily)} onOpen={(el) => open(el, d)} />
              ))}
            </div>
            {daily.filter(({ d }) => d.kind === "options").map(({ d }) => (
              <OptionBoxes key={d.id} d={d} open={open} />
            ))}
          </Card>
        )}
        {food.length > 0 && (
          <Card title="Nutrition" hue={HUE.food} score={scoreOf(food)} art="protein" onBlock={(el) => openSection(el, "nutrition")}>
            {food.filter(({ d }) => !isOwn(d)).map(({ d }) => (
              <GoalRow key={d.id} d={d} color={inkOf(d, HUE.food)} open={open} />
            ))}
            <OwnGoals rows={food.filter(({ d }) => isOwn(d)).map(({ d }) => d)} color={HUE.food} open={open} />
          </Card>
        )}
        {/* Dec 31 (his call): "in the cardio banner, it should be only the running ninja, not all three combined together." */}
        {cardio.length > 0 && (
          <Card art="run" title="Cardio" hue={HUE.cardio} score={cardioAvg.length ? `${Math.round(cardioAvg.reduce((a, b) => a + b, 0) / cardioAvg.length)}%` : "–"}>
            {cardio.filter(({ d }) => !isOwn(d)).map(({ d, w }) => (
              <GoalRow key={d.id} d={d} week={w} color={inkOf(d, HUE.cardio)} open={open} />
            ))}
            <OwnGoals rows={cardio.filter(({ d }) => isOwn(d)).map(({ d }) => d)} color={HUE.cardio} open={open} />
          </Card>
        )}
        {/* Jan 1: strength days set for other weekdays still show the section, with its Rest day line. */}
        {(str.length > 0 || (!hide.includes("strength") && pairs.some(({ w }) => w?.group === "workouts" && w.target))) && (
          <Card title="Strength" hue={HUE.strength} score={scoreOf(str)} art="workouts">
            {dayPlan.length ? (
              dayPlan.map(({ d }) => (
                <button key={d.id} type="button" data-row={pageOf(d)} className={s.dayRow} data-met={d.done >= 1 || undefined} onClick={(e) => open(e.currentTarget, d)}>
                  <span className={s.label}>{dayName(d.id)}</span>
                  <i>{d.done >= 1 ? "Done" : "Planned today"}</i>
                </button>
              ))
            ) : (
              <button type="button" data-row="Strength" className={s.dayRow} onClick={(e) => openRest(e.currentTarget)}>
                <span className={s.label}>Rest day</span>
                <i>No split planned</i>
              </button>
            )}
            {reps.filter(({ d }) => !isOwn(d)).map(({ d }) => (
              <GoalRow key={d.id} d={d} color={HUE.strength} open={open} />
            ))}
            <OwnGoals rows={reps.filter(({ d }) => isOwn(d)).map(({ d }) => d)} color={HUE.strength} open={open} />
          </Card>
        )}
      </div>
    </div>
  );
}
