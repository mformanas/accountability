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
import { isDemo } from "@/lib/demo";
import { demoStyle, setDemoStyle } from "@/lib/demoStyle";
import { PeriodCal } from "./PeriodCal";
import { zoomBackIfReturning, zoomInto } from "@/lib/zoomPanel";
import { getCurrentUser, rememberedName } from "@/lib/session";
import { getStore } from "@/lib/store";
import { rangeStart } from "@/lib/activity";
import { api } from "@/lib/api";
import { addDays, fromISO, todayISO } from "@/lib/dates";
import { goalDone, loadGoals, type GoalData, type Goals } from "@/lib/goals";
import { withoutSports } from "@/lib/workouts";
import { mergedForStats } from "@/lib/healthLink";
import { buildCalendar, loadRacePlan, plannedBetween, type CustomGoal } from "@/lib/racePlan";
import type { WeightEntry } from "@/lib/weight";
import type { WeightGoal } from "@/lib/weightGoal";
import { workoutApi } from "@/lib/workoutApi";
import styles from "./GoalProgressView.module.css";
import manga from "./MangaPages.module.css";
import { doodleFor, JournalDoodle } from "./JournalDoodle";
import { numberWord, WatercolorDefs, WatercolorSticker } from "./WatercolorSticker";
import { IndiaDash } from "./IndiaDash";

/** The journal look for the demo home page (Dec 30 trial). Off since his Dec 31 call; the styles stay in MangaPages.module.css. */
const JOURNAL = false;
/** Dec 31 (his call, demo only): the comic look written as a diary, one entry line per goal. The panel spread stays underneath. */
const DIARY = true;
/** Dec 31 (his call): the diary in black and white, handwritten, with no colors or screentone dots. False = the colored diary. */
const DIARY_BW = true;
/** Dec 31 (his reference picture): the black-and-white diary dressed as a decorated journal: grid paper, typed stamps,
 *  tape strips, a dated heading, a big hand-lettered line and a side note. False = the plain black-and-white diary. */
const DIARY_JOURNAL = true;
/** Dec 31 (his watercolor journal pictures): cream dotted paper, outlined serif headings, soft watercolor stickers and
 *  pastel washi tape over the black-and-white journal. False = the black-and-white journal. */
const DIARY_WATERCOLOR = true;
/** Dec 31 (his call): the demo home as an Indian-inspired KPI dashboard in place of the book. False = the diary book
 *  above (watercolor journal, black-and-white journal or comic, by the switches above). */
const INDIA_DASH = true;
/** Dec 31 (his next call): the dashboard in the comic look rather than the Indian one. False = the Indian dashboard. */
const COMIC_DASH = true;
/** Dec 31 (his later call): one more theme, the dashboard in watercolor. False = the comic dashboard (or Indian, above). */
const WC_DASH = true;
/** Dec 31 (his next call): the watercolor dashboard made painterly (paper, blooming washes, brush strokes). False =
 *  the plain watercolor dashboard. */
const WC_PAINT = true;
/** Dec 31 (his later call, "anime style but not comic"): the dashboard in an anime look. False = the watercolor
 *  dashboards above. */
const ANIME_DASH = true;
/** Dec 31 (his next call): the dashboard in the style of the detail page banners. False = the anime dashboard. */
const BANNER_DASH = true;

type Group = "daily" | "cardio" | "workouts" | "calories" | "macros";
/** weekly: a goal set only per week (leg, push and pull days), so today shows whether one was done today. */
/** limit: a ceiling, not a target (calories, carbs, fat: his Dec 29 call). Going over is a warning, never a win. */
export type Row = { id: string; kind: string; group: Group; label: string; unit: string; done: number; target: number | null; fine?: boolean; weekly?: boolean; limit?: boolean };
/** Three sections, in this order (his Dec 29 call): daily goals, workouts, then nutrition with the macros as bars. */
// Dec 29 12:20 PM (his call): daily goals are only what he sets under Every day (steps and his own goals); running,
// biking and swimming are cardio goals; the workouts are strength goals.
const ORDER: Group[] = ["daily", "cardio", "workouts", "calories", "macros"];
const SECTION: Record<Group, string> = { daily: "Daily goals", cardio: "Cardio goals", workouts: "Strength goals", calories: "Nutrition", macros: "Nutrition" };
/** Units worth showing beside the numbers; steps, reps and days read fine bare. */
const shortUnit = (u: string) => (["steps", "reps", "days", "kcal"].includes(u) ? (u === "kcal" ? u : "") : u);
type Loaded = { day: string; goals: Goals; data: GoalData; weightGoal?: WeightGoal; weights: WeightEntry[]; strengthToday: Set<string>; custom: CustomGoal[]; planned: { day: { run: number; ride: number; swim: number }; week: { run: number; ride: number; swim: number } } };

export const num = (n: number, fine = false) => (fine ? (Math.round(n * 10) / 10).toLocaleString("en-US") : Math.round(n).toLocaleString("en-US"));

/** ?preview=sample: made-up numbers so the page can be seen full before there is real data. Nothing is read or saved. */
const SAMPLE: { day: Row[]; week: Row[] } = {
  day: [
    { id: "steps", group: "daily", kind: "steps", label: "Steps", unit: "steps", done: 6420, target: 8000 },
    { id: "run", group: "cardio", kind: "run", label: "Run", unit: "mi", done: 4.2, target: 4, fine: true },
    { id: "ride", group: "cardio", kind: "ride", label: "Bike", unit: "mi", done: 0, target: null, fine: true },
    { id: "swim", group: "cardio", kind: "swim", label: "Swim", unit: "m", done: 0, target: null },
    { id: "legs", group: "workouts", kind: "workouts", label: "Leg days", unit: "days", done: 1, target: null, weekly: true },
    { id: "push", group: "workouts", kind: "workouts", label: "Push days", unit: "days", done: 0, target: null, weekly: true },
    { id: "pull", group: "workouts", kind: "workouts", label: "Pull days", unit: "days", done: 0, target: null, weekly: true },
    { id: "pushups", group: "workouts", kind: "workouts", label: "Push-ups", unit: "reps", done: 60, target: 50 },
    { id: "pullups", group: "workouts", kind: "workouts", label: "Pull-ups", unit: "reps", done: 12, target: 20 },
    { id: "squats", group: "workouts", kind: "workouts", label: "Squats", unit: "reps", done: 40, target: 50 },
    { id: "hang", group: "workouts", kind: "workouts", label: "Dead hang", unit: "min", done: 1.5, target: 3, fine: true },
    { id: "kcal", group: "calories", kind: "protein", label: "Calories", unit: "kcal", done: 1640, target: 2300 },
    { id: "protein", group: "macros", kind: "protein", label: "Protein", unit: "g", done: 112, target: 140 },
    { id: "carbs", group: "macros", kind: "protein", label: "Carbs", unit: "g", done: 150, target: 250 },
    { id: "fat", group: "macros", kind: "protein", label: "Fat", unit: "g", done: 48, target: 70 },
  ],
  week: [
    { id: "steps", group: "daily", kind: "steps", label: "Steps", unit: "steps", done: 31800, target: 56000 },
    { id: "run", group: "cardio", kind: "run", label: "Run", unit: "mi", done: 9.7, target: 14, fine: true },
    { id: "ride", group: "cardio", kind: "ride", label: "Bike", unit: "mi", done: 22, target: 40, fine: true },
    { id: "swim", group: "cardio", kind: "swim", label: "Swim", unit: "m", done: 2400, target: 2000 },
    { id: "legs", group: "workouts", kind: "workouts", label: "Leg days", unit: "days", done: 2, target: 2, weekly: true },
    { id: "push", group: "workouts", kind: "workouts", label: "Push days", unit: "days", done: 0, target: 1, weekly: true },
    { id: "pull", group: "workouts", kind: "workouts", label: "Pull days", unit: "days", done: 1, target: 1, weekly: true },
    { id: "pushups", group: "workouts", kind: "workouts", label: "Push-ups", unit: "reps", done: 230, target: 350 },
    { id: "pullups", group: "workouts", kind: "workouts", label: "Pull-ups", unit: "reps", done: 68, target: 140 },
    { id: "squats", group: "workouts", kind: "workouts", label: "Squats", unit: "reps", done: 210, target: 350 },
    { id: "hang", group: "workouts", kind: "workouts", label: "Dead hang", unit: "min", done: 9, target: 21, fine: true },
    { id: "kcal", group: "calories", kind: "protein", label: "Calories", unit: "kcal", done: 8900, target: 16100 },
    { id: "protein", group: "macros", kind: "protein", label: "Protein", unit: "g", done: 560, target: 980 },
    { id: "carbs", group: "macros", kind: "protein", label: "Carbs", unit: "g", done: 905, target: 1750 },
    { id: "fat", group: "macros", kind: "protein", label: "Fat", unit: "g", done: 262, target: 490 },
  ],
};

export function GoalProgressView() {
  // New designs show only in the demo (?demo=1), on its sample data; his own page keeps the version he has.
  // Dec 30 (his call): two links of the manga pages, his real data at /progress/ and sample data at ?demo=1. The old
  // dashboard (GoalProgressLive) is no longer shown; it stays in the code and in git.
  const [sample] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("preview") === "sample");
  return sample ? <SamplePreview /> : <LiveProgress />;
}

function SamplePreview() {
  const href = (() => {
    const u = new URL(window.location.href);
    u.searchParams.delete("preview");
    return u.pathname + u.search;
  })();
  return (
    <div className={styles.wrap}>
      <p className={styles.previewBar} role="note">
        <b>Preview with sample numbers.</b> Nothing here is yours or saved. <a href={href}>See my real progress</a>
      </p>
      <ProgressPanel day={SAMPLE.day} week={SAMPLE.week} />
    </div>
  );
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
  } else if (/water/i.test(name)) {
    const ml = (data.healthDaily ?? []).filter((r) => r.metric === "water" && inRange(r.date)).reduce((n, r) => n + (Number(r.value) || 0), 0);
    done = /^l/i.test(unit) ? ml / 1000 : /oz/i.test(unit) ? ml / 29.5735 : /cup/i.test(unit) ? ml / 236.6 : ml;
    tracked = true;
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
  const data = { categories, checkIns, logs: mergedForStats(logs), healthDaily };
  for (let d = from; d <= last; d = addDays(d, 1)) {
    const wk = rangeStart("week", d);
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
  const planned = (v: number) => (v > 0 ? v : null);
  // Dec 31 (his call): Move, Exercise and Stand from Apple Health, shown as rings in Daily goals. Demo only for now.
  const health = (metric: string) => (loaded.data.healthDaily ?? []).filter((r) => r.metric === metric && r.date >= from && r.date <= end).reduce((n, r) => n + (Number(r.value) || 0), 0);
  const rings: Row[] = isDemo()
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
    { id: "run", group: "cardio", kind: "run", label: "Run", unit: "mi", done: dist("run"), target: planned(p.run), fine: true },
    { id: "ride", group: "cardio", kind: "ride", label: "Bike", unit: "mi", done: dist("ride"), target: planned(p.ride), fine: true },
    { id: "swim", group: "cardio", kind: "swim", label: "Swim", unit: "m", done: dist("swim"), target: planned(p.swim) },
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

function ProgressPanel({ day, week, date, today, onPick, weight }: { day: Row[]; week: Row[]; date?: string; today?: string; onPick?: (d: string) => void; weight?: WeightView }) {
  // Only today's goals (Dec 29 12:32 PM, his call). Cardio also shows how much of the week's plan is done, so a
  // run, ride or swim stays listed on a day it isn't planned when the week has one.
  const rows = day.map((d, i) => ({ d, w: week[i] })).filter(({ d, w }) => d.target || (d.group === "cardio" && w.target));
  const count = (list: Row[]) => {
    // Limits (calories, carbs, fat) aren't goals to finish, so they stay out of the count.
    const set = list.filter((r) => r.target && !r.limit);
    return { done: set.filter((r) => r.done >= r.target!).length, of: set.length };
  };
  const dayCount = count(day);

  if (rows.length === 0)
    return (
      <p className={styles.empty}>
        No goals set yet. <Link href="/goals/">Set your goals</Link> to see how much of each you&apos;ve done today.
      </p>
    );

  const ordered = ORDER.filter((g) => g !== "macros").flatMap((g) => rows.filter(({ d }) => d.group === g));
  const macros = rows.filter(({ d }) => d.group === "macros");
  return (
    <section className={styles.panel} aria-label="Goal progress">
      <div className={styles.dayBar}>
        <span className={styles.col}>
          {!date || date === today ? "Today" : dayLabel(date)} <small>{dayCount.done}/{dayCount.of} done</small>
        </span>
        {date && today && onPick && <DayPicker date={date} today={today} onPick={onPick} />}
      </div>
      <ul className={styles.rows}>
        {ordered.map(({ d, w }, i) => {
          const starts = i === 0 || SECTION[ordered[i - 1].d.group] !== SECTION[d.group];
          return (
            <Fragment key={d.id}>
              {starts && <li className={styles.section} data-sec={SECTION[d.group]} data-first={i === 0 || undefined}>{SECTION[d.group]}</li>}
              <GoalRow d={d} w={w} gap={false} mix={d.id === "kcal" ? mixOf(day) : undefined} />
              {d.id === "steps" && weight && <WeightRow v={weight} />}
            </Fragment>
          );
        })}
        {macros.length > 0 && !ordered.some(({ d }) => d.group === "calories") && <li className={styles.section} data-sec="Nutrition">Nutrition</li>}
        {macros.length > 0 && <MacroRow rows={macros} gap={false} />}
      </ul>
      <p className={styles.hint}>Tap a goal to see how much is left. Run, bike and swim targets come from your race plan on Goals.</p>
    </section>
  );
}


const mixOf = (rows: Row[]): Mix | undefined => {
  const g = (id: string) => rows.find((r) => r.id === id)?.done ?? 0;
  const m = { protein: g("protein"), carbs: g("carbs"), fat: g("fat") };
  return m.protein + m.carbs + m.fat > 0 ? m : undefined;
};

const dayLabel = (d: string) => fromISO(d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

/** Back a day, forward a day (not past today), or any earlier date from the calendar. */
function DayPicker({ date, today, onPick, counts }: { date: string; today: string; onPick: (d: string) => void; counts?: Counts }) {
  return (
    <span className={styles.picker}>
      <button type="button" aria-label="Day before" onClick={() => onPick(addDays(date, -1))}>
        ‹
      </button>
      {INDIA_DASH && isDemo() ? (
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

/**
 * The calorie bar in three parts (his Dec 29 call): the calories from protein, carbs and fat (4, 4 and 9 per gram),
 * scaled so together they fill as far as the calories eaten.
 */
function MixBar({ mix, done, target }: { mix: Mix; done: number; target: number }) {
  const kcal = { protein: mix.protein * 4, carbs: mix.carbs * 4, fat: mix.fat * 9 };
  const sum = kcal.protein + kcal.carbs + kcal.fat || 1;
  const filled = Math.min(100, (done / target) * 100);
  return (
    <span className={`${styles.bar} ${styles.mixBar}`} title={`Protein ${Math.round(kcal.protein)} kcal, carbs ${Math.round(kcal.carbs)} kcal, fat ${Math.round(kcal.fat)} kcal`}>
      {(["protein", "carbs", "fat"] as const).map((k) => (
        <span key={k} data-part={k} style={{ width: `${(filled * kcal[k]) / sum}%` }} />
      ))}
    </span>
  );
}

/** Protein, carbs and fat as standing bars side by side, today and this week (his Dec 29 call). */
function MacroRow({ rows, gap }: { rows: { d: Row; w: Row }[]; gap: boolean }) {
  const [open, setOpen] = useState(false);
  const bars = (list: Row[]) => (
    <span className={styles.macros}>
      {list.map((r) => {
        if (!r.target) return <span key={r.id} className={styles.macro} />;
        const over = !!r.limit && r.done > r.target;
        const met = !r.limit && r.done >= r.target;
        return (
          <span key={r.id} className={styles.macro} data-macro={r.id} data-met={met || undefined} data-over={over || undefined}>
            <span className={styles.vbar} aria-hidden="true">
              <span style={{ height: `${Math.min(100, (r.done / r.target) * 100)}%` }} />
            </span>
            <span className={styles.mnum}>
              <b>{num(r.done)}</b>
              <small>/ {num(r.target)} g</small>
              {over ? (
                <em className={styles.overBy}>+{num(r.done - r.target)} over</em>
              ) : (
                open && <em className={styles.left}>{met ? "hit it" : r.limit ? `${num(r.target - r.done)} left` : `${num(r.target - r.done)} to go`}</em>
              )}
            </span>
            <span className={styles.mlabel}>{r.label}</span>
          </span>
        );
      })}
    </span>
  );
  return (
    <li className={styles.row} data-kind="protein" data-group="macros" data-gap={gap || undefined}>
      <button type="button" className={styles.name} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className={styles.swatch} aria-hidden="true" />
        Macros
      </button>
      <span className={styles.cellWrap}>
        <span className="visually-hidden">Today: </span>
        {bars(rows.map((x) => x.d))}
      </span>
      <span />
    </li>
  );
}

/** One goal: its name, then a bar for today and a bar for this week. A tap shows the numbers behind both. */
/** The day's weigh-in against the weight goal on the Goals page (his Dec 29 call). */
type WeightView = { now?: number; prev?: WeightEntry; last?: WeightEntry; start: number; target: number; by?: string };

function weightView(goal: WeightGoal | undefined, list: WeightEntry[], day: string): WeightView | undefined {
  if (!goal?.target || !goal.current) return undefined;
  const upTo = list.filter((w) => w.date <= day).sort((a, b) => a.date.localeCompare(b.date));
  const todays = upTo.find((w) => w.date === day);
  const before = upTo.filter((w) => w.date < day);
  return { now: todays?.lb, prev: before[before.length - 1], last: todays ? undefined : before[before.length - 1], start: goal.current, target: goal.target, by: goal.date };
}

function WeightRow({ v }: { v: WeightView }) {
  const [open, setOpen] = useState(false);
  const losing = v.target < v.start;
  const lb = (n: number) => (Math.round(n * 10) / 10).toLocaleString("en-US");
  const short = (d: string) => fromISO(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const now = v.now;
  const met = now !== undefined && (losing ? now <= v.target : now >= v.target);
  const pct = now === undefined ? 0 : Math.max(0, Math.min(100, ((v.start - now) / (v.start - v.target)) * 100));
  const change = now !== undefined && v.prev ? now - v.prev.lb : null;
  const toward = change !== null && (losing ? change < 0 : change > 0);
  return (
    <li className={styles.row} data-kind="weight" data-id="weight" data-group="daily" data-met={met || undefined}>
      <button type="button" className={styles.name} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className={styles.swatch} aria-hidden="true" />
        Weight
      </button>
      <span className={styles.cellWrap}>
        {now === undefined ? (
          <span className={styles.noWeigh}>
            No weigh-in this day{v.last ? ` · last ${lb(v.last.lb)} lb on ${short(v.last.date)}` : ""}
          </span>
        ) : (
          <span className={styles.cell} data-met={met || undefined}>
            <span className={styles.nums}>
              <b>{lb(now)}</b> lb <small>· goal {lb(v.target)}{v.by ? ` by ${short(v.by)}` : ""}</small>
              {change !== null && (
                <em className={styles.trend} data-good={toward || undefined} data-flat={change === 0 || undefined}>
                  {change === 0 ? "same as last" : `${change < 0 ? "▼" : "▲"} ${lb(Math.abs(change))} since ${short(v.prev!.date)}`}
                </em>
              )}
              {open && <em className={styles.left}>{met ? "goal reached" : `${lb(Math.abs(now - v.target))} lb to go, from ${lb(v.start)} at the start`}</em>}
            </span>
            <span className={styles.bar}>
              <span style={{ width: `${pct}%` }} />
            </span>
          </span>
        )}
      </span>
      {met ? (
        <span className={styles.burst} aria-hidden="true">
          <span>Done!</span>
        </span>
      ) : (
        <span />
      )}
    </li>
  );
}

/** Grams of protein, carbs and fat for the day, so the calorie bar can show where the calories came from. */
type Mix = { protein: number; carbs: number; fat: number };

function GoalRow({ d, w, gap, mix }: { d: Row; w: Row; gap: boolean; mix?: Mix }) {
  const [open, setOpen] = useState(false);
  const cell = (r: Row, when: string) => {
    // Not on today's plan (a leg day on a push day, a swim on a run day): no goal shown for today (his Dec 29 call).
    if (!r.target) return <span className={styles.none} aria-label={`No goal ${when}`} />;
    const met = !r.limit && r.done >= r.target;
    const over = !!r.limit && r.done > r.target;
    const u = shortUnit(r.unit);
    return (
      <span className={styles.cell} data-met={met || undefined} data-over={over || undefined}>
        <span className={styles.nums}>
          <b>{num(r.done, r.fine)}</b> / {num(r.target, r.fine)}
          {u && <small> {u}</small>}
          {over ? (
            <em className={styles.overBy}>+{num(r.done - r.target, r.fine)} over</em>
          ) : (
            open && (
              <em className={styles.left}>
                {met
                  ? r.done > r.target
                    ? `${num(r.done - r.target, r.fine)} extra`
                    : "hit it"
                  : r.limit
                    ? `${num(r.target - r.done, r.fine)} left`
                    : `${num(r.target - r.done, r.fine)} to go`}
              </em>
            )
          )}
        </span>
        {mix && when === "today" ? (
          <MixBar mix={mix} done={r.done} target={r.target} />
        ) : (
          <span className={styles.bar}>
            <span style={{ width: `${Math.min(100, (r.done / r.target) * 100)}%` }} />
          </span>
        )}
      </span>
    );
  };
  const dMet = !!d.target && !d.limit && d.done >= d.target;
  const dOver = !!d.target && !!d.limit && d.done > d.target;
  return (
    <li className={styles.row} data-kind={d.kind} data-id={d.id} data-group={d.group} data-gap={gap || undefined} data-met={dMet || undefined} data-over={dOver || undefined}>
      <button type="button" className={styles.name} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className={styles.swatch} aria-hidden="true" />
        {d.label}
      </button>
      <span className={styles.cellWrap}>
        <span className="visually-hidden">Today: </span>
        {cell(d, "today")}
      </span>
      {d.group === "cardio" && w.target ? (
        <span className={styles.week} data-met={w.done >= w.target || undefined}>
          <span className={styles.weekPct}>
            <small>Week</small> {Math.round((w.done / w.target) * 100)}%
          </span>
          {open && (
            <span className={styles.weekNums}>
              {num(w.done, w.fine)} of {num(w.target, w.fine)} {w.unit}
            </span>
          )}
        </span>
      ) : dMet ? (
        <span className={styles.burst} aria-hidden="true">
          <span>Done!</span>
        </span>
      ) : dOver ? (
        <span className={styles.warn} aria-hidden="true">
          Over!
        </span>
      ) : (
        <span />
      )}
    </li>
  );
}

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
const dq = () => (isDemo() ? "&demo=1" : "");
const itemHref = (d: Row, date: string) => `/progress/section/?s=${SECTION_OF[d.group]}${d.group === "calories" || d.group === "macros" ? "" : `&item=${encodeURIComponent(d.id)}`}&day=${date}${dq()}`;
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
    window.dispatchEvent(new Event("manga-turn"));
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
    // Dec 30 (his call, demo first): try the home page as a journal; same pages, page turns and zooms.
    // Dec 31 (his call): back to the comic look. The journal look is kept: set JOURNAL to true (and see the
    // journal-style branch for the sketches and notes) to bring it back.
    if (INDIA_DASH && isDemo()) {
      const attr = BANNER_DASH ? "data-bannerdash" : ANIME_DASH ? "data-anime" : WC_DASH && WC_PAINT ? "data-wcpaint" : WC_DASH ? "data-wcdash" : COMIC_DASH ? "data-comicdash" : "data-india";
      root.setAttribute(attr, "");
      return () => { root.removeAttribute("data-manga-progress"); root.removeAttribute(attr); };
    }
    if (JOURNAL && isDemo()) root.setAttribute("data-journal", "");
    if (DIARY && isDemo()) root.setAttribute("data-diary", "");
    if (DIARY && DIARY_BW && isDemo()) root.setAttribute("data-bw", "");
    if (DIARY && DIARY_BW && DIARY_JOURNAL && isDemo()) root.setAttribute("data-jlook", "");
    if (DIARY && DIARY_BW && DIARY_JOURNAL && DIARY_WATERCOLOR && isDemo()) root.setAttribute("data-wc", "");
    return () => { root.removeAttribute("data-manga-progress"); root.removeAttribute("data-manga-fit"); root.removeAttribute("data-journal"); root.removeAttribute("data-diary"); root.removeAttribute("data-bw"); root.removeAttribute("data-jlook"); root.removeAttribute("data-wc"); };
  }, []);
  useEffect(() => {
    const fit = () => {
      const el = book.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY;
      if (!isDemo()) return setH(Math.max(420, window.innerHeight - top - 10));
      // Dec 30 (his call, demo first): the comic page never scrolls. Fit the spread to the window, then take off
      // whatever still spills below it (page padding, the tab bar, the demo strip).
      document.documentElement.setAttribute("data-manga-fit", "");
      const first = Math.max(260, window.innerHeight - top - 10);
      const cur = el.getBoundingClientRect().height;
      const spill = document.documentElement.scrollHeight - window.innerHeight;
      setH(Math.max(260, Math.min(first, spill > 0 ? cur - spill : first)));
    };
    fit();
    const t = setTimeout(fit, 250);
    window.addEventListener("resize", fit);
    // Demo: fit again whenever the page around the spread changes size (it loads after this runs).
    let raf = 0;
    const ro = isDemo() ? new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(fit); }) : null;
    ro?.observe(document.body);
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, []);

  const pairs = day.map((d, i) => ({ d, w: week[i] }));
  const set = day.filter((r) => r.target && !r.limit);
  const done = set.filter((r) => r.done >= r.target!).length;
  if (!set.length && !day.some((r) => r.target))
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
  // Demo only: &extra=N adds N sample daily goals, to see the page reflow.
  const extra = typeof window !== "undefined" && isDemo() ? Math.min(20, Number(new URLSearchParams(window.location.search).get("extra")) || 0) : 0;
  const names = ["Read", "Stretch", "Floss", "Journal", "Meditate", "Walk dog", "Vitamins", "No sugar", "Sleep by 11", "Practice"];
  for (let i = 0; i < extra; i++) {
    const t = 1;
    const d: Row = { id: `extra${i}`, kind: "custom", group: "daily", label: names[i % names.length] + (i >= names.length ? ` ${Math.floor(i / names.length) + 1}` : ""), unit: "days", done: i % 2, target: t };
    daily.push({ key: d.id, node: panel(d), span: 0 });
  }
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
      {(DIARY_WATERCOLOR || WC_DASH) && isDemo() && <WatercolorDefs />}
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
      {INDIA_DASH && isDemo() ? (
        // Dec 31 (his calls): on a date change only the numbers roll and the bars change; nothing else moves.
        <div className={styles.dayAnim}>
        <IndiaDash
          pairs={pairs.filter(({ d }) => !d.id.startsWith("extra"))}
          weight={weight}
          open={(el, d) => zoomInto(el, d.id, () => router.push(itemHref(d, date)))}
          openWeight={(el) => zoomInto(el, "weight", () => router.push(`/progress/section/?s=daily&item=weight&day=${date}${dq()}`))}
          openRest={(el) => zoomInto(el, "restday", () => router.push(`/progress/section/?s=strength&day=${date}${dq()}`))}
          look={BANNER_DASH ? "banner" : ANIME_DASH ? "anime" : WC_DASH && WC_PAINT ? "paint" : WC_DASH ? "watercolor" : COMIC_DASH ? "comic" : "india"}
        />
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
            {pi === 0 && <JournalHead date={date} />}
            {pi === 0 && <WatercolorSticker kind="latte" className={manga.wcLatte} />}
            {pg
              .filter((c) => c.panels.length)
              .map((c) => (
                <section key={c.title} className={manga.chapter} style={{ flexGrow: growFor(c) }}>
                  {/* Dec 30 (his call): each panel, not the section name, opens its own detail page. */}
                  <h2 className={manga.title}>{c.title}</h2>
                  <div className={manga.grid} data-slant={(c.title === "Strength" && !layout.Strength?.flat?.day && c.panels.length > 1 && !((JOURNAL || DIARY) && isDemo())) || undefined} style={extraRows(c) ? { gridAutoRows: "minmax(0, 1fr)", gridAutoFlow: "row dense" } : { gridTemplateRows: rowsFor(c) }}>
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
            {pi === chapters.length - 1 && <JournalFoot day={day} />}
          </article>
        ))}
      </div>
      </div>
      )}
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

/** A tap: the panel squishes and a splash of ink drops and a little heart pop out where you tapped. */
type Tap = { n: number; x: number; y: number };
type Mood = "done" | "push" | "over";
function useTap(lines: string[] = [], mood: Mood = "push") {
  const [tap, setTap] = useState<Tap | null>(null);
  // A page turn clears any shout or splash, so nothing pops up again on the new day (his Dec 29 call).
  useEffect(() => {
    const clear = () => setTap(null);
    window.addEventListener("manga-turn", clear);
    return () => window.removeEventListener("manga-turn", clear);
  }, []);
  const onTap = (e: React.MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX ? e.clientX - r.left : r.width / 2;
    const y = e.clientY ? e.clientY - r.top : r.height / 2;
    setTap((t) => ({ n: (t?.n ?? 0) + 1, x, y }));
  };
  const splash = tap ? (
    <span key={tap.n} className={manga.splash} data-mood={mood} style={{ left: tap.x, top: tap.y }} aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => (
        <i key={i} style={{ "--a": `${i * 45 + (tap.n % 2) * 22}deg` } as React.CSSProperties} />
      ))}
      <b data-mood={mood}>{mood === "done" ? "♥" : mood === "over" ? "!?" : "✦"}</b>
    </span>
  ) : null;
  // An anime-style shout: kudos when the goal is done, a push with what's left when it isn't (his Dec 29 call).
  const shout =
    tap && lines.length ? (
      <span key={`s${tap.n}`} className={manga.shout} aria-live="polite">
        <span>{lines[(tap.n - 1) % lines.length]}</span>
      </span>
    ) : null;
  return { tap, onTap, splash: (
    <>
      {splash}
      {shout}
    </>
  ) };
}

const KUDOS = ["Sugoi!! You did it!", "Goal crushed!", "Unstoppable!", "That's the spirit!", "Hero mode: on!", "Yatta! Nailed it!"];
const PUSH = ["Fight-o!", "You got this!", "Don't give up!", "Keep going!", "Almost there!", "Ganbatte!"];
/** What the shout says for a goal, in a few short lines that take turns on each tap. */
function shoutLines(d: Row): string[] {
  const t = d.target;
  if (!t) return ["Rest day. Recharge!", "Rest up, hero!", "Easy day. Breathe."];
  const u = d.unit === "kcal" ? "kcal" : d.unit === "days" ? "" : d.unit;
  const amt = (n: number) => `${num(n, d.fine)}${u ? ` ${u}` : ""}`;
  if (d.limit) {
    if (d.done > t) return [`${amt(d.done - t)} over. Easy now!`, `Over by ${amt(d.done - t)}. Tomorrow's a new day!`, "Over today. Reset tomorrow!"];
    return [`${amt(t - d.done)} left. Nice control!`, `Under the limit. Steady!`, `Room for ${amt(t - d.done)} more.`];
  }
  if (d.done >= t) return KUDOS;
  const left = t - d.done;
  const what = d.unit === "days" ? "Still to do today!" : `${amt(left)} to go!`;
  return PUSH.map((p) => `${p} ${what}`);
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
  const dq0 = isDemo() ? "?demo=1" : "";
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
          {/* Dec 31 (his call): on the demo, Set goals opens as its own page. */}
          {isDemo() ? (
            <Link role="menuitem" href="/goals/?demo=1">Set goals</Link>
          ) : (
            <button type="button" role="menuitem" onClick={() => { setMenu(false); setOpen(true); }}>
              Set goals
            </button>
          )}
          {/* Dec 31 (his call): "Remove edit layout, reset layout, your habits, and people. From the three dots." Demo first. */}
          {onEdit && !isDemo() && (
            <button type="button" role="menuitem" onClick={() => { setMenu(false); onEdit(); }}>
              Edit layout
            </button>
          )}
          {onReset && !isDemo() && (
            <button type="button" role="menuitem" onClick={() => { setMenu(false); onReset(); }}>
              Reset layout
            </button>
          )}
          {/* Dec 31 (his call): "Put the style option in the three dots." Demo only, kept across refresh. */}
          {isDemo() && (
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
          )}
          {/* Dec 30 (his call): what the old Home had, now that it's gone. */}
          <Link role="menuitem" href={`/log/${dq0}`}>Log today</Link>
          {!isDemo() && <Link role="menuitem" href={`/categories/${dq0}`}>Your habits</Link>}
          {/* Dec 31 (his call): "Remove the workout stats, from the three dots." */}
          {!isDemo() && <Link role="menuitem" href={`/stats/${dq0}`}>Workout stats</Link>}
          <Link role="menuitem" href={`/health/${dq0}`}>Apple Health</Link>
          {!isDemo() && <Link role="menuitem" href={`/people/${dq0}`}>People</Link>}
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

/** The diary's sentence for a goal (demo diary look), built from its real numbers. */
/** Journal look only: the month in boxed typed letters, the day in a stamp, and "Dear diary,". */
function JournalHead({ date }: { date: string }) {
  const d = fromISO(date);
  const month = d.toLocaleDateString("en-US", { month: "long" }).toLowerCase();
  const wd = d.toLocaleDateString("en-US", { weekday: "short" }).toUpperCase();
  return (
    <div className={manga.jHead} aria-hidden="true">
      <span className={manga.jMonth}>
        {[...month].map((c, i) => (
          <span key={i}>{c}</span>
        ))}
      </span>
      <span className={manga.jDay}>
        {d.getDate()} {wd}
      </span>
      <span className={manga.jBig}>{numberWord(d.getDate())}</span>
      <span className={manga.jScript}>{d.toLocaleDateString("en-US", { weekday: "long" }).toLowerCase()}</span>
      <span className={manga.jDear}>Dear diary,</span>
    </div>
  );
}

/** Journal look only: one big hand-lettered line for the day, and a slanted side note of what's still open, both from
 *  the day's real numbers. */
function JournalFoot({ day }: { day: Row[] }) {
  const set = day.filter((r) => r.target && !r.limit);
  const done = set.filter((r) => r.done >= r.target!).length;
  if (!set.length) return null;
  const open = set.filter((r) => r.done < r.target!).map((r) => r.label);
  const over = day.filter((r) => r.limit && r.target && r.done > r.target).map((r) => r.label);
  const cheer = done === set.length ? "Every goal done!" : done * 2 >= set.length ? "More than halfway there." : "Every bit counts.";
  const list = (a: string[]) => (a.length > 3 ? `${a.slice(0, 3).join(", ")} and ${a.length - 3} more` : a.join(", "));
  return (
    <div className={manga.jFoot} aria-hidden="true">
      <span className={manga.jCount}>
        <span className={manga.jBig}>{numberWord(done)}</span>
        <span className={manga.jScript}>of {numberWord(set.length)} goals done</span>
      </span>
      <p className={manga.jQuote}>
        {done} of {set.length} goals done.
        <br />
        {cheer}
      </p>
      <p className={manga.jNote}>
        {open.length ? <>Still to do: {list(open)}.</> : <>Nothing left to do. Rest up.</>}
        {over.length > 0 && <> Went over on {list(over).toLowerCase()}.</>}
      </p>
      <span className={manga.wcFrame}>
        <WatercolorSticker kind="sprig" className={manga.wcSprig} />
      </span>
      <WatercolorSticker kind="butterfly" className={manga.wcFly} />
    </div>
  );
}

function diaryLine(d: Row, met: boolean, over: boolean, u?: string) {
  const t = d.target;
  if (!t) return <>Rest day.</>;
  const unit = u ? ` ${u}` : "";
  const n = <b>{num(d.done, d.fine)}</b>;
  if (t === 1 && d.unit === "days") return met ? <em>Done today!</em> : <>Not yet.</>;
  if (met) return <>{n}{unit}. <em>Beat the {num(t, d.fine)} goal!</em></>;
  if (over) return <>{n}{unit}. {num(d.done - t, d.fine)} over the limit.</>;
  if (d.limit) return <>{n} of {num(t, d.fine)}{unit}. {num(t - d.done, d.fine)} left.</>;
  return <>{n} of {num(t, d.fine)}{unit}. {num(t - d.done, d.fine)} to go.</>;
}

function MangaGoal({ d, w, mix, sfx, go }: { d: Row; w?: Row; mix?: Mix; sfx: string; go?: (el: HTMLElement) => void }) {
  const [open, setOpen] = useState(false);
  const mood: Mood = d.target && d.limit && d.done > d.target ? "over" : d.target && !d.limit && d.done >= d.target ? "done" : "push";
  const { tap, onTap, splash } = useTap(shoutLines(d), mood);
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
    <button type="button" className={manga.panel} style={{ "--ink": ink } as React.CSSProperties} data-met={met || undefined} data-over={over || undefined} data-rest={!t || undefined} data-yesno={(t === 1 && d.unit === "days") || undefined} data-tap={tap ? tap.n % 2 : undefined} data-zoom={d.id} onClick={(e) => { if (go) return go(e.currentTarget); setOpen((o) => !o); onTap(e); }} aria-pressed={go ? undefined : open}>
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
        {open && t && !over && !met && <> · {num(t - d.done, d.fine)} {d.limit ? "left" : "to go"}</>}
        {over && <> · {num(d.done - t, d.fine)} over</>}
      </span>
      {weekPct !== null && <span className={manga.week}>Week {weekPct}%</span>}
      {/* Diary look only: the day's line for this goal, from the real numbers. */}
      <span className={manga.diary}>{diaryLine(d, met, over, u)}</span>
      <JournalDoodle kind={doodleFor(d.id, d.kind, d.label)} className={manga.doodle} />
      <WatercolorSticker kind={doodleFor(d.id, d.kind, d.label)} className={manga.sticker} />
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
      {splash}
      <span className="visually-hidden">{met ? "Done." : over ? "Over the limit." : ""}</span>
    </button>
  );
}

function MangaWeight({ v, go }: { v: WeightView; go?: (el: HTMLElement) => void }) {
  const lb = (n: number) => (Math.round(n * 10) / 10).toLocaleString("en-US");
  const gap = v.now !== undefined ? v.now - v.target : null;
  const reached = gap !== null && (v.target < v.start ? gap <= 0 : gap >= 0);
  const { tap, onTap, splash } = useTap(
    gap === null ? ["Step on the scale!", "Weigh in today!"] : reached ? KUDOS : [`${lb(Math.abs(gap))} lb to go. Keep going!`, `Fight-o! ${lb(Math.abs(gap))} lb left!`, "Slow and steady wins!"],
    reached ? "done" : "push",
  );
  return (
    <button type="button" className={manga.panel} style={{ "--ink": INK.weight } as React.CSSProperties} data-rest={v.now === undefined || undefined} data-tap={tap ? tap.n % 2 : undefined} data-zoom="weight" onClick={(e) => { if (go) return go(e.currentTarget); onTap(e); }}>
      <span className={manga.caption}>Weight</span>
      <DotNum text={v.now !== undefined ? lb(v.now) : "–"} />
      <span className={manga.bubble}>{v.now !== undefined ? `lb · goal ${lb(v.target)}` : "no weigh-in today"}</span>
      <JournalDoodle kind="scale" className={manga.doodle} />
      <WatercolorSticker kind="scale" className={manga.sticker} />
      {splash}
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
