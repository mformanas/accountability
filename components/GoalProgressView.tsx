"use client";

// Goal progress (Dec 29, his calls): today and this week side by side on one simple comic panel that fits on a
// screen without scrolling. Steps and calories, protein, carbs and fat come from the goals on the Goals page; run,
// bike and swim targets come from the race plan there. Each goal is one row in its habit's color; a tap shows the
// numbers behind its bars.
import { weighIns } from "@/lib/weighIns";
import Link from "next/link";
import { getPick, setPick } from "@/lib/sessionPick";
import { useEffect, useRef, useState } from "react";
import { useDataChanged } from "@/lib/changes";
import { useRouter } from "next/navigation";
import { PageLoader } from "@/components/PageLoader";
import { demoParam, isDemo, isEmptyDemo, isNewDemo } from "@/lib/demo";
import { demoStyle, setDemoStyle } from "@/lib/demoStyle";
import { startTour } from "@/lib/guidedTour";
import { pickedGoals } from "@/lib/picked";
import { PeriodCal } from "./PeriodCal";
import { getCurrentUser, rememberedName, signOutHere } from "@/lib/session";
import { googleAccount, googleSignInOn } from "@/lib/googleAuth";
import { withBase } from "@/lib/paths";
import { tourHere } from "@/lib/setupOn";
import { isHomeMeal, rangeStart } from "@/lib/activity";
import { allOptions, isOptionsGoal, liveOptions, optionsIn, optionsItem, optionsName, optionsScore, type GoalOption } from "@/lib/goalOptions";
import { api } from "@/lib/api";
import { useHealthConnected } from "@/lib/healthConnected";
import { addDays, fromISO, todayISO } from "@/lib/dates";
import { goalDone, loadGoals, type GoalData, type Goals } from "@/lib/goals";
import { withoutSports } from "@/lib/workouts";
import { mergedForStats } from "@/lib/healthLink";
import { buildCalendar, loadRacePlan, planAhead, plannedBetween, goalKind, isOff, isStrengthGoal, type CustomGoal, type SavedPlan } from "@/lib/racePlan";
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
export type Row = { id: string; kind: string; group: Group; label: string; unit: string; done: number; target: number | null; fine?: boolean; weekly?: boolean; limit?: boolean; note?: string; picks?: { options: GoalOption[]; mask: number; unnamed: boolean; counts?: number[] };
  /** What an options goal adds to the done number (lib/goalOptions.ts optionsScore); other goals count by target. */
  score?: { done: number; set: number };
  /** On a week's row: a weekly distance they set themselves (first-time setup), not one from a race plan. */
  own?: boolean;
  /** Shown with no target: an amount to see, with no number to reach (water with no goal). */
  show?: boolean };
type Loaded = { canLog?: boolean; rings: boolean; day: string; goals: Goals; data: GoalData; weightGoal?: WeightGoal; weights: WeightEntry[]; strengthToday: Set<string>; custom: CustomGoal[]; movesOff?: SavedPlan["movesOff"]; ahead?: ReturnType<typeof planAhead>; planned: { day: { run: number; ride: number; swim: number }; week: { run: number; ride: number; swim: number } } };

/**
 * Jan 1 (his Dec 29 rule, and the switch check): a goal is done when it reaches its target; a limit (calories, carbs,
 * fat) is kept only once something was logged and it stays under, so an empty day counts 0, the same in the day's
 * count, the banners and the charts.
 */
export const goalMet = (r: Row) => !!r.target && (r.limit ? r.done > 0 && r.done <= r.target : r.done >= r.target);
/** What one row adds to a done number: a goal with a target counts one, done once met; an options goal counts by its
 *  one rule. The banner, the day's total and the date picker all add rows up with this. */
export const rowScore = (r: Row) => r.score ?? (r.target ? { done: goalMet(r) ? 1 : 0, set: 1 } : { done: 0, set: 0 });
export const addScores = (rows: Row[]) => rows.reduce((t, r) => { const x = rowScore(r); return { done: t.done + x.done, set: t.set + x.set }; }, { done: 0, set: 0 });

export const num = (n: number, fine = false) => (fine ? (Math.round(n * 10) / 10).toLocaleString("en-US") : Math.round(n).toLocaleString("en-US"));

/** A range's Apple Health rows, and whether Apple Health has ever sent anything: the days asked for answer it when they
 *  hold any, and only when they are empty is the first date looked up. If it can't be told, the rings stay. */
async function withRings(rows: Promise<Record<string, string>[]>) {
  try {
    const daily = await rows;
    const sent = daily.some((r) => r.source !== "manual");
    return { daily, rings: sent || (!isNewDemo() && !isEmptyDemo() && (await api.healthFirstDate()) !== null) };
  } catch {
    return { daily: [], rings: true };
  }
}

export function GoalProgressView() {
  // Dec 30 (his call): two links, his real data at the root and sample data at ?demo=1.
  return <LiveProgress />;
}

/**
 * One of his own Every day goals. It counts what he logged on the home checklist item of the same name: the numbers
 * entered, or the days ticked when the goal has no number. Water also reads Apple Health's water.
 */
function customRow(c: CustomGoal, from: string, today: string, days: number, data: GoalData, own: CustomGoal[] = []): Row {
  const name = c.name.trim();
  const unit = c.unit.trim();
  const inRange = (d: string) => d >= from && d <= today;
  // A goal counts only from the day it was made, so a new goal is not short on the days before it existed.
  const start = c.since && c.since > from ? c.since : from;
  const live = start > today ? 0 : Math.round((fromISO(today).getTime() - fromISO(start).getTime()) / 86_400_000) + 1;
  const options = isOptionsGoal(c);
  const cat = options ? optionsItem(data.categories, c, own) : data.categories.find((x) => x.name.trim().toLowerCase() === name.toLowerCase());
  // Dec 31 (his call): "for home meal, don't mark it as done or not... So it's view only." Jan 1 (his call): an options
  // goal of their own works the same: a record of which options were logged on the day. Jan 2 (his call, "Any meal"): it
  // counts as one goal, done once any option is logged (OPTIONS_COUNT). Its boxes show before anything is logged.
  if (options) {
    const had = cat ? data.checkIns.filter((r) => r.categoryId === cat.id && inRange(r.date) && r.done) : [];
    const r = had[had.length - 1];
    const opts = liveOptions(c);
    // Over a week, month or year: how many times each option was logged (Dec 31 call).
    const counts = days > 1 ? opts.map((o) => had.filter((x) => ((x.value ?? 0) >> o.bit) & 1).length) : undefined;
    const mask = days > 1 ? had.reduce((n, x) => n | (x.value ?? 0), 0) : r?.value ?? 0;
    return { id: `custom-${c.id}`, kind: "options", group: groupOf(c), label: optionsName(c), unit: "", done: 0, target: null, score: optionsScore(had.map((x) => x.value ?? 0), opts, live, c.count ?? "any"), picks: { options: opts, mask, unnamed: days <= 1 && !!r && !optionsIn(allOptions(c), r.value).length, counts } };
  }
  let done = 0;
  let tracked = !!cat;
  if (cat) {
    const rows = data.checkIns.filter((r) => r.categoryId === cat.id && inRange(r.date));
    done = c.target ? rows.reduce((n, r) => n + (typeof r.value === "number" ? r.value : r.done ? 1 : 0), 0) : rows.filter((r) => r.done).length;
  } else if (/water/i.test(name) && goalKind(c) === "track") {
    const ml = (data.healthDaily ?? []).filter((r) => r.metric === "water" && inRange(r.date)).reduce((n, r) => n + (Number(r.value) || 0), 0);
    done = /^l/i.test(unit) ? ml / 1000 : /oz/i.test(unit) ? ml / 29.5735 : /cup/i.test(unit) ? ml / 236.6 : ml;
    tracked = true;
  }
  // Jan 1 (his call, demo for now): two kinds of own goal. A tracked one shows its amount against the target from the
  // first day, a yes or no one counts the days it was done; both show before anything is logged, so a new goal is
  // on the dashboard at once.
  if (!isHomeMeal(name)) {
    const check = goalKind(c) === "check";
    if (check && cat) done = data.checkIns.filter((r) => r.categoryId === cat.id && inRange(r.date) && r.done).length;
    return {
      id: `custom-${c.id}`, kind: "custom", group: groupOf(c), label: name, unit: check ? "days" : unit,
      done, target: !live ? null : check ? live : (c.target ?? 1) * live, fine: !check && (!!c.target && c.target % 1 !== 0 || /^l/i.test(unit)),
    };
  }
  return {
    id: `custom-${c.id}`, kind: "custom", group: "daily", label: name, unit: c.target ? unit : "days",
    done, target: tracked && live ? (c.target ?? 1) * live : null, fine: !!c.target && c.target % 1 !== 0 || /^l/i.test(unit),
  };
}

/** The dashboard section an own goal shows in (Jan 2, his call: every section can add one). */
const groupOf = (c: CustomGoal): Group => (c.section === "strength" ? "workouts" : c.section === "cardio" ? "cardio" : c.section === "nutrition" ? "macros" : "daily");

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

  // Jan 2: a log that finishes after Log a goal was left, or Apple Health workouts added beside the page, reach the
  // open dashboard too: it adds up again and keeps showing the day until the new numbers are in.
  const changed = useDataChanged();
  useEffect(() => {
    // The calendar's day counts are added up again as well.
    monthCache.current.clear();
    const from = rangeStart("week", today);
    const to = addDays(from, 6);
    const last = to < realToday ? to : realToday;
    // Keep the day on screen while the next one loads, so changing days can turn the page instead of blanking it.
    Promise.all([
      api.categories(),
      api.checkIns(from, last),
      workoutApi.between(from, last),
      withRings(api.healthDaily(from, last)),
      loadGoals(),
      loadRacePlan().catch(() => null),
      weighIns(addDays(today, -60), today).catch(() => [] as WeightEntry[]),
    ]).then(
      ([categories, checkIns, logs, { daily: healthDaily, rings }, g, rp, weights]) => {
        const plan = rp ? buildCalendar(rp, rp.split) : null;
        const none = { run: 0, ride: 0, swim: 0 };
        setLoaded({
          // Jan 2 (his call): someone new who set no goal is offered Set a goal, and no logging.
          canLog: !rp || (pickedGoals(g.goals, rp, realToday)?.any ?? true),
          rings,
          day: today,
          goals: g.saved ? g.goals : {},
          data: { categories, checkIns, logs: mergedForStats(logs), healthDaily },
          // Leg, push and pull days on today's Goals calendar (his weekly days, with any moves he made).
          custom: (rp?.custom ?? []).filter((c) => c.name.trim()),
          movesOff: rp?.movesOff,
          ahead: rp && plan ? planAhead(rp, plan, today) : null,
          weightGoal: rp?.weight,
          weights,
          strengthToday: new Set(plan ? plan.day(today).sessions.filter((x) => x.sport === "strength").map((x) => x.title) : []),
          planned: { day: plan ? plannedBetween(plan, today, today) : none, week: plan ? plannedBetween(plan, from, to) : none },
        });
      },
      () => setFailed(true),
    );
  }, [today, realToday, changed]);

  if (failed) return <p className="error">Couldn&apos;t load your goals. Try refreshing the page.</p>;
  const pick = (d: string) => setDay(d > realToday ? realToday : d);
  if (!loaded) return <PageLoader label="Adding up your goals" />;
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
    // Jan 1 (second look): the same count as the dashboard's own, weigh-in included, so the two always agree.
    for (const [d, rows] of Object.entries(days)) out[d] = dayScore(rows, weightView(loaded.weightGoal, loaded.weights, d));
    monthCache.current.set(month, out);
    return out;
  };

  return <MangaPages canLog={loaded.canLog !== false} day={rowsFor("day")} week={rowsFor("week")} date={shown} today={realToday} onPick={pick} weight={weightView(loaded.weightGoal, loaded.weights, shown)} ahead={loaded.ahead} counts={counts} />;
}

/** Each day's goal rows from `from` to `last`, worked out the same way as the page itself (calendar, detail pages). */
export async function loadDayRows(from: string, last: string, realToday: string): Promise<Record<string, Row[]>> {
  const out: Record<string, Row[]> = {};
  if (from > last) return out;
  const wFrom = rangeStart("week", from);
  const [categories, checkIns, logs, { daily: healthDaily, rings }, g, rp] = await Promise.all([
    api.categories(),
    api.checkIns(wFrom, last),
    workoutApi.between(wFrom, last),
    withRings(api.healthDaily(wFrom, last)),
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
      rings,
      day: d,
      goals: g.saved ? g.goals : {},
      data,
      custom: (rp?.custom ?? []).filter((c) => c.name.trim()),
          movesOff: rp?.movesOff,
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
  // Jan 1 (his call): a move made inactive is on no page from that day on, and counts in no score.
  const move = (k: "pushups" | "pullups" | "squats" | "hangMin") => (isOff(loaded.movesOff?.[k], shown) ? null : daily(g[k]));
  // Dec 31 (his call): Move, Exercise and Stand from Apple Health, shown as rings in Daily goals.
  const health = (metric: string) => (loaded.data.healthDaily ?? []).filter((r) => r.metric === metric && r.date >= from && r.date <= end).reduce((n, r) => n + (Number(r.value) || 0), 0);
  // Jan 1: a weekly run, bike or swim distance from Set goals or the first-time setup (miles, miles, meters). A race
  // plan's own distances come first, in the weeks it plans any. His real rows held none before this (checked read
  // only on Jan 1), so no older distance in other units can show.
  const weekly = (k: "runWeek" | "rideWeek" | "swimWeek", v: number): { target: number | null; own?: boolean } =>
    v > 0 ? { target: v } : span === "week" && g[k] ? { target: g[k]!, own: true } : { target: null };
  // Water with no goal shows once Apple Health sends some, as the amount with no number to reach.
  const waterMl = health("water");
  const water: Row[] =
    !loaded.custom.some((c) => /water/i.test(c.name) && goalKind(c) === "track") && waterMl > 0
      ? [{ id: "water", group: "daily", kind: "custom", label: "Water", unit: "L", done: waterMl / 1000, target: null, fine: true, show: true }]
      : [];
  // Jan 1 (his call): "If apple health data is not connected, don't show the rings section."
  const rings: Row[] = loaded.rings
    ? [
        { id: "move", group: "daily", kind: "ring", label: "Move", unit: "kcal", done: health("active_energy"), target: 600 * days },
        { id: "exercise", group: "daily", kind: "ring", label: "Exercise", unit: "min", done: health("exercise_minutes"), target: 30 * days },
        { id: "stand", group: "daily", kind: "ring", label: "Stand", unit: "h", done: health("stand_hours"), target: 12 * days },
      ]
    : [];
  return [
    { id: "steps", group: "daily", kind: "steps", label: "Steps", unit: "steps", done: steps.steps ?? 0, target: daily(g.steps) },
    ...loaded.custom.filter((c) => !c.section).map((c) => customRow(c, from, end, days, loaded.data, loaded.custom)),
    ...water,
    ...rings,
    { id: "run", group: "cardio", kind: "run", label: "Run", unit: "mi", done: dist("run"), ...weekly("runWeek", p.run), fine: true },
    { id: "ride", group: "cardio", kind: "ride", label: "Bike", unit: "mi", done: dist("ride"), ...weekly("rideWeek", p.ride), fine: true },
    { id: "swim", group: "cardio", kind: "swim", label: "Swim", unit: "m", done: dist("swim"), ...weekly("swimWeek", p.swim) },
    { id: "legs", group: "workouts", kind: "workouts", label: "Leg days", unit: "days", done: gym.legsWeek ?? 0, target: span === "week" ? g.legsWeek || null : loaded.strengthToday.has("Leg day") ? 1 : null, weekly: true },
    { id: "push", group: "workouts", kind: "workouts", label: "Push days", unit: "days", done: gym.pushWeek ?? 0, target: span === "week" ? g.pushWeek || null : loaded.strengthToday.has("Push day") ? 1 : null, weekly: true },
    { id: "pull", group: "workouts", kind: "workouts", label: "Pull days", unit: "days", done: gym.pullWeek ?? 0, target: span === "week" ? g.pullWeek || null : loaded.strengthToday.has("Pull day") ? 1 : null, weekly: true },
    { id: "pushups", group: "workouts", kind: "workouts", label: "Push-ups", unit: "reps", done: gym.pushups ?? 0, target: move("pushups") },
    { id: "pullups", group: "workouts", kind: "workouts", label: "Pull-ups", unit: "reps", done: gym.pullups ?? 0, target: move("pullups") },
    { id: "squats", group: "workouts", kind: "workouts", label: "Squats", unit: "reps", done: gym.squats ?? 0, target: move("squats") },
    { id: "hang", group: "workouts", kind: "workouts", label: "Dead hang", unit: "min", done: gym.hangMin ?? 0, target: move("hangMin"), fine: true },
    // Their own strength goals, after the moves.
    ...loaded.custom.filter((c) => isStrengthGoal(c) && !isOff(c.off, shown)).map((c) => customRow(c, from, end, days, loaded.data, loaded.custom)),
    // Jan 2 (his call): own goals in Cardio and Nutrition, after that section's own rows.
    ...loaded.custom.filter((c) => c.section === "cardio").map((c) => customRow(c, from, end, days, loaded.data, loaded.custom)),
    { id: "kcal", limit: true, group: "calories", kind: "protein", label: "Calories", unit: "kcal", done: food.kcal ?? 0, target: daily(g.kcal) },
    { id: "protein", group: "macros", kind: "protein", label: "Protein", unit: "g", done: food.protein ?? 0, target: daily(g.protein) },
    { id: "carbs", limit: true, group: "macros", kind: "protein", label: "Carbs", unit: "g", done: food.carbs ?? 0, target: daily(g.carbs) },
    { id: "fat", limit: true, group: "macros", kind: "protein", label: "Fat", unit: "g", done: food.fat ?? 0, target: daily(g.fat) },
    ...loaded.custom.filter((c) => c.section === "nutrition").map((c) => customRow(c, from, end, days, loaded.data, loaded.custom)),
  ];
}


const shortDay = (d: string) => fromISO(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const dayLabel = (d: string) => fromISO(d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

/** Back a day, forward a day (not past today), or any earlier date from the calendar. */
export function DayPicker({ date, today, onPick, counts }: { date: string; today: string; onPick: (d: string) => void; counts?: Counts }) {
  return (
    <span className={`${styles.picker} day-picker`}>
      {/* Only on an earlier day. Jan 1 (second look): it sits before the arrows, so the arrows and date never shift
          (his Dec 29 call) and on today the picker ends flush right with no empty space. */}
      <button
        type="button"
        className={styles.todayBtn}
        onClick={() => onPick(today)}
        hidden={date === today}
      >
        Today
      </button>
      <button type="button" aria-label="Day before" onClick={() => onPick(addDays(date, -1))}>
        ‹
      </button>
      {/* Dec 31 (his call, third time): the dashboard calendar is the very same calendar the detail pages use,
          so in Poster and Woodblock the two can never look different. */}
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
      <button type="button" aria-label="Day after" disabled={date >= today} onClick={() => onPick(addDays(date, 1))}>
        ›
      </button>
    </span>
  );
}

/** The day's weigh-in against the weight goal on the Goals page (his Dec 29 call). */
type WeightView = { now?: number; prev?: WeightEntry; last?: WeightEntry; start: number; target: number; by?: string };

function weightView(goal: WeightGoal | undefined, list: WeightEntry[], day: string): WeightView | undefined {
  // Jan 1: his weight goal has a target and a date but no starting weight; the weigh-in tile needs only the target.
  if (!goal?.target) return undefined;
  const upTo = list.filter((w) => w.date <= day).sort((a, b) => a.date.localeCompare(b.date));
  const todays = upTo.find((w) => w.date === day);
  const before = upTo.filter((w) => w.date < day);
  return { now: todays?.lb, prev: before[before.length - 1], last: todays ? undefined : before[before.length - 1], start: goal.current ?? upTo[0]?.lb ?? goal.target, target: goal.target, by: goal.date };
}


/** Each goal's ink colour on the dashboard and detail pages. */
export const INK: Record<string, string> = {
  steps: "#ff8a1f", run: "#ff5a36", ride: "#1fb89a", swim: "#12b5d8", workouts: "#d6409f",
  kcal: "#ff8a1f", protein: "#2e9e4f", carbs: "#7c5cff", fat: "#e6b400", weight: "#0e7490", custom: "#1a5fb4",
};
/** Which detail page a goal opens (his Dec 30 call): its own item page, except food, which opens the whole Nutrition page. */
const SECTION_OF: Record<Group, string> = { daily: "daily", cardio: "cardio", workouts: "strength", calories: "nutrition", macros: "nutrition" };
/** Keeps the demo link on the demo, and his own link on his real data. */
const dq = () => (isDemo() ? `&demo=${demoParam()}` : "");
const itemHref = (d: Row, date: string) => `/progress/section/?s=${SECTION_OF[d.group]}${(d.group === "calories" || d.group === "macros") && !d.id.startsWith("custom-") ? "" : `&item=${encodeURIComponent(d.kind === "options" && isHomeMeal(d.label) ? "homemeal" : d.id)}`}&day=${date}${dq()}`;

type Counts = (month: string) => Promise<Record<string, { done: number; set: number }>>;
/** How many goals a day has and how many were done: every goal with a target, and the weigh-in when a weight goal is set. */
function dayScore(rows: Row[], weight?: WeightView) {
  const t = addScores(rows);
  return { done: t.done + (weight?.now !== undefined ? 1 : 0), set: t.set + (weight ? 1 : 0) };
}
function MangaPages({ canLog, day, week, date, today, onPick, weight, ahead, counts }: { ahead?: Loaded["ahead"]; canLog: boolean; day: Row[]; week: Row[]; date: string; today: string; onPick: (d: string) => void; weight?: WeightView; counts?: Counts }) {
  const router = useRouter();
  const [name, setName] = useState("");
  useEffect(() => {
    setName(rememberedName() || getCurrentUser()?.name || "");
    // The page's own title row gives way to the row with his name, and the dashboard (IndiaDash) paints its own
    // page background (IndiaDash.module.css, :root[data-bannerdash]).
    const root = document.documentElement;
    root.setAttribute("data-manga-progress", "");
    root.setAttribute("data-bannerdash", "");
    return () => {
      root.removeAttribute("data-manga-progress");
      root.removeAttribute("data-bannerdash");
    };
  }, []);

  const pairs = day.map((d, i) => ({ d, w: week[i] }));
  // The day's count takes in every goal the banners count, limits and the weigh-in too, so the two always agree.
  const { done, set: setCount } = dayScore(day, weight);
  // Jan 1: a goal counts as set however it is kept: for the day, for the week, a weigh-in or a record.
  const nothing = !day.some((r) => r.target || r.picks) && !week.some((r) => r.target) && !weight && !ahead;
  // Dec 31 (his call): "When I click on any of the detail on dashboard to go into the detail page, I don't like the
  // zoom in zoom out animation anymore." A plain switch to the page.
  const go = (href: string) => router.push(href);
  return (
    <div className={manga.wrap}>
      {/* His name in place of the page title, with the day's count and the date picker on the same row (his Dec 29
          call). No back arrow on the dashboard; his name sits at the far left. */}
      <div className={manga.head}>
        <h1 className={`app-tabs-name ${manga.name}`}>{name || "You"}!</h1>
        <span className={manga.day}>
          {date === today ? "Today" : dayLabel(date)} <small>{done}/{setCount} done</small>
        </span>
        <DayPicker date={date} today={today} onPick={onPick} counts={counts} />
        {/* Dec 30 (his call): a three-dot menu at top right. */}
        <GoalsMenu canLog={canLog} />
      </div>
      {/* Dec 31 (his calls): on a date change only the numbers roll and the bars change; nothing else moves. */}
      <div className={styles.dayAnim} data-tour="dashboard" data-nolog={canLog ? undefined : ""}>
        {nothing ? (
          <NoGoalsYet canLog={canLog} />
        ) : (
          <IndiaDash
            pairs={pairs}
            weight={weight}
            ahead={ahead ? `${ahead.first ? "First training" : "Starts"} ${shortDay(ahead.date)}` : undefined}
            openPlan={() => go(`/goals/${isDemo() ? `?demo=${demoParam()}` : ""}#calendar`)}
            open={(_el, d) => go(itemHref(d, date))}
            openWeight={() => go(`/progress/section/?s=daily&item=weight&day=${date}${dq()}`)}
            openRest={() => go(`/progress/section/?s=strength&day=${date}${dq()}`)}
            openSection={(_el, sec) => go(`/progress/section/?s=${sec}&day=${date}${dq()}`)}
          />
        )}
      </div>
    </div>
  );
}

/** Jan 1: the dashboard of someone who skipped every goal: one card in the Set goals look. */
function NoGoalsYet({ canLog }: { canLog: boolean }) {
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
      <NoGoalsCard canLog={canLog} line="Set a goal and it shows here, with how far along you are." />
      </div>
    </div>
    </div>
  );
}

/** With no goals the one thing to do is set one (Jan 2, his call: "It should start with set a goal"). Log a goal shows
 *  the same card when it's opened by its address. An account from before the setup can still log without a goal. */
export function NoGoalsCard({ canLog, line }: { canLog?: boolean; line: string }) {
  const router = useRouter();
  const dq0 = isDemo() ? `?demo=${demoParam()}` : "";
  return (
    <section className={quick.card} aria-labelledby="no-goals">
      <h2 id="no-goals">No goals yet</h2>
      <p className={quick.connectLead}>{line}</p>
      <div className={quick.saveRow}>
        {canLog && (
          <button type="button" onClick={() => router.push(`/log/${dq0}`)}>
            Log a goal
          </button>
        )}
        <button type="button" className="primary-button" onClick={() => router.push(`/goals/${dq0}`)}>
          Set a goal
        </button>
      </div>
    </section>
  );
}

function GoalsMenu({ canLog }: { canLog: boolean }) {
  const [look, setLook] = useState<"poster" | "wood">("poster");
  useEffect(() => setLook(demoStyle()), []);
  const [menu, setMenu] = useState(false);
  const healthIn = useHealthConnected();
  const dq0 = isDemo() ? `?demo=${demoParam()}` : "";
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!menu) return;
    const away = (e: Event) => box.current && !box.current.contains(e.target as Node) && setMenu(false);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [menu]);
  return (
    <div className={manga.menuWrap} ref={box}>
      <button type="button" className={`${manga.kebab} dash-kebab`} aria-label="More" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
        <span aria-hidden="true">⋮</span>
      </button>
      {menu && (
        <div className={`${manga.menu} dash-menu`} role="menu">
          {/* Dec 31 (his calls): "First should be log today, then set goals, then connect with Apple." / "The style option
              should be the last" / "The connect with Apple and the style should be like separated from the above two."
              His words: "Or say actually log a goal." The address stays /log/. */}
          {canLog && <Link role="menuitem" href={`/log/${dq0}`}>Log a goal</Link>}
          <Link role="menuitem" href={`/goals/${dq0}`}>Set goals</Link>
          <hr className={manga.menuRule} aria-hidden="true" />
          {/* "Instead of saying Apple Health, say connect with Apple Health." Shortened to one line at his ask. Jan 2 (his
              call): once his Apple Health data is coming in, it says so; the page still has the link and steps. */}
          <Link role="menuitem" href={`/health/${dq0}`}>{healthIn ? "Apple Health connected" : "Connect Apple Health"}</Link>
          {/* Jan 1: with Google sign-in on, whoever is signed in can sign out here; it also clears what this browser kept. */}
          {googleSignInOn() && googleAccount() && (
            <button type="button" role="menuitem" onClick={() => { signOutHere(); window.location.assign(withBase("/signin/")); }}>
              Sign out
            </button>
          )}
          {/* Jan 1 (his call): the ninja's "quick tour of the web page", again whenever they like. */}
          {tourHere() && (
            <button type="button" role="menuitem" onClick={() => { setMenu(false); startTour(); }}>
              Take the tour
            </button>
          )}
          <div className={`${manga.menuLook} dash-menu-look`} role="group" aria-label="Style">
            <span>Style</span>
            <div>
              {([["poster", "Poster"], ["wood", "Woodblock"]] as const).map(([k, name]) => (
                <button key={k} type="button" role="menuitemradio" aria-checked={look === k} onClick={() => { setDemoStyle(k); setLook(k); }}>
                  {name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

