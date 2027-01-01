"use client";

// Goal progress (Dec 29, his calls): today and this week side by side on one simple comic panel that fits on a
// screen without scrolling. Steps and calories, protein, carbs and fat come from the goals on the Goals page; run,
// bike and swim targets come from the race plan there. Each goal is one row in its habit's color; a tap shows the
// numbers behind its bars.
import { PageCurl } from "./PageCurl";
import Link from "next/link";
import { getPick, setPick } from "@/lib/sessionPick";
import { Fragment, useEffect, useRef, useState, useLayoutEffect } from "react";
import { useRouter } from "next/navigation";
import { InkLoader } from "@/components/InkLoader";
import { SetGoalsCalendar } from "@/components/SetGoalsCalendar";
import { demoParam, isDemo, isNewDemo } from "@/lib/demo";
import { demoStyle, setDemoStyle } from "@/lib/demoStyle";
import { PeriodCal } from "./PeriodCal";
import { zoomBackIfReturning, zoomInto } from "@/lib/zoomPanel";
import { getCurrentUser, rememberedName } from "@/lib/session";
import { getStore } from "@/lib/store";
import { isHomeMeal, MEALS, mealsIn, rangeStart } from "@/lib/activity";
import { api } from "@/lib/api";
import { addDays, fromISO, todayISO } from "@/lib/dates";
import { goalDone, loadGoals, type GoalData, type Goals } from "@/lib/goals";
import { withoutSports } from "@/lib/workouts";
import { mergedForStats } from "@/lib/healthLink";
import { buildCalendar, loadRacePlan, plannedBetween, goalKind, type CustomGoal } from "@/lib/racePlan";
import type { WeightEntry } from "@/lib/weight";
import type { WeightGoal } from "@/lib/weightGoal";
import { workoutApi } from "@/lib/workoutApi";
import styles from "./GoalProgressView.module.css";
import manga from "./MangaPages.module.css";
import quick from "./QuickLogPage.module.css";
import { IndiaDash } from "./IndiaDash";

/**
 * The demo (?demo=1) shows the dashboard as IndiaDash in the Poster or Woodblock look (picked in the three-dot menu,
 * see lib/demoStyle.ts and docs/DESIGN-SYSTEMS.md). His real data at the root keeps the comic (manga) pages below.
 */

type Group = "daily" | "cardio" | "workouts" | "calories" | "macros";
/** weekly: a goal set only per week (leg, push and pull days), so today shows whether one was done today. */
/** limit: a ceiling, not a target (calories, carbs, fat: his Dec 29 call). Going over is a warning, never a win. */
export type Row = { id: string; kind: string; group: Group; label: string; unit: string; done: number; target: number | null; fine?: boolean; weekly?: boolean; limit?: boolean; note?: string; meals?: { mask: number; unnamed: boolean; counts?: number[] };
  /** On a week's row: a weekly distance they set themselves (first-time setup), not one from a race plan. */
  own?: boolean };
type Loaded = { day: string; goals: Goals; data: GoalData; weightGoal?: WeightGoal; weights: WeightEntry[]; strengthToday: Set<string>; custom: CustomGoal[]; planned: { day: { run: number; ride: number; swim: number }; week: { run: number; ride: number; swim: number } } };

export const num = (n: number, fine = false) => (fine ? (Math.round(n * 10) / 10).toLocaleString("en-US") : Math.round(n).toLocaleString("en-US"));

export function GoalProgressView() {
  // Dec 30 (his call): two links, his real data at the root and sample data at ?demo=1.
  return <LiveProgress />;
}

/**
 * One of his own Every day goals. It counts what he logged on the home checklist item of the same name: the numbers
 * entered, or the days ticked when the goal has no number. Water also reads Apple Health's water.
 */
function customRow(c: CustomGoal, from: string, today: string, days: number, data: GoalData): Row {
  const name = c.name.trim();
  const unit = c.unit.trim();
  const inRange = (d: string) => d >= from && d <= today;
  const cat = data.categories.find((x) => x.name.trim().toLowerCase() === name.toLowerCase());
  let done = 0;
  let tracked = !!cat;
  if (cat) {
    const rows = data.checkIns.filter((r) => r.categoryId === cat.id && inRange(r.date));
    done = c.target ? rows.reduce((n, r) => n + (typeof r.value === "number" ? r.value : r.done ? 1 : 0), 0) : rows.filter((r) => r.done).length;
    // Dec 31 (his call): "for home meal, don't mark it as done or not... So it's view only." A record of which meals
    // were at home on the day, with no target, so it counts in no score.
    if (isHomeMeal(name)) {
      const had = rows.filter((x) => x.done);
      const r = had[had.length - 1];
      // Over a week, month or year: how many breakfasts, lunches and dinners were at home (Dec 31 call).
      const counts = days > 1 ? MEALS.map((m) => had.filter((x) => mealsIn(x.value).includes(m)).length) : undefined;
      return { id: `custom-${c.id}`, kind: "homemeal", group: "daily", label: name, unit: "", done: 0, target: null, meals: { mask: days > 1 ? had.reduce((n, x) => n | (x.value ?? 0), 0) : r?.value ?? 0, unnamed: days <= 1 && !!r && !mealsIn(r.value).length, counts } };
    }
  } else if (/water/i.test(name)) {
    const ml = (data.healthDaily ?? []).filter((r) => r.metric === "water" && inRange(r.date)).reduce((n, r) => n + (Number(r.value) || 0), 0);
    done = /^l/i.test(unit) ? ml / 1000 : /oz/i.test(unit) ? ml / 29.5735 : /cup/i.test(unit) ? ml / 236.6 : ml;
    tracked = true;
  }
  // Jan 1 (his call, demo for now): two kinds of own goal. A tracked one shows its amount against the target from the
  // first day, a yes or no one counts the days it was done; both show before anything is logged, so a new goal is
  // on the dashboard at once.
  if (isDemo() && !isHomeMeal(name)) {
    const check = goalKind(c) === "check";
    if (check && cat) done = data.checkIns.filter((r) => r.categoryId === cat.id && inRange(r.date) && r.done).length;
    return {
      id: `custom-${c.id}`, kind: "custom", group: "daily", label: name, unit: check ? "days" : unit,
      done, target: check ? days : (c.target ?? 1) * days, fine: !check && (!!c.target && c.target % 1 !== 0 || /^l/i.test(unit)),
    };
  }
  return {
    id: `custom-${c.id}`, kind: "custom", group: "daily", label: name, unit: c.target ? unit : "days",
    done, target: tracked ? (c.target ?? 1) * days : null, fine: !!c.target && c.target % 1 !== 0 || /^l/i.test(unit),
  };
}

let lastLoaded: { demo: boolean; data: Loaded } | null = null;

function LiveProgress() {
  const realToday = todayISO();
  // The day shown: today, or any day before it, never a later one (his Dec 29 call).
  const [today, setDay] = useState(() => {
    // Coming back from a section's detail page lands on the day it was opened from.
    const asked = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("day") : null;
    return asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) && asked <= realToday ? asked : realToday;
  });
  // Dec 30 (his call): the day he moved to stays until a browser refresh, even after leaving the page.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("day")) return;
    const kept = getPick("manga-day");
    if (kept && /^\d{4}-\d{2}-\d{2}$/.test(kept) && kept <= realToday) setDay(kept);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    setPick("manga-day", today);
  }, [today]);
  // Dec 30 (his call): coming back from a detail page shows the spread at once (kept from the last visit), so the
  // zoom back starts straight away instead of after a blank screen; fresh numbers load underneath.
  const [loaded, setLoadedState] = useState<Loaded | null>(() => (lastLoaded && lastLoaded.demo === isDemo() && lastLoaded.data.day === today ? lastLoaded.data : null));
  const setLoaded = (d: Loaded) => {
    lastLoaded = { demo: isDemo(), data: d };
    setLoadedState(d);
  };
  const [failed, setFailed] = useState(false);
  const monthCache = useRef(new Map<string, Record<string, { done: number; set: number }>>());
  // Dec 30 (his call): goals can be set from the page's own menu; closing it reloads the numbers.
  const [rev, setRev] = useState(0);

  useEffect(() => {
    if (rev) monthCache.current.clear();
    const from = rangeStart("week", today);
    const to = addDays(from, 6);
    const last = to < realToday ? to : realToday;
    // Keep the day on screen while the next one loads, so changing days can turn the page instead of blanking it.
    Promise.all([
      api.categories(),
      api.checkIns(from, last),
      workoutApi.history(),
      api.healthRows(from, last).then((h) => h.daily, () => []),
      loadGoals(),
      loadRacePlan().catch(() => null),
      api.weights(addDays(today, -60), today).catch(() => [] as WeightEntry[]),
    ]).then(
      ([categories, checkIns, logs, healthDaily, g, rp, weights]) => {
        const plan = rp ? buildCalendar(rp, rp.split) : null;
        const none = { run: 0, ride: 0, swim: 0 };
        setLoaded({
          day: today,
          goals: g.saved ? g.goals : {},
          data: { categories, checkIns, logs: mergedForStats(logs), healthDaily },
          // Leg, push and pull days on today's Goals calendar (his weekly days, with any moves he made).
          custom: (rp?.custom ?? []).filter((c) => c.name.trim()),
          weightGoal: rp?.weight,
          weights,
          strengthToday: new Set(plan ? plan.day(today).sessions.filter((x) => x.sport === "strength").map((x) => x.title) : []),
          planned: { day: plan ? plannedBetween(plan, today, today) : none, week: plan ? plannedBetween(plan, from, to) : none },
        });
      },
      () => setFailed(true),
    );
  }, [today, realToday, rev]);

  if (failed) return <p className="error">Couldn&apos;t load your goals. Try refreshing the page.</p>;
  const pick = (d: string) => setDay(d > realToday ? realToday : d);
  if (!loaded) return <InkLoader label="Adding up your goals" />;
  // The day the loaded numbers belong to (the next one may still be loading).
  const shown = loaded.day;

  const rowsFor = (span: "day" | "week") => buildRows(span, shown, realToday, loaded);
  // The calendar shows how many goals were done on each day of a month (his Dec 29 call).
  const counts = async (month: string) => {
    const hit = monthCache.current.get(month);
    if (hit) return hit;
    const from = `${month}-01`;
    const [yy, mm] = month.split("-").map(Number);
    const end = `${month}-${String(new Date(yy, mm, 0).getDate()).padStart(2, "0")}`;
    const last = end < realToday ? end : realToday;
    const out: Record<string, { done: number; set: number }> = {};
    if (from > realToday) return out;
    const days = await loadDayRows(from, last, realToday);
    for (const [d, rows] of Object.entries(days)) {
      const set = rows.filter((r) => r.target && !r.limit);
      out[d] = { done: set.filter((r) => r.done >= r.target!).length, set: set.length };
    }
    monthCache.current.set(month, out);
    return out;
  };

  return <MangaPages day={rowsFor("day")} week={rowsFor("week")} date={shown} today={realToday} onPick={pick} weight={weightView(loaded.weightGoal, loaded.weights, shown)} counts={counts} onGoals={() => setRev((r) => r + 1)} />;
}

/** Each day's goal rows from `from` to `last`, worked out the same way as the page itself (calendar, detail pages). */
export async function loadDayRows(from: string, last: string, realToday: string): Promise<Record<string, Row[]>> {
  const out: Record<string, Row[]> = {};
  if (from > last) return out;
  const wFrom = rangeStart("week", from);
  const [categories, checkIns, logs, healthDaily, g, rp] = await Promise.all([
    api.categories(),
    api.checkIns(wFrom, last),
    workoutApi.history(),
    api.healthRows(wFrom, last).then((h) => h.daily, () => []),
    loadGoals(),
    loadRacePlan().catch(() => null),
  ]);
  const plan = rp ? buildCalendar(rp, rp.split) : null;
  const none = { run: 0, ride: 0, swim: 0 };
  // Jan 1: All can now cover years. Each day's rows read only that day's entries, grouped once here, so adding up
  // every day stays quick however long the history is (the numbers are the same: a day's rows only ever read that day).
  const byDay = <T,>(list: T[], dateOf: (x: T) => string | undefined) => {
    const m = new Map<string, T[]>();
    for (const x of list) {
      const d = dateOf(x);
      if (!d) continue;
      const l = m.get(d);
      if (l) l.push(x);
      else m.set(d, [x]);
    }
    return m;
  };
  const checkInsOn = byDay(checkIns, (r) => r.date);
  const logsOn = byDay(mergedForStats(logs), (l) => l.date);
  const healthOn = byDay(healthDaily, (r) => r.date);
  for (let d = from; d <= last; d = addDays(d, 1)) {
    const wk = rangeStart("week", d);
    const data = { categories, checkIns: checkInsOn.get(d) ?? [], logs: logsOn.get(d) ?? [], healthDaily: healthOn.get(d) ?? [] };
    out[d] = buildRows("day", d, realToday, {
      day: d,
      goals: g.saved ? g.goals : {},
      data,
      custom: (rp?.custom ?? []).filter((c) => c.name.trim()),
      weights: [],
      strengthToday: new Set(plan ? plan.day(d).sessions.filter((x) => x.sport === "strength").map((x) => x.title) : []),
      planned: { day: plan ? plannedBetween(plan, d, d) : none, week: plan ? plannedBetween(plan, wk, addDays(wk, 6)) : none },
    });
  }
  return out;
}

function buildRows(span: "day" | "week", shown: string, realToday: string, loaded: Loaded): Row[] {
  const from = span === "day" ? shown : rangeStart("week", shown);
  // The week counts up to its last day, or up to shown for this week.
  const weekEnd = addDays(rangeStart("week", shown), 6);
  const end = span === "day" ? shown : weekEnd < realToday ? weekEnd : realToday;
  const days = span === "day" ? 1 : 7;
  const g = loaded.goals;
  const steps = goalDone("steps", from, end, loaded.data);
  const food = goalDone("protein", from, end, loaded.data);
  // Workouts: leg, push and pull days and the daily moves. Runs, rides and swims never count here (his Dec 28 call).
  const gym = goalDone("workouts", from, end, loaded.data);
  // Dec 30 (his call): a scheduled leg, push or pull day counts as done when he logged a strength workout that day,
  // even one from Apple Health with no exercises listed, or one that sorts as another split than the plan said.
  if (span === "day") {
    const strength = withoutSports(loaded.data.logs ?? []).filter((l) => l.date === shown && l.items.length > 0);
    if (strength.length) {
      const map = { "Leg day": "legsWeek", "Push day": "pushWeek", "Pull day": "pullWeek" } as const;
      for (const [title, key] of Object.entries(map)) if (loaded.strengthToday.has(title) && !gym[key]) gym[key] = 1;
    }
  }
  const dist = (k: "run" | "ride" | "swim") => goalDone(k, from, end, loaded.data)[`${k}Week`] ?? 0;
  const p = loaded.planned[span];
  const daily = (v: number | undefined) => (v ? v * days : null);
  // Dec 31 (his call): Move, Exercise and Stand from Apple Health, shown as rings in Daily goals. Demo only for now.
  const health = (metric: string) => (loaded.data.healthDaily ?? []).filter((r) => r.metric === metric && r.date >= from && r.date <= end).reduce((n, r) => n + (Number(r.value) || 0), 0);
  // Someone new without Apple Health has nothing to put in them, so they stay off until it sends something.
  const hasRings = !isNewDemo() || (loaded.data.healthDaily ?? []).some((r) => ["active_energy", "exercise_minutes", "stand_hours"].includes(r.metric));
  // Jan 1: a weekly run, bike or swim distance from the first-time setup. A race plan's own distances come first.
  const weekly = (k: "runWeek" | "rideWeek" | "swimWeek", v: number): { target: number | null; own?: boolean } =>
    v > 0 ? { target: v } : isDemo() && span === "week" && g[k] ? { target: g[k]!, own: true } : { target: null };
  const rings: Row[] = isDemo() && hasRings
    ? [
        { id: "move", group: "daily", kind: "ring", label: "Move", unit: "kcal", done: health("active_energy"), target: 600 * days },
        { id: "exercise", group: "daily", kind: "ring", label: "Exercise", unit: "min", done: health("exercise_minutes"), target: 30 * days },
        { id: "stand", group: "daily", kind: "ring", label: "Stand", unit: "h", done: health("stand_hours"), target: 12 * days },
      ]
    : [];
  return [
    { id: "steps", group: "daily", kind: "steps", label: "Steps", unit: "steps", done: steps.steps ?? 0, target: daily(g.steps) },
    ...loaded.custom.map((c) => customRow(c, from, end, days, loaded.data)),
    ...rings,
    { id: "run", group: "cardio", kind: "run", label: "Run", unit: "mi", done: dist("run"), ...weekly("runWeek", p.run), fine: true },
    { id: "ride", group: "cardio", kind: "ride", label: "Bike", unit: "mi", done: dist("ride"), ...weekly("rideWeek", p.ride), fine: true },
    { id: "swim", group: "cardio", kind: "swim", label: "Swim", unit: "m", done: dist("swim"), ...weekly("swimWeek", p.swim) },
    { id: "legs", group: "workouts", kind: "workouts", label: "Leg days", unit: "days", done: gym.legsWeek ?? 0, target: span === "week" ? g.legsWeek || null : loaded.strengthToday.has("Leg day") ? 1 : null, weekly: true },
    { id: "push", group: "workouts", kind: "workouts", label: "Push days", unit: "days", done: gym.pushWeek ?? 0, target: span === "week" ? g.pushWeek || null : loaded.strengthToday.has("Push day") ? 1 : null, weekly: true },
    { id: "pull", group: "workouts", kind: "workouts", label: "Pull days", unit: "days", done: gym.pullWeek ?? 0, target: span === "week" ? g.pullWeek || null : loaded.strengthToday.has("Pull day") ? 1 : null, weekly: true },
    { id: "pushups", group: "workouts", kind: "workouts", label: "Push-ups", unit: "reps", done: gym.pushups ?? 0, target: daily(g.pushups) },
    { id: "pullups", group: "workouts", kind: "workouts", label: "Pull-ups", unit: "reps", done: gym.pullups ?? 0, target: daily(g.pullups) },
    { id: "squats", group: "workouts", kind: "workouts", label: "Squats", unit: "reps", done: gym.squats ?? 0, target: daily(g.squats) },
    { id: "hang", group: "workouts", kind: "workouts", label: "Dead hang", unit: "min", done: gym.hangMin ?? 0, target: daily(g.hangMin), fine: true },
    { id: "kcal", limit: true, group: "calories", kind: "protein", label: "Calories", unit: "kcal", done: food.kcal ?? 0, target: daily(g.kcal) },
    { id: "protein", group: "macros", kind: "protein", label: "Protein", unit: "g", done: food.protein ?? 0, target: daily(g.protein) },
    { id: "carbs", limit: true, group: "macros", kind: "protein", label: "Carbs", unit: "g", done: food.carbs ?? 0, target: daily(g.carbs) },
    { id: "fat", limit: true, group: "macros", kind: "protein", label: "Fat", unit: "g", done: food.fat ?? 0, target: daily(g.fat) },
  ];
}

const mixOf = (rows: Row[]): Mix | undefined => {
  const g = (id: string) => rows.find((r) => r.id === id)?.done ?? 0;
  const m = { protein: g("protein"), carbs: g("carbs"), fat: g("fat") };
  return m.protein + m.carbs + m.fat > 0 ? m : undefined;
};

const dayLabel = (d: string) => fromISO(d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

/** Back a day, forward a day (not past today), or any earlier date from the calendar. */
export function DayPicker({ date, today, onPick, counts }: { date: string; today: string; onPick: (d: string) => void; counts?: Counts }) {
  return (
    <span className={`${styles.picker} day-picker`}>
      <button type="button" aria-label="Day before" onClick={() => onPick(addDays(date, -1))}>
        ‹
      </button>
      {isDemo() ? (
        // Dec 31 (his call, third time): the dashboard calendar is the very same calendar the detail pages use,
        // so in Poster and Woodblock the two can never look different.
        <span className={styles.pcalWrap}>
        <PeriodCal
          mode="day"
          value={date}
          max={today}
          onPick={(d) => d !== date && onPick(d)}
          label={fromISO(date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
          name="Pick a day"
          nowLabel="Today"
          progress={counts}
        />
        </span>
      ) : (
        <CalendarPick date={date} today={today} onPick={onPick} counts={counts} />
      )}
      <button type="button" aria-label="Day after" disabled={date >= today} onClick={() => onPick(addDays(date, 1))}>
        ›
      </button>
      {/* Always in place, only hidden on today, so the arrows and date never shift (his Dec 29 call). */}
      <button
        type="button"
        className={styles.todayBtn}
        onClick={() => onPick(today)}
        style={date === today ? { visibility: "hidden" } : undefined}
        aria-hidden={date === today || undefined}
        tabIndex={date === today ? -1 : undefined}
      >
        Today
      </button>
    </span>
  );
}

/**
 * The date button and its calendar (his Dec 29 calls). Tapping anywhere on the date opens a month view; moving
 * between months only changes the view, and nothing is picked (and no page turns) until a day is tapped.
 */
function CalendarPick({ date, today, onPick, counts }: { date: string; today: string; onPick: (d: string) => void; counts?: Counts }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => date.slice(0, 7));
  const [tally, setTally] = useState<Record<string, { done: number; set: number }>>({});
  useEffect(() => {
    if (!open || !counts) return;
    let live = true;
    counts(view).then((c) => live && setTally((t) => ({ ...t, ...c })), () => {});
    return () => {
      live = false;
    };
  }, [open, view, counts]);
  const box = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    if (!open) return;
    setView(date.slice(0, 7));
    const away = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open, date]);
  const [y, m] = view.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const days = new Date(y, m, 0).getDate();
  const iso = (d: number) => `${view}-${String(d).padStart(2, "0")}`;
  const shift = (n: number) => {
    const d = new Date(y, m - 1 + n, 1);
    setView(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };
  const lastMonth = today.slice(0, 7);
  const label = fromISO(date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  return (
    <span className={styles.cal} ref={box}>
      <button type="button" className={styles.calBtn} aria-haspopup="dialog" aria-expanded={open} aria-label={`Pick a day, ${label}`} onClick={() => setOpen((o) => !o)}>
        <span>{label}</span>
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
          <rect x="1.5" y="3" width="13" height="11.5" rx="1" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M1.5 6.5h13M5 1v3.5M11 1v3.5" stroke="currentColor" strokeWidth="2" />
        </svg>
      </button>
      {open && (
        <span className={styles.calPop} role="dialog" aria-label="Pick a day">
          <span className={styles.calHead}>
            <button type="button" aria-label="Previous month" onClick={() => shift(-1)}>
              ‹
            </button>
            <strong>{first.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</strong>
            <button type="button" aria-label="Next month" disabled={view >= lastMonth} onClick={() => shift(1)}>
              ›
            </button>
          </span>
          <span className={styles.calGrid}>
            {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
              <span key={i} className={styles.calDow} aria-hidden="true">
                {d}
              </span>
            ))}
            {Array.from({ length: first.getDay() }, (_, i) => (
              <span key={`b${i}`} />
            ))}
            {Array.from({ length: days }, (_, i) => {
              const d = iso(i + 1);
              return (
                <button
                  key={d}
                  type="button"
                  disabled={d > today}
                  data-on={d === date || undefined}
                  data-today={d === today || undefined}
                  aria-label={fromISO(d).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
                  aria-pressed={d === date}
                  onClick={() => {
                    setOpen(false);
                    if (d !== date) onPick(d);
                  }}
                >
                  <span>{i + 1}</span>
                  {tally[d] && tally[d].set > 0 && d <= today && (
                    <span className={styles.calTally} data-all={tally[d].done >= tally[d].set || undefined} aria-label={`${tally[d].done} of ${tally[d].set} goals done`}>
                      <span className={styles.calTrack}>
                        <i style={{ width: `${(tally[d].done / tally[d].set) * 100}%` }} />
                      </span>
                      <small>
                        {tally[d].done}/{tally[d].set}
                      </small>
                    </span>
                  )}
                </button>
              );
            })}
          </span>
        </span>
      )}
    </span>
  );
}

/** The day's weigh-in against the weight goal on the Goals page (his Dec 29 call). */
type WeightView = { now?: number; prev?: WeightEntry; last?: WeightEntry; start: number; target: number; by?: string };

function weightView(goal: WeightGoal | undefined, list: WeightEntry[], day: string): WeightView | undefined {
  if (!goal?.target || !goal.current) return undefined;
  const upTo = list.filter((w) => w.date <= day).sort((a, b) => a.date.localeCompare(b.date));
  const todays = upTo.find((w) => w.date === day);
  const before = upTo.filter((w) => w.date < day);
  return { now: todays?.lb, prev: before[before.length - 1], last: todays ? undefined : before[before.length - 1], start: goal.current, target: goal.target, by: goal.date };
}

/** Grams of protein, carbs and fat for the day, so the calorie bar can show where the calories came from. */
type Mix = { protein: number; carbs: number; fat: number };

/* ------------------------------------------------------------------------------------------------------------
   Manga pages (Dec 29 evening, his call: "as if I'm reading a couple of pages of manga"). Two pages: Daily goals
   and Nutrition on the first, Cardio and Strength on the second. Each goal is a panel of its own, in black ink on
   paper, with its habit color as the one accent: a narration box for its name, the number lettered big, the goal
   in a speech bubble, screentone filling the panel as far as the goal is done, and speed lines with a sound
   effect once it's done. On a laptop the two pages sit side by side like an open book; on a phone you swipe or
   tap the arrows to turn the page. Each page fills the screen, so nothing scrolls.
   ------------------------------------------------------------------------------------------------------------ */
export const INK: Record<string, string> = {
  steps: "#ff8a1f", run: "#ff5a36", ride: "#1fb89a", swim: "#12b5d8", workouts: "#d6409f",
  kcal: "#ff8a1f", protein: "#2e9e4f", carbs: "#7c5cff", fat: "#e6b400", weight: "#0e7490", custom: "#1a5fb4",
};
const SFX = ["DON!", "BAM!", "ZAN!", "GO!", "YES!", "POW!"];
type Panel = { key: string; node: React.ReactElement; span: number };
type Chapter = { title: string; panels: Panel[] };
/** Which detail page a goal opens (his Dec 30 call): its own item page, except food, which opens the whole Nutrition page. */
const SECTION_OF: Record<Group, string> = { daily: "daily", cardio: "cardio", workouts: "strength", calories: "nutrition", macros: "nutrition" };
/** Keeps the demo link on the demo, and his own link on his real data. */
const dq = () => (isDemo() ? `&demo=${demoParam()}` : "");
const itemHref = (d: Row, date: string) => `/progress/section/?s=${SECTION_OF[d.group]}${d.group === "calories" || d.group === "macros" ? "" : `&item=${encodeURIComponent(d.kind === "homemeal" ? "homemeal" : d.id)}`}&day=${date}${dq()}`;
/** A tap flies into the panel and opens its page (his Dec 30 call: no reaction any more). */

/**
 * Panel widths on a 12-column page, worked out from how many goals there are, so adding or removing a goal
 * reflows the page (his Dec 29 call: "it should be dynamic"). More goals means more panels to a row; rows are kept
 * even, and widths alternate so the rows look like a manga page rather than a table.
 */
function spans(n: number): number[] {
  if (n <= 0) return [];
  const per = n <= 2 ? n : n <= 4 ? 2 : n <= 9 ? 3 : 4;
  const rows = Math.ceil(n / per);
  const counts = Array.from({ length: rows }, (_, i) => Math.floor(n / rows) + (i < n % rows ? 1 : 0));
  const shapes: Record<number, number[][]> = {
    1: [[12]],
    2: [[8, 4], [5, 7], [4, 8], [7, 5]],
    3: [[5, 4, 3], [3, 5, 4], [4, 3, 5], [4, 4, 4]],
    4: [[3, 3, 3, 3]],
  };
  return counts.flatMap((c, r) => {
    const list = shapes[c] ?? [Array.from({ length: c }, () => 12 / c)];
    return list[r % list.length];
  });
}
/** How many rows a list of widths fills on the 12-column page. */
const rowsOf = (ws: number[]) => {
  let r = 0;
  let x = 0;
  for (const w of ws) {
    if (x === 0 || x + w > 12) {
      r += 1;
      x = 0;
    }
    x = (x + w) % 12;
  }
  return Math.max(1, r);
};

type Counts = (month: string) => Promise<Record<string, { done: number; set: number }>>;
/**
 * Dec 30 (his call): he arranges the panels himself. Within a section (never across) he drags panels to a new place,
 * changes their width, and turns them wide or tall. Height follows the page. Saved with his account, so every
 * day's page uses it; the demo keeps its own. Height is how many rows a panel covers (1 to 3). Turning a panel flips it
 * between wide and tall; on Strength's two columns it lays the moves out in a row or down a list. "Reset layout" in the three-dot menu goes back to the automatic one.
 */
type Layout = Record<string, { order?: string[]; span?: Record<string, number>; flat?: Record<string, boolean>; tall?: Record<string, number> }>;
const LAYOUT_KEY = "manga-layout";
const WIDTHS = [3, 4, 6, 8, 12];

function MangaPages({ day, week, date, today, onPick, weight, counts, onGoals }: { day: Row[]; week: Row[]; date: string; today: string; onPick: (d: string) => void; weight?: WeightView; counts?: Counts; onGoals?: () => void }) {
  // The saved layout, and while editing, the draft he's working on. Nothing is kept until he presses Save (his call).
  const [saved, setSaved] = useState<Layout>({});
  const [layout, setLayout] = useState<Layout>({});
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [toast, setToast] = useState(0);
  const dirty = editing && JSON.stringify(layout) !== JSON.stringify(saved);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(0), 2200);
    return () => clearTimeout(t);
  }, [toast]);
  const [dragKey, setDragKey] = useState<string | null>(null);
  useEffect(() => {
    const u = getCurrentUser();
    if (!u) return;
    getStore()
      .getSetting(u.id, LAYOUT_KEY)
      .then((v) => {
        try {
          const o = JSON.parse(v || "{}");
          if (o && typeof o === "object") {
            setLayout(o as Layout);
            setSaved(o as Layout);
          }
        } catch {
          /* a bad saved layout falls back to the automatic one */
        }
      }, () => {});
  }, []);
  const saveLayout = (next: Layout) => setLayout(next);
  const commit = () => {
    const u = getCurrentUser();
    const keep = layout;
    if (!u) return;
    getStore()
      .setSetting(u.id, LAYOUT_KEY, JSON.stringify(keep))
      .then(() => {
        setSaved(keep);
        setEditing(false);
        setAsking(false);
        setToast((n) => n + 1);
      }, () => setToast(-1));
  };
  const discard = () => {
    setLayout(saved);
    setEditing(false);
    setAsking(false);
  };
  const book = useRef<HTMLDivElement | null>(null);
  const router = useRouter();
  const [h, setH] = useState<number | null>(null);
  const [page, setPage] = useState(0);
  const [name, setName] = useState("");
  // Changing the day turns the page (his Dec 29 call): one page for the next or previous day, several in quick
  // succession for a day further away, forward for a later day and back for an earlier one.
  const prevDate = useRef(date);
  const lastPages = useRef<string[]>([]);
  const [flip, setFlip] = useState<{ n: number; dir: "fwd" | "back"; count: number; old: string[]; fresh: string[] } | null>(null);
  const pagesHtml = () => Array.from(book.current?.querySelectorAll<HTMLElement>(":scope > article") ?? []).map((a) => a.outerHTML);
  // Before the new day paints, so it never flashes ahead of the turn.
  useLayoutEffect(() => {
    const prev = prevDate.current;
    prevDate.current = date;
    if (prev === date) return;
    if (!lastPages.current.length) return;
    const gap = Math.round((fromISO(date).getTime() - fromISO(prev).getTime()) / 86400000);
    const count = Math.abs(gap) <= 1 ? 1 : Math.min(6, Math.ceil(Math.log2(Math.abs(gap))) + 1);
    const old = lastPages.current;
    setFlip((f) => ({ n: (f?.n ?? 0) + 1, dir: gap > 0 ? "fwd" : "back", count, old, fresh: pagesHtml() }));
  }, [date]);
  // Coming back from a goal's page: shrink into its panel (his Dec 30 call). After the page has sized itself.
  useEffect(() => {
    const t = window.setTimeout(() => requestAnimationFrame(() => zoomBackIfReturning(book.current)), 40);
    return () => window.clearTimeout(t);
  }, []);
  // Remember how the pages look, so the next day change can turn yesterday's page over.
  useEffect(() => {
    lastPages.current = pagesHtml();
  });
  useEffect(() => {
    setName(rememberedName() || getCurrentUser()?.name || "");
    // The page's own title row gives way to the row with his name.
    const root = document.documentElement;
    root.setAttribute("data-manga-progress", "");
    // Demo: the dashboard (IndiaDash) paints its own page background (IndiaDash.module.css, :root[data-bannerdash]).
    if (isDemo()) root.setAttribute("data-bannerdash", "");
    return () => {
      root.removeAttribute("data-manga-progress");
      root.removeAttribute("data-bannerdash");
    };
  }, []);
  useEffect(() => {
    // The comic pages fill the window below the header (the demo dashboard has no book to fit).
    const fit = () => {
      const el = book.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY;
      setH(Math.max(420, window.innerHeight - top - 10));
    };
    fit();
    const t = setTimeout(fit, 250);
    window.addEventListener("resize", fit);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", fit);
    };
  }, []);

  const pairs = day.map((d, i) => ({ d, w: week[i] }));
  const set = day.filter((r) => r.target && !r.limit);
  const done = set.filter((r) => r.done >= r.target!).length;
  // Jan 1: on the demo a goal counts as set however it is kept: for the day, for the week, a weigh-in or a record.
  const nothing = !day.some((r) => r.target || r.meals) && !week.some((r) => r.target) && !weight;
  if (!isDemo() && !set.length && !day.some((r) => r.target))
    return (
      <p className={styles.empty}>
        No goals set yet. <Link href="/goals/">Set your goals</Link> to see how much of each you&apos;ve done today.
      </p>
    );
  const mix = mixOf(day);
  let sfx = 0;
  // Dec 30 (his call): while he arranges the page, every panel a section can hold shows, with stand-in numbers.
  const SAMPLE: Record<string, number> = { steps: 8000, kcal: 2200, protein: 140, carbs: 250, fat: 70, run: 4, ride: 12, swim: 1000, pushups: 50, pullups: 20, squats: 50, hang: 3, legs: 1, push: 1, pull: 1 };
  const fake = (d: Row): Row => {
    const t = d.target || SAMPLE[d.id] || 1;
    return { ...d, target: t, done: d.unit === "days" ? 1 : Math.round(t * 0.6 * 10) / 10 };
  };
  const panel = (d0: Row, w0?: Row): React.ReactElement => {
    const d = editing ? fake(d0) : d0;
    const w = editing && w0 ? fake(w0) : w0;
    return panelOf(d, w);
  };
  const panelOf = (d: Row, w?: Row): React.ReactElement => (
    <MangaGoal d={d} w={d.group === "cardio" ? w : undefined} mix={d.id === "kcal" ? mix : undefined} sfx={SFX[sfx++ % SFX.length]} go={(el) => zoomInto(el, d.id, () => router.push(itemHref(d, date)))} />
  );
  const list = (g: Group[]) =>
    pairs.filter(({ d, w }) => g.includes(d.group) && (editing || d.target || (d.group === "cardio" && w.target))).map(({ d, w }) => ({ key: d.id, node: panel(d, w), span: 0 }));
  const daily = list(["daily"]);
  // Dec 30 (his call): Strength is two columns. Squats, dead hang, pull-ups and push-ups stacked in one; the day's
  // workout (push, leg or pull day) in the other, or just "Rest day" when none is on the calendar.
  function strength() {
    const counts = ["squats", "hang", "pullups", "pushups"].map((id) => pairs.find((p) => p.d.id === id)).filter((p): p is (typeof pairs)[number] => !!p && (editing || !!p.d.target));
    const today = pairs.filter(({ d }) => ["push", "legs", "pull"].includes(d.id) && (editing || d.target));
    const out: { key: string; node: React.ReactElement; span: number }[] = [];
    if (counts.length)
      out.push({
        key: "counts",
        span: 6,
        node: (
          <div className={manga.stack} style={layout.Strength?.flat?.counts ? { gridTemplateColumns: `repeat(${counts.length}, minmax(0, 1fr))` } : { gridTemplateRows: `repeat(${counts.length}, minmax(0, 1fr))` }} data-row={layout.Strength?.flat?.counts || undefined}>
            {counts.map(({ d }, i) =>
              // Dec 30 (his call): slanted on the left only, in line with the day strip; the right edge stays square.
              layout.Strength?.flat?.day ? (
                <Fragment key={d.id}>{panel(d)}</Fragment>
              ) : (
                <div key={d.id} className={manga.slantRow} style={{ "--i": i, "--n": counts.length } as React.CSSProperties}>
                  {panel(d)}
                </div>
              ),
            )}
          </div>
        ),
      });
    const dayName = (id: string) => (id === "legs" ? "Leg day" : id === "push" ? "Push day" : "Pull day");
    // Dec 30 (his call): the day sits in a skinny slanted panel on the left, so the four counts get most of the room.
    // Turning it in Edit layout shows the plain panels instead.
    const plain = layout.Strength?.flat?.day;
    const dayNode = plain ? (
      today.length ? (
        <div className={manga.stack} style={{ gridTemplateRows: `repeat(${today.length}, minmax(0, 1fr))` }}>
          {today.map(({ d }) => (
            <Fragment key={d.id}>{panel({ ...d, label: dayName(d.id) })}</Fragment>
          ))}
        </div>
      ) : (
        <MangaRest go={(el) => zoomInto(el, "restday", () => router.push(`/progress/section/?s=strength&day=${date}${dq()}`))} />
      )
    ) : (
      <MangaSlant
        days={today.map(({ d }) => ({ id: d.id, name: dayName(d.id), done: (editing ? 1 : d.done) >= 1 }))}
        go={(el, id) => zoomInto(el, id ?? "restday", () => router.push(id ? itemHref(today.find((t) => t.d.id === id)!.d, date) : `/progress/section/?s=strength&day=${date}${dq()}`))}
      />
    );
    out.unshift({ key: "day", span: plain ? 6 : 3, node: dayNode });
    if (out[1]) out[1].span = plain ? 6 : 9;
    return out;
  }
  const wv = weight ?? (editing ? { now: 170, start: 175, target: 165 } : undefined);
  if (wv) daily.splice(1, 0, { key: "weight", node: <MangaWeight v={editing ? { ...wv, now: wv.now ?? wv.start } : wv} go={(el) => zoomInto(el, "weight", () => router.push(`/progress/section/?s=daily&item=weight&day=${date}${dq()}`))} />, span: 0 });
  const chapters: Chapter[][] = [
    [
      { title: "Daily goals", panels: daily },
      { title: "Nutrition", panels: list(["calories", "macros"]) },
    ],
    [
      { title: "Cardio", panels: list(["cardio"]) },
      { title: "Strength", panels: strength() },
    ],
  ];
  chapters.forEach((pg) => pg.forEach((c) => (c.title === "Strength" ? (c.panels.length === 1 ? (c.panels[0].span = 12) : null) : spans(c.panels.length).forEach((w, i) => (c.panels[i].span = w)))));
  // Nutrition (his Dec 29 call): calories is one short row across the page, with protein, carbs and fat under it.
  const food = chapters[0][1];
  const wide = food.panels[0]?.key === "kcal" && food.panels.length > 1;
  if (wide) food.panels.forEach((p, i) => (p.span = i === 0 ? 12 : Math.max(3, Math.floor(12 / (food.panels.length - 1)))));
  // His own arrangement, where he made one, on top of the automatic layout.
  let foodWide = wide;
  for (const pg of chapters)
    for (const c of pg) {
      const l = layout[c.title];
      if (!l) continue;
      if (c === food) foodWide = false;
      if (l.order?.length) {
        const at = (k: string) => {
          const n = l.order!.indexOf(k);
          return n < 0 ? 1e3 : n;
        };
        c.panels.sort((a, b) => at(a.key) - at(b.key));
      }
      for (const p of c.panels) if (l.span?.[p.key]) p.span = Math.max(3, Math.min(12, l.span[p.key]));
    }
  const flatOf = (c: Chapter, key: string, i: number) => layout[c.title]?.flat?.[key] ?? (foodWide && c === food && i === 0);
  const tallOf = (c: Chapter, key: string) => Math.max(1, Math.min(3, layout[c.title]?.tall?.[key] ?? 1));
  const extraRows = (c: Chapter) => c.panels.reduce((a, p) => a + tallOf(c, p.key) - 1, 0);
  const edit = (c: Chapter, f: (l: NonNullable<Layout[string]>) => void) => {
    const cur = layout[c.title] ?? {};
    const l = { order: c.panels.map((p) => p.key), span: { ...(cur.span ?? Object.fromEntries(c.panels.map((p) => [p.key, p.span]))) }, flat: { ...(cur.flat ?? {}) }, tall: { ...(cur.tall ?? {}) } };
    for (const p of c.panels) if (l.span[p.key] == null) l.span[p.key] = p.span;
    f(l);
    saveLayout({ ...layout, [c.title]: l });
  };
  const widen = (c: Chapter, key: string, dir: 1 | -1) =>
    edit(c, (l) => {
      const now = l.span![key] ?? 6;
      const next = dir > 0 ? WIDTHS.find((w) => w > now) ?? 12 : [...WIDTHS].reverse().find((w) => w < now) ?? 3;
      l.span![key] = next;
    });
  const taller = (c: Chapter, key: string) => edit(c, (l) => (l.tall![key] = (tallOf(c, key) % 3) + 1));
  const turnPanel = (c: Chapter, key: string, i: number) => edit(c, (l) => (l.flat![key] = !flatOf(c, key, i)));
  const moveTo = (c: Chapter, key: string, over: string) =>
    edit(c, (l) => {
      const o = l.order!.filter((k) => k !== key);
      o.splice(o.indexOf(over) + (l.order!.indexOf(key) < l.order!.indexOf(over) ? 1 : 0), 0, key);
      l.order = o;
    });
  // Pointer drag (mouse and touch): the panel follows to wherever the finger is over, within its own section.
  const startDrag = (c: Chapter, key: string) => (e: React.PointerEvent) => {
    e.preventDefault();
    setDragKey(key);
    const move = (ev: PointerEvent) => {
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest<HTMLElement>("[data-cell]");
      if (el && el.dataset.chapter === c.title && el.dataset.cell && el.dataset.cell !== key) moveTo(c, key, el.dataset.cell);
    };
    const up = () => {
      setDragKey(null);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  const rowsFor = (c: Chapter) => (extraRows(c) ? "none" : foodWide && c === food ? "minmax(0, 0.6fr) minmax(0, 1fr)" : `repeat(${rowsOf(c.panels.map((p) => p.span))}, minmax(0, 1fr))`);
  const growFor = (c: Chapter) => (foodWide && c === food ? 1.6 : c.title === "Strength" ? 2.2 : rowsOf(c.panels.map((p) => p.span))) + extraRows(c) * 0.8;
  const turn = (n: number) => {
    const el = book.current;
    const p = Math.max(0, Math.min(1, n));
    setPage(p);
    if (el) el.scrollTo({ left: p * el.clientWidth, behavior: "smooth" });
  };
  return (
    <div className={manga.wrap}>
      {/* His name in place of the page title, with the day's count and the date picker on the same row (his Dec 29
          call). The back arrow stays at top left. */}
      <div className={manga.head}>
        {/* No back arrow here for now (his Dec 29 call): his name sits at the far left. */}
        <h1 className={`app-tabs-name ${manga.name}`}>{name || "You"}!</h1>
        <span className={manga.day}>
          {date === today ? "Today" : dayLabel(date)} <small>{done}/{set.length} done</small>
        </span>
        <DayPicker date={date} today={today} onPick={onPick} counts={counts} />
        {/* Dec 30 (his call): a three-dot menu at top right, for setting goals right here. */}
        <GoalsMenu onClosed={onGoals} onEdit={() => setEditing(true)} onReset={() => { setLayout({}); setEditing(true); }} />
      </div>
      {editing && (
        <div className={manga.editBar} role="status">
          {asking ? (
            <span>You have changes that aren&apos;t saved. Throw them away?</span>
          ) : (
            <span>
              {dirty ? "Not saved yet. " : ""}Drag a panel to move it within its section. − and + change its width (full width stacks panels), ↕ its height, ⟲ turns it.
            </span>
          )}
          <span className={manga.editBtns}>
            {asking ? (
              <>
                <button type="button" className={manga.quiet} onClick={() => setAsking(false)}>
                  Keep editing
                </button>
                <button type="button" onClick={discard}>
                  Throw away
                </button>
              </>
            ) : (
              <>
                <button type="button" className={manga.quiet} onClick={() => (dirty ? setAsking(true) : discard())}>
                  Cancel
                </button>
                <button type="button" onClick={commit} disabled={!dirty}>
                  Save
                </button>
              </>
            )}
          </span>
        </div>
      )}
      {toast !== 0 && (
        <div className={manga.toast} role="status" data-bad={toast < 0 || undefined}>
          {toast > 0 ? "Layout saved!" : "Couldn't save the layout. Try again."}
        </div>
      )}
      <div className={manga.bar}>
        <span className={manga.turn}>
          <button type="button" onClick={() => turn(page - 1)} disabled={page === 0} aria-label="Previous page">
            ‹
          </button>
          <button type="button" onClick={() => turn(page + 1)} disabled={page === 1} aria-label="Next page">
            ›
          </button>
        </span>
      </div>
      {isDemo() ? (
        // Dec 31 (his calls): on a date change only the numbers roll and the bars change; nothing else moves.
        <div className={styles.dayAnim}>
        {nothing ? <NoGoalsYet /> : <IndiaDash
          pairs={pairs}
          weight={weight}
          open={(el, d) => zoomInto(el, d.id, () => router.push(itemHref(d, date)))}
          openWeight={(el) => zoomInto(el, "weight", () => router.push(`/progress/section/?s=daily&item=weight&day=${date}${dq()}`))}
          openRest={(el) => zoomInto(el, "restday", () => router.push(`/progress/section/?s=strength&day=${date}${dq()}`))}
          openSection={(el, sec) => zoomInto(el, sec, () => router.push(`/progress/section/?s=${sec}&day=${date}${dq()}`))}
        />}
        </div>
      ) : (
      <div className={manga.bookWrap}>
      {flip && <PageCurl key={flip.n} dir={flip.dir} count={flip.count} old={flip.old} fresh={flip.fresh} book={book} page={page} onDone={() => setFlip(null)} />}
      <div
        ref={book}
        className={manga.book}
        style={h ? { height: h } : undefined}
        onScroll={(e) => {
          const el = e.currentTarget;
          const n = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
          if (n !== page) setPage(n);
        }}
      >
        {chapters.map((pg, pi) => (
          <article key={pi} className={manga.page} data-pg={pi} aria-label={`Page ${pi + 1}: ${pg.map((c) => c.title).join(" and ")}`}>
            {pg
              .filter((c) => c.panels.length)
              .map((c) => (
                <section key={c.title} className={manga.chapter} style={{ flexGrow: growFor(c) }}>
                  {/* Dec 30 (his call): each panel, not the section name, opens its own detail page. */}
                  <h2 className={manga.title}>{c.title}</h2>
                  <div className={manga.grid} data-slant={(c.title === "Strength" && !layout.Strength?.flat?.day && c.panels.length > 1) || undefined} style={extraRows(c) ? { gridAutoRows: "minmax(0, 1fr)", gridAutoFlow: "row dense" } : { gridTemplateRows: rowsFor(c) }}>
                    {c.panels.map((p, i) => (
                      <div key={p.key} className={manga.cell} data-cell={p.key} data-chapter={c.title} data-dragging={dragKey === p.key || undefined} data-wide={flatOf(c, p.key, i) || undefined} style={{ gridColumn: `span ${p.span}`, gridRow: tallOf(c, p.key) > 1 ? `span ${tallOf(c, p.key)}` : undefined, animationDelay: editing ? undefined : `${0.05 * i}s` }}>
                        {p.node}
                        {editing && (
                          <div className={manga.editCell} onPointerDown={startDrag(c, p.key)}>
                            <span className={manga.grip} aria-hidden="true">⠿ Drag</span>
                            <span className={manga.editTools} onPointerDown={(e) => e.stopPropagation()}>
                              <button type="button" onClick={() => widen(c, p.key, -1)} disabled={p.span <= 3} aria-label="Narrower">
                                −
                              </button>
                              <button type="button" onClick={() => widen(c, p.key, 1)} disabled={p.span >= 12} aria-label="Wider">
                                +
                              </button>
                              <button type="button" onClick={() => taller(c, p.key)} aria-label={`Height: ${tallOf(c, p.key)} of 3`} title="Taller (goes back to short after 3)">
                                ↕
                              </button>
                              <button type="button" onClick={() => turnPanel(c, p.key, i)} aria-label={flatOf(c, p.key, i) ? "Make it tall" : "Make it wide"} title={flatOf(c, p.key, i) ? "Make it tall" : "Make it wide"}>
                                ⟲
                              </button>
                            </span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              ))}
          </article>
        ))}
      </div>
      </div>
      )}
    </div>
  );
}

/** Jan 1: the dashboard of someone who skipped every goal. One card in the Set goals look, with the two things to do. */
function NoGoalsYet() {
  const router = useRouter();
  // The look sits on the block as it does on the dashboard, so the page keeps its Poster or Woodblock ground.
  const [look, setLook] = useState<"poster" | "wood">("poster");
  useEffect(() => {
    setLook(demoStyle());
    const on = (e: Event) => setLook((e as CustomEvent<"poster" | "wood">).detail);
    window.addEventListener("demo-style", on);
    return () => window.removeEventListener("demo-style", on);
  }, []);
  return (
    <div data-theme={look} className={styles.noGoalsPage}>
    <div className={`goals-page ${styles.noGoals}`}>
      <div className={quick.wrap}>
      <section className={quick.card} aria-labelledby="no-goals">
        <h2 id="no-goals">No goals yet</h2>
        <p className={quick.connectLead}>Set a goal and it shows here, with how far along you are.</p>
        <div className={quick.saveRow}>
          <button type="button" onClick={() => router.push(`/log/?demo=${demoParam()}`)}>
            Log a goal
          </button>
          <button type="button" className="primary-button" onClick={() => router.push(`/goals/?demo=${demoParam()}`)}>
            Set goals
          </button>
        </div>
      </section>
      </div>
    </div>
    </div>
  );
}

/** Dec 30 (his call): the day's workout, or Rest day, in a slanted strip with its words running up the panel. */
function MangaSlant({ days, go }: { days: { id: string; name: string; done: boolean }[]; go: (el: HTMLElement, id?: string) => void }) {
  const list = days.length ? days : [{ id: "", name: "Rest day", done: false }];
  return (
    <div className={manga.slantWrap}>
      {list.map((d) => (
        <button key={d.id || "rest"} type="button" className={manga.slant} data-done={d.done || undefined} data-rest={!d.id || undefined} data-zoom={d.id || "restday"} onClick={(e) => go(e.currentTarget, d.id || undefined)} aria-label={d.id ? `${d.name}${d.done ? ", done" : ""}` : "Rest day"}>
          {/* Done: the same burst of lines as every other finished panel (his Dec 30 call). */}
          {d.done && <span className={manga.speed} aria-hidden="true" />}
          <span className={manga.slantWord}>{d.name}</span>
          <DayFigure id={d.id} />
          {d.done && <span className={manga.slantDone} aria-hidden="true">✓</span>}
        </button>
      ))}
    </div>
  );
}

/** Dec 30 (his call): a small filled-ink figure for the day: a squat for legs, a press for push, a pull-up for pull, a moon to rest. */
function DayFigure({ id }: { id: string }) {
  const ink = "#141414";
  return (
    <svg className={manga.slantFig} viewBox="0 0 60 60" aria-hidden="true">
      {id === "legs" ? (
        <>
          <rect x="4" y="12" width="52" height="5" rx="2.5" fill={ink} />
          <rect x="2" y="7" width="7" height="15" rx="2" fill={ink} />
          <rect x="51" y="7" width="7" height="15" rx="2" fill={ink} />
          <path d="M22,19 C22,14 38,14 38,19 L36,30 C42,32 44,38 42,46 L48,56 L40,57 L34,46 L30,40 L26,46 L20,57 L12,56 L18,46 C16,38 18,32 24,30 Z" fill={ink} />
          <circle cx="30" cy="9" r="0" />
        </>
      ) : id === "push" ? (
        <>
          <path d="M6,44 C14,36 22,34 30,36 L46,32 C52,31 56,35 54,40 L52,44 C50,48 44,48 40,46 L30,44 C22,46 14,50 8,52 Z" fill={ink} />
          <circle cx="50" cy="26" r="6" fill={ink} />
          <rect x="34" y="44" width="5" height="12" rx="2" fill={ink} />
          <rect x="2" y="55" width="56" height="3" rx="1.5" fill={ink} />
        </>
      ) : id === "pull" ? (
        <>
          <rect x="4" y="4" width="52" height="4" rx="2" fill={ink} />
          <path d="M18,8 C18,16 22,20 26,22 L24,36 C22,42 24,48 26,56 L32,56 L32,42 L36,56 L42,56 C42,48 40,40 36,36 L34,22 C38,20 42,16 42,8 L38,8 C37,14 34,17 30,17 C26,17 23,14 22,8 Z" fill={ink} />
          <circle cx="30" cy="22" r="0" />
        </>
      ) : (
        <path d="M38,8 C26,10 18,20 18,32 C18,44 28,54 40,54 C46,54 52,51 55,46 C50,48 45,48 40,46 C30,42 26,32 28,22 C30,16 33,11 38,8 Z" fill={ink} />
      )}
    </svg>
  );
}

/** Dec 30 (his call): no workout on the calendar today, so the Strength column just says so. */
function MangaRest({ go }: { go: (el: HTMLElement) => void }) {
  return (
    <button type="button" className={manga.panel} style={{ "--ink": "#141414" } as React.CSSProperties} data-rest data-zoom="restday" onClick={(e) => go(e.currentTarget)}>
      <span className={manga.restWord}>Rest day</span>
    </button>
  );
}

function GoalsMenu({ onClosed, onEdit, onReset }: { onClosed?: () => void; onEdit?: () => void; onReset?: () => void }) {
  const [look, setLook] = useState<"poster" | "wood">("poster");
  useEffect(() => setLook(demoStyle()), []);
  const [menu, setMenu] = useState(false);
  const [open, setOpen] = useState(false);
  // The old Goals link lands here with ?goals=1 and opens them straight away.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("goals") === "1") setOpen(true);
  }, []);
  const dq0 = isDemo() ? `?demo=${demoParam()}` : "";
  const box = useRef<HTMLDivElement | null>(null);
  const dlg = useRef<HTMLDialogElement | null>(null);
  useEffect(() => {
    if (!menu) return;
    const away = (e: Event) => box.current && !box.current.contains(e.target as Node) && setMenu(false);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [menu]);
  useEffect(() => {
    const d = dlg.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const close = () => {
    setOpen(false);
    onClosed?.();
  };
  return (
    <div className={manga.menuWrap} ref={box}>
      <button type="button" className={manga.kebab} aria-label="More" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
        <span aria-hidden="true">⋮</span>
      </button>
      {menu && (
        <div className={manga.menu} role="menu">
          {isDemo() ? (
            <>
              {/* Dec 31 (his calls): "First should be log today, then set goals, then connect with Apple." / "The style option
                  should be the last" / "The connect with Apple and the style should be like separated from the above two." */}
              {/* Dec 31 (his words): "Or say actually log a goal." Demo first; the address stays /log/. */}
              <Link role="menuitem" href={`/log/${dq0}`}>Log a goal</Link>
              <Link role="menuitem" href={`/goals/${dq0}`}>Set goals</Link>
              <hr className={manga.menuRule} aria-hidden="true" />
              {/* "Instead of saying Apple Health, say connect with Apple Health." Shortened to one line at his ask. */}
              <Link role="menuitem" href={`/health/${dq0}`}>Connect Apple Health</Link>
              <div className={manga.menuLook} role="group" aria-label="Style">
                <span>Style</span>
                <div>
                  {([["poster", "Poster"], ["wood", "Woodblock"]] as const).map(([k, name]) => (
                    <button key={k} type="button" role="menuitemradio" aria-checked={look === k} onClick={() => { setDemoStyle(k); setLook(k); }}>
                      {name}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              <button type="button" role="menuitem" onClick={() => { setMenu(false); setOpen(true); }}>
                Set goals
              </button>
              {onEdit && (
                <button type="button" role="menuitem" onClick={() => { setMenu(false); onEdit(); }}>
                  Edit layout
                </button>
              )}
              {onReset && (
                <button type="button" role="menuitem" onClick={() => { setMenu(false); onReset(); }}>
                  Reset layout
                </button>
              )}
              <Link role="menuitem" href={`/log/${dq0}`}>Log today</Link>
              <Link role="menuitem" href={`/categories/${dq0}`}>Your habits</Link>
              <Link role="menuitem" href={`/stats/${dq0}`}>Workout stats</Link>
              <Link role="menuitem" href={`/health/${dq0}`}>Apple Health</Link>
              <Link role="menuitem" href={`/people/${dq0}`}>People</Link>
            </>
          )}
        </div>
      )}
      <dialog ref={dlg} className={manga.goalSheet} aria-label="Goals" onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => e.target === dlg.current && close()}>
        {open && (
          <div className={manga.goalBody}>
            <div className={manga.goalHead}>
              <h2>Goals</h2>
              <button type="button" className={manga.goalClose} aria-label="Close goals" onClick={close}>
                ×
              </button>
            </div>
            <SetGoalsCalendar />
          </div>
        )}
      </dialog>
    </div>
  );
}

/** One goal as a comic panel. A tap flies into the panel and opens its page (his Dec 30 call: no reaction any more). */
function MangaGoal({ d, w, mix, sfx, go }: { d: Row; w?: Row; mix?: Mix; sfx: string; go: (el: HTMLElement) => void }) {
  const t = d.target;
  const pct = t ? Math.min(100, (d.done / t) * 100) : 0;
  const met = !!t && !d.limit && d.done >= t;
  const over = !!t && !!d.limit && d.done > t;
  const u = d.unit === "steps" || d.unit === "days" || d.unit === "reps" ? d.unit : d.unit === "kcal" ? "kcal" : d.unit;
  const ink = INK[d.id] ?? INK[d.kind] ?? INK.custom;
  const weekPct = w?.target ? Math.round((w.done / w.target) * 100) : null;
  const k = mix ? { p: mix.protein * 4, c: mix.carbs * 4, f: mix.fat * 9 } : null;
  const ks = k ? k.p + k.c + k.f || 1 : 1;
  return (
    <button type="button" className={manga.panel} style={{ "--ink": ink } as React.CSSProperties} data-met={met || undefined} data-over={over || undefined} data-rest={!t || undefined} data-yesno={(t === 1 && d.unit === "days") || undefined} data-zoom={d.id} onClick={(e) => go(e.currentTarget)}>
      {t &&
        (k ? (
          <span className={`${manga.tone} ${manga.toneMix}`} style={{ width: `${pct}%` }} data-full={pct >= 100 || undefined} aria-hidden="true">
            <span style={{ width: `${(k.p / ks) * 100}%`, background: INK.protein }} />
            <span style={{ width: `${(k.c / ks) * 100}%`, background: INK.carbs }} />
            <span style={{ width: `${(k.f / ks) * 100}%`, background: INK.fat }} />
          </span>
        ) : (
          <span className={manga.tone} style={{ width: `${pct}%` }} data-full={pct >= 100 || undefined} aria-hidden="true" />
        ))}
      {met && <span className={manga.speed} aria-hidden="true" />}
      <span className={manga.caption}>{d.label}</span>
      <DotNum text={t ? num(d.done, d.fine) : "–"} />
      <span className={manga.bubble}>
        {t ? `of ${num(t, d.fine)}${u ? ` ${u}` : ""}` : "rest day"}
        {over && <> · {num(d.done - t, d.fine)} over</>}
      </span>
      {weekPct !== null && <span className={manga.week}>Week {weekPct}%</span>}
      {met && (
        <span className={manga.sfx} aria-hidden="true">
          {sfx}
        </span>
      )}
      {over && (
        <span className={manga.stamp} aria-hidden="true">
          Over
        </span>
      )}
      <span className="visually-hidden">{met ? "Done." : over ? "Over the limit." : ""}</span>
    </button>
  );
}

function MangaWeight({ v, go }: { v: WeightView; go: (el: HTMLElement) => void }) {
  const lb = (n: number) => (Math.round(n * 10) / 10).toLocaleString("en-US");
  return (
    <button type="button" className={manga.panel} style={{ "--ink": INK.weight } as React.CSSProperties} data-rest={v.now === undefined || undefined} data-zoom="weight" onClick={(e) => go(e.currentTarget)}>
      <span className={manga.caption}>Weight</span>
      <DotNum text={v.now !== undefined ? lb(v.now) : "–"} />
      <span className={manga.bubble}>{v.now !== undefined ? `lb · goal ${lb(v.target)}` : "no weigh-in today"}</span>
    </button>
  );
}

/**
 * The big number, solid at rest. Hovering or touching the digits breaks them into ink dots that dodge the pointer
 * and settle back into solid lettering, the same effect as Home's numbers (his Dec 29 call). Only the number reacts.
 */
function DotNum({ text }: { text: string }) {
  const box = useRef<HTMLSpanElement | null>(null);
  const cv = useRef<HTMLCanvasElement | null>(null);
  const [dots, setDots] = useState(false);
  const st = useRef<{ pts: { x: number; y: number; tx: number; ty: number; vx: number; vy: number }[]; g: number; p: { x: number; y: number; in: boolean }; raf: number; pad: number; ink: string }>({ pts: [], g: 3, p: { x: -999, y: -999, in: false }, raf: 0, pad: 24, ink: "#888" });
  useEffect(() => () => cancelAnimationFrame(st.current.raf), []);
  useEffect(() => {
    st.current.pts = [];
  }, [text]);
  const build = () => {
    const el = box.current;
    const c = cv.current;
    if (!el || !c) return false;
    const s = st.current;
    const cs = getComputedStyle(el);
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const pad = s.pad;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round((w + pad * 2) * dpr);
    c.height = Math.round((h + pad * 2) * dpr);
    c.style.width = `${w + pad * 2}px`;
    c.style.height = `${h + pad * 2}px`;
    s.ink = getComputedStyle(el.closest("button, div") ?? el).getPropertyValue("--ink").trim() || "#888";
    const fs = parseFloat(cs.fontSize) || 32;
    const g = Math.max(2, Math.round(fs / 13));
    s.g = g;
    const off = document.createElement("canvas");
    off.width = w;
    off.height = h;
    const o = off.getContext("2d");
    if (!o) return false;
    o.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    if ("letterSpacing" in o) (o as unknown as { letterSpacing: string }).letterSpacing = cs.letterSpacing;
    o.textBaseline = "middle";
    o.fillStyle = "#000";
    o.fillText(text, 0, h / 2);
    const data = o.getImageData(0, 0, w, h).data;
    const pts: typeof s.pts = [];
    for (let y = 0; y < h; y += g)
      for (let x = 0; x < w; x += g) if (data[(y * w + x) * 4 + 3] > 128) pts.push({ x: x + pad, y: y + pad, tx: x + pad, ty: y + pad, vx: 0, vy: 0 });
    s.pts = pts;
    const ctx = c.getContext("2d");
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    return pts.length > 0;
  };
  const tick = () => {
    const s = st.current;
    const c = cv.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const R = s.g * 12;
    let off = 0;
    for (const d of s.pts) {
      d.vx += (d.tx - d.x) * 0.06;
      d.vy += (d.ty - d.y) * 0.06;
      if (s.p.in) {
        const dx = d.x - s.p.x;
        const dy = d.y - s.p.y;
        const dist = Math.hypot(dx, dy);
        if (dist < R && dist > 0.01) {
          const k = (1 - dist / R) * 3.2;
          d.vx += (dx / dist) * k;
          d.vy += (dy / dist) * k;
        }
      }
      d.vx *= 0.8;
      d.vy *= 0.8;
      d.x += d.vx;
      d.y += d.vy;
      off += Math.abs(d.x - d.tx) + Math.abs(d.y - d.ty);
    }
    ctx.clearRect(0, 0, c.width, c.height);
    const sz = s.g * 0.86;
    ctx.fillStyle = s.ink;
    for (const d of s.pts) ctx.fillRect(d.x + 2, d.y + 2, sz, sz);
    ctx.fillStyle = "#141414";
    for (const d of s.pts) ctx.fillRect(d.x, d.y, sz, sz);
    if (!s.p.in && off / Math.max(1, s.pts.length) < 0.6) {
      ctx.clearRect(0, 0, c.width, c.height);
      setDots(false);
      s.raf = 0;
      return;
    }
    s.raf = requestAnimationFrame(tick);
  };
  const move = (e: React.PointerEvent<HTMLSpanElement>) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const s = st.current;
    if (!s.pts.length && !build()) return;
    const r = e.currentTarget.getBoundingClientRect();
    s.p = { x: e.clientX - r.left + s.pad, y: e.clientY - r.top + s.pad, in: true };
    if (!dots) setDots(true);
    if (!s.raf) s.raf = requestAnimationFrame(tick);
  };
  const leave = () => {
    st.current.p.in = false;
  };
  return (
    <span ref={box} className={manga.num} data-dots={dots || undefined} onPointerMove={move} onPointerDown={move} onPointerLeave={leave} onPointerUp={(e) => e.pointerType !== "mouse" && leave()}>
      {text}
      <canvas ref={cv} className={manga.dotCanvas} aria-hidden="true" />
    </span>
  );
}
