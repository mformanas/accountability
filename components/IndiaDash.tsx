/**
 * The demo dashboard (?demo=1): four sections (Daily goals, Nutrition, Cardio, Strength), each opening with its detail
 * page banner (the same live scene as the detail pages), then the goal rows. It is drawn in one of the two design
 * systems, Poster or Woodblock (data-theme on .dash, picked in the three-dot menu; see docs/DESIGN-SYSTEMS.md).
 * data-look="banner" carries the shared layer under both, data-font="hud" the Game HUD lettering they share.
 */
import { demoStyle } from "@/lib/demoStyle";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Row } from "./GoalProgressView";
import s from "./IndiaDash.module.css";
import { isDemo } from "@/lib/demo";
import { HabitHero } from "./HabitScene";
import { MEALS, mealsIn } from "@/lib/activity";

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
  const text = t && !yesno ? (
    <>
      <b><Slot v={num(d.done, d.fine)} /></b> / <Slot v={num(t, d.fine)} /> {u} {!quiet && <i>· {note}</i>}
    </>
  ) : quiet ? null : <i>{note}</i>;
  return (
    <button type="button" className={s.row} style={{ "--ink": color } as CSSProperties} onClick={(e) => open(e.currentTarget, d)} data-met={met(d) || undefined}>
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

/** Dec 31 (his call): "for home meal, don't mark it as done or not. It is just if I have taken home meal for breakfast,
 *  lunch, or dinner or not... So it's view only." Three marks, filled for a meal at home; nothing to tap. */
function HomeMeals({ d, open }: { d: Row; open: Open }) {
  const mask = d.meals?.mask ?? 0;
  const unnamed = !!d.meals?.unnamed;
  const counts = d.meals?.counts;
  const had = mealsIn(mask);
  const said = counts ? MEALS.map((m, i) => `${m} ${counts[i]}`).join(", ") : unnamed ? "a meal at home, which one not noted" : had.length ? had.join(", ") : "none logged";
  // Dec 31 (his calls): "It should show three meals, and whatever you take, it will get filled." View only: no Done,
  // no score. A tap opens the Home meal page, like every other row.
  return (
    <button type="button" className={`${s.row} ${s.meals}`} onClick={(e) => open(e.currentTarget, d)} aria-label={`${d.label}: ${said}`}>
      <span className={s.mealsLabel}>{d.label}</span>
      <span className={s.mealsList} aria-hidden="true">
        {MEALS.map((m, i) => (
          <span key={m} className={s.meal} data-had={(counts ? counts[i] > 0 : had.includes(m)) || undefined}>
            {m}
            {counts && <b className={s.mealCount}>{counts[i]}</b>}
          </span>
        ))}
        {unnamed && <span className={s.mealNote}>Meal not noted</span>}
      </span>
    </button>
  );
}

/** His Dec 31 call ("maybe combined yes and no goal together"): the yes/no daily goals (cooking,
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

/** Dec 31 (his call, a try): the banner number at the top left instead of the top right.
 *  To put it back, set this to "right". */
const SCORE_SIDE: "left" | "right" = "left";

function Card({ title, hue, score, children, art }: { title: string; hue: string; score: string; children: React.ReactNode; art: string }) {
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
      <div className={s.rows}>{children}</div>
    </section>
  );
}

/** Dec 31 (his calls): Move, Exercise and Stand as rings, like an Apple Watch, at half size, with the numbers beside.
 *  "keep it circular. But don't make it like a blocks. Make it a continuous ring color" in both looks. The rings grow
 *  to their value when shown and move to the new value on a date change; the numbers roll like the others. */
const RING_INK: Record<string, string> = { move: "#ef3e6d", exercise: "#5fbf1f", stand: "#16b3cf" };
function Rings({ rows }: { rows: Row[] }) {
  const R = [42, 30, 18];
  // Start empty, then fill on the next frame, so the ring grows in like the bars.
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const f = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(f);
  }, []);
  return (
    <div className={s.rings}>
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
    </div>
  );
}

/**
 * Dec 31 (his calls): "when on multiple click Ninja runs away, it should run through all the banners and then come
 * back." / "So it should only appear in the banners. Not on the yellow section." / "it always goes right and then
 * leftmost and then come back to cardio." The usual taps still set it off (HabitScene's data-tap 3). He runs out of
 * Cardio to the right, crosses each other banner left to right in page order (wrapping to the first), then runs back
 * into Cardio from the left. Each pass is clipped to its own banner, so nothing shows between them.
 */
function useNinjaTour(root: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // The banner art mounts a beat after the dashboard, so the parts are looked up when a run starts.
    let hero: HTMLElement;
    let dash: SVGGElement;
    let svg: SVGSVGElement;
    let busy = false;
    let dead = false;
    const hold = isDemo() && new URLSearchParams(window.location.search).get("tour") === "hold";
    const anims: Animation[] = [];
    const layers: HTMLElement[] = [];
    const timers: number[] = [];
    const wait = (ms: number) => new Promise<void>((ok) => timers.push(window.setTimeout(ok, ms)));
    type Geo = { offL: number; w: number; top: number; sw: number; sh: number };
    const pass = async (target: HTMLElement, g: Geo) => {
      const tr = target.getBoundingClientRect();
      const box = document.createElement("div");
      box.className = "ninja-tour";
      box.setAttribute("aria-hidden", "true");
      box.style.cssText = "position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:3;";
      const copy = svg.cloneNode(true) as SVGSVGElement;
      copy.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
      const cs = getComputedStyle(svg);
      const run = svg.querySelector<SVGGElement>(".ninja-run");
      const runCopy = copy.querySelector<SVGGElement>(".ninja-run");
      if (run && runCopy) runCopy.style.transform = getComputedStyle(run).transform;
      const dashCopy = copy.querySelector<SVGGElement>(".ninja-dash");
      if (dashCopy) dashCopy.style.visibility = "visible";
      copy.style.cssText = `position:absolute;left:0;top:${g.top}px;width:${g.sw}px;height:${g.sh}px;visibility:hidden;filter:${cs.filter};mix-blend-mode:${cs.mixBlendMode};max-width:none;`;
      const wrap = document.createElement("div");
      wrap.className = "habit-art";
      // .habit-art is display:none unless a banner shows it, and its leg and bob animations hang off that class.
      wrap.style.cssText = "position:absolute;inset:0;display:block;";
      wrap.appendChild(copy);
      box.appendChild(wrap);
      target.appendChild(box);
      layers.push(box);
      const a = copy.animate(
        [{ transform: `translateX(${-(g.offL + g.w + 10)}px)` }, { transform: `translateX(${tr.width - g.offL + 10}px)` }],
        { duration: 950, easing: "linear", fill: "forwards" },
      );
      anims.push(a);
      if (hold) {
        box.style.outline = "3px solid red";
        copy.style.visibility = "visible";
        copy.style.outline = "3px solid lime";
        a.pause();
        a.currentTime = 475;
        return;
      }
      await a.finished.catch(() => {});
      box.remove();
    };
    const tour = async () => {
      const h = el.querySelector<HTMLElement>('.habit-hero[data-kind="run"]');
      const d = h?.querySelector<SVGGElement>(".ninja-dash");
      const v = d?.ownerSVGElement;
      if (!h || !d || !v) return;
      hero = h;
      dash = d;
      svg = v;
      busy = true;
      // Where he stands in his own banner, read before he runs off (the run moves him).
      const sr = svg.getBoundingClientRect();
      const nr = dash.getBoundingClientRect();
      const hr = hero.getBoundingClientRect();
      const geo: Geo = { offL: nr.left - sr.left, w: nr.width, top: sr.top - hr.top, sw: sr.width, sh: sr.height };
      const out = dash.animate(
        [{ transform: "none" }, { transform: "translate(1100px, 0) skewX(-22deg)" }],
        { duration: 650, easing: "cubic-bezier(0.5, 0, 0.8, 0.6)", fill: "forwards" },
      );
      anims.push(out);
      await out.finished.catch(() => {});
      const heros = [...el.querySelectorAll<HTMLElement>(".habit-hero")];
      const i = heros.indexOf(hero);
      const order = [...heros.slice(i + 1), ...heros.slice(0, i)];
      for (const h of order) {
        if (dead) return;
        try {
          await pass(h, geo);
        } catch (e) {
          if (hold) document.title = `tour error: ${String(e)}`;
        }
        if (hold) document.title = `${document.title} | heros ${heros.length} i ${i} boxes ${el.querySelectorAll(".ninja-tour").length}`;
        await wait(60);
      }
      if (dead || hold) return;
      out.cancel();
      const back = dash.animate(
        [{ transform: "translate(-1100px, 0) skewX(-22deg)" }, { transform: "translate(14px, 0) skewX(-6deg)", offset: 0.85 }, { transform: "none" }],
        { duration: 900, easing: "cubic-bezier(0.2, 0.6, 0.3, 1)" },
      );
      anims.push(back);
      await back.finished.catch(() => {});
      busy = false;
    };
    const mo = new MutationObserver((list) => {
      if (busy) return;
      if (list.some((m) => m.target instanceof HTMLElement && m.target.matches('.habit-hero[data-kind="run"]') && m.target.getAttribute("data-tap") === "3")) void tour();
    });
    mo.observe(el, { attributes: true, attributeFilter: ["data-tap"], subtree: true });
    // Demo only, like ?hide=: ?tour=1 plays the run once, two seconds after load, for checking it on screen.
    if (isDemo() && new URLSearchParams(window.location.search).get("tour")?.match(/^(1|hold)$/)) timers.push(window.setTimeout(() => void tour(), 2000));
    return () => {
      dead = true;
      mo.disconnect();
      timers.forEach((x) => window.clearTimeout(x));
      anims.forEach((x) => x.cancel());
      layers.forEach((x) => x.remove());
    };
  }, [root]);
}

export function IndiaDash({ pairs, weight, open, openWeight, openRest }: { pairs: { d: Row; w: Row }[]; weight?: W; open: Open; openWeight: (el: HTMLElement) => void; openRest: (el: HTMLElement) => void }) {
  const inkOf = (d: Row, fallback: string) => (d.id === "water" || /water/i.test(d.label) ? WATER : GOAL_INK[d.id]) ?? fallback;
  // Demo only: ?hide=cardio,strength hides sections, for checking the layout with fewer columns.
  const hide = typeof window !== "undefined" && isDemo() ? (new URLSearchParams(window.location.search).get("hide") ?? "").split(",") : [];
  // Home meal has no target (view only, his Dec 31 call) but still shows in Daily goals.
  const g0 = (gs: string[]) => pairs.filter(({ d, w }) => gs.includes(d.group) && (d.target || d.kind === "homemeal" || (d.group === "cardio" && w?.target)));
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
  /** Weight counts as one more daily goal, done once today's weight is logged. */
  const dailyWithWeight = () => {
    const t = daily.filter(({ d }) => d.target);
    const ok = t.filter(({ d }) => (d.limit ? !over(d) : met(d))).length + (weight?.now !== undefined ? 1 : 0);
    return `${ok}/${t.length + 1}`;
  };
  const cardioAvg = cardio.filter(({ w }) => w?.target).map(({ w }) => Math.min(100, (w.done / w.target!) * 100));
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
  return (
    <div ref={dashRef} className={s.dash} data-look="banner" data-font="hud" data-theme={theme} data-score={SCORE_SIDE}>
      <div className={s.grid}>
        {(daily.length > 0 || weight) && (
          <Card title="Daily goals" hue={HUE.daily} score={weight ? dailyWithWeight() : scoreOf(daily)} art="daily">
            {daily.some(({ d }) => d.kind === "ring") && <Rings rows={daily.filter(({ d }) => d.kind === "ring").map(({ d }) => d)} />}
            {daily.filter(({ d }) => !isYesNo(d) && d.kind !== "ring" && d.kind !== "homemeal").map(({ d }) => (
              <GoalRow key={d.id} d={d} color={inkOf(d, (d.id === "steps" && "#e2711d") || HUE.daily)} open={open} />
            ))}
            <div className={s.checks}>
              {weight && <CheckTile label="Weigh-in" done={weight.now !== undefined} sub={weight.now !== undefined ? `${num(weight.now, true)} lb · goal ${num(weight.target, true)}` : `goal ${num(weight.target, true)} lb`} color={HUE.weight} onOpen={openWeight} />}
              {daily.filter(({ d }) => isYesNo(d)).map(({ d }) => (
                <CheckTile key={d.id} label={d.label} done={met(d)} color={inkOf(d, HUE.daily)} onOpen={(el) => open(el, d)} />
              ))}
            </div>
            {daily.filter(({ d }) => d.kind === "homemeal").map(({ d }) => (
              <HomeMeals key={d.id} d={d} open={open} />
            ))}
          </Card>
        )}
        {food.length > 0 && (
          <Card title="Nutrition" hue={HUE.food} score={scoreOf(food)} art="protein">
            {food.map(({ d }) => (
              <GoalRow key={d.id} d={d} color={inkOf(d, HUE.food)} open={open} />
            ))}
          </Card>
        )}
        {/* Dec 31 (his call): "in the cardio banner, it should be only the running ninja, not all three combined together." */}
        {cardio.length > 0 && (
          <Card art="run" title="Cardio" hue={HUE.cardio} score={cardioAvg.length ? `${Math.round(cardioAvg.reduce((a, b) => a + b, 0) / cardioAvg.length)}%` : "–"}>
            {cardio.map(({ d, w }) => (
              <GoalRow key={d.id} d={d} week={w} color={inkOf(d, HUE.cardio)} open={open} />
            ))}
          </Card>
        )}
        {str.length > 0 && (
          <Card title="Strength" hue={HUE.strength} score={scoreOf(str)} art="workouts">
            {dayPlan.length ? (
              dayPlan.map(({ d }) => (
                <button key={d.id} type="button" className={s.dayRow} data-met={d.done >= 1 || undefined} onClick={(e) => open(e.currentTarget, d)}>
                  <span className={s.label}>{dayName(d.id)}</span>
                  <i>{d.done >= 1 ? "Done" : "Planned today"}</i>
                </button>
              ))
            ) : (
              <button type="button" className={s.dayRow} onClick={(e) => openRest(e.currentTarget)}>
                <span className={s.label}>Rest day</span>
                <i>No split planned</i>
              </button>
            )}
            {reps.map(({ d }) => (
              <GoalRow key={d.id} d={d} color={HUE.strength} open={open} />
            ))}
          </Card>
        )}
      </div>
    </div>
  );
}
