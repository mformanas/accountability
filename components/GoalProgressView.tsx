"use client";

// Goal progress (Dec 29, his calls): today and this week side by side on one simple comic panel that fits on a
// screen without scrolling. Steps and calories, protein, carbs and fat come from the goals on the Goals page; run,
// bike and swim targets come from the race plan there. Each goal is one row in its habit's color; a tap shows the
// numbers behind its bars.
import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import { GoalProgressLive } from "@/components/GoalProgressLive";
import { InkLoader } from "@/components/InkLoader";
import { isDemo } from "@/lib/demo";
import { rangeStart } from "@/lib/activity";
import { api } from "@/lib/api";
import { addDays, fromISO, todayISO } from "@/lib/dates";
import { goalDone, loadGoals, type GoalData, type Goals } from "@/lib/goals";
import { mergedForStats } from "@/lib/healthLink";
import { buildCalendar, loadRacePlan, plannedBetween, type CustomGoal } from "@/lib/racePlan";
import type { WeightEntry } from "@/lib/weight";
import type { WeightGoal } from "@/lib/weightGoal";
import { workoutApi } from "@/lib/workoutApi";
import styles from "./GoalProgressView.module.css";

type Group = "daily" | "cardio" | "workouts" | "calories" | "macros";
/** weekly: a goal set only per week (leg, push and pull days), so today shows whether one was done today. */
/** limit: a ceiling, not a target (calories, carbs, fat: his Dec 29 call). Going over is a warning, never a win. */
type Row = { id: string; kind: string; group: Group; label: string; unit: string; done: number; target: number | null; fine?: boolean; weekly?: boolean; limit?: boolean };
/** Three sections, in this order (his Dec 29 call): daily goals, workouts, then nutrition with the macros as bars. */
// Dec 29 12:20 PM (his call): daily goals are only what he sets under Every day (steps and his own goals); running,
// biking and swimming are cardio goals; the workouts are strength goals.
const ORDER: Group[] = ["daily", "cardio", "workouts", "calories", "macros"];
const SECTION: Record<Group, string> = { daily: "Daily goals", cardio: "Cardio goals", workouts: "Strength goals", calories: "Nutrition", macros: "Nutrition" };
/** Units worth showing beside the numbers; steps, reps and days read fine bare. */
const shortUnit = (u: string) => (["steps", "reps", "days", "kcal"].includes(u) ? (u === "kcal" ? u : "") : u);
type Loaded = { goals: Goals; data: GoalData; weightGoal?: WeightGoal; weights: WeightEntry[]; strengthToday: Set<string>; custom: CustomGoal[]; planned: { day: { run: number; ride: number; swim: number }; week: { run: number; ride: number; swim: number } } };

const num = (n: number, fine = false) => (fine ? (Math.round(n * 10) / 10).toLocaleString("en-US") : Math.round(n).toLocaleString("en-US"));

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
  const [demo] = useState(() => isDemo());
  const [sample] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("preview") === "sample");
  // ?style=poster (old Indian movie poster) or ?style=sadak (the Sadak India design system): looks tried on this
  // page in the demo only (his Dec 29 calls).
  const [look] = useState(() => lookOf());
  useEffect(() => {
    if (!demo || !look) return;
    const root = document.documentElement;
    const attr = look === "poster" ? "data-poster-progress" : "data-sadak-progress";
    root.setAttribute(attr, "");
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href =
      look === "poster"
        ? "https://fonts.googleapis.com/css2?family=Rozha+One&family=Yatra+One&display=swap"
        : "https://fonts.googleapis.com/css2?family=Baloo+2:wght@400;600;800&display=swap";
    document.head.appendChild(link);
    return () => {
      root.removeAttribute(attr);
      link.remove();
    };
  }, [demo, look]);
  if (!demo) return <GoalProgressLive />;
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

function LiveProgress() {
  const realToday = todayISO();
  // The day shown: today, or any day before it, never a later one (his Dec 29 call).
  const [today, setDay] = useState(realToday);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const from = rangeStart("week", today);
    const to = addDays(from, 6);
    const last = to < realToday ? to : realToday;
    setLoaded(null);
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
  }, [today, realToday]);

  if (failed) return <p className="error">Couldn&apos;t load your goals. Try refreshing the page.</p>;
  const pick = (d: string) => setDay(d > realToday ? realToday : d);
  if (!loaded) return <InkLoader label="Adding up your goals" />;

  const rowsFor = (span: "day" | "week"): Row[] => {
    const from = span === "day" ? today : rangeStart("week", today);
    // The week counts up to its last day, or up to today for this week.
    const weekEnd = addDays(rangeStart("week", today), 6);
    const end = span === "day" ? today : weekEnd < realToday ? weekEnd : realToday;
    const days = span === "day" ? 1 : 7;
    const g = loaded.goals;
    const steps = goalDone("steps", from, end, loaded.data);
    const food = goalDone("protein", from, end, loaded.data);
    // Workouts: leg, push and pull days and the daily moves. Runs, rides and swims never count here (his Dec 28 call).
    const gym = goalDone("workouts", from, end, loaded.data);
    const dist = (k: "run" | "ride" | "swim") => goalDone(k, from, end, loaded.data)[`${k}Week`] ?? 0;
    const p = loaded.planned[span];
    const daily = (v: number | undefined) => (v ? v * days : null);
    const planned = (v: number) => (v > 0 ? v : null);
    return [
      { id: "steps", group: "daily", kind: "steps", label: "Steps", unit: "steps", done: steps.steps ?? 0, target: daily(g.steps) },
      ...loaded.custom.map((c) => customRow(c, from, end, days, loaded.data)),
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
  };

  return <ProgressPanel day={rowsFor("day")} week={rowsFor("week")} date={today} today={realToday} onPick={pick} weight={weightView(loaded.weightGoal, loaded.weights, today)} />;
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
    <section className={styles.panel} aria-label="Goal progress" data-look={lookOf()}>
      {lookOf() === "sadak" && <SadakArch />}
      <div className={styles.dayBar}>
        <span className={styles.col}>
          {lookOf() === "sadak" && <SadakRangoli done={dayCount.done} of={dayCount.of} />}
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

/** The poster experiment: only with ?style=poster, only in the demo. */
const lookOf = (): "poster" | "sadak" | undefined => {
  if (typeof window === "undefined" || !isDemo()) return undefined;
  const v = new URLSearchParams(window.location.search).get("style");
  return v === "poster" || v === "sadak" ? v : undefined;
};

/** Sadak's jharokha arch, the top edge of its cards (from /library/india/). */
function SadakArch() {
  return (
    <svg className={styles.sadakArch} viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 40 V30 Q20 30 30 18 Q40 4 60 4 Q75 4 85 12 Q100 -6 115 12 Q125 4 140 4 Q160 4 170 18 Q180 30 200 30 V40 Z" />
    </svg>
  );
}

/** Sadak's rangoli ring: eight petals, filled for the share of today's goals done. */
function SadakRangoli({ done, of }: { done: number; of: number }) {
  const filled = of ? Math.round((done / of) * 8) : 0;
  return (
    <svg className={styles.rangoli} viewBox="-50 -50 100 100" aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => (
        <g key={i} transform={`rotate(${i * 45})`}>
          <path d="M0 -8 C10 -18 10 -34 0 -44 C-10 -34 -10 -18 0 -8 Z" fill={i < filled ? "#1D8A4A" : "#F7F0DE"} stroke="#17140F" strokeWidth="3" />
          <circle cx="0" cy="-26" r="3.5" fill={i < filled ? "#F7F0DE" : "#8A7760"} />
        </g>
      ))}
      <circle r="10" fill="#F6C400" stroke="#17140F" strokeWidth="3" />
    </svg>
  );
}

/** Sadak's marigold: its "done" flourish. */
function SadakMarigold() {
  return (
    <svg className={styles.marigold} viewBox="-30 -30 60 60" aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => (
        <ellipse key={i} rx="7" ry="13" cy="-12" transform={`rotate(${i * 30})`} fill={i % 2 ? "#F6C400" : "#E8930C"} stroke="#17140F" strokeWidth="2" />
      ))}
      <circle r="8" fill="#C4521C" stroke="#17140F" strokeWidth="2" />
    </svg>
  );
}

const mixOf = (rows: Row[]): Mix | undefined => {
  const g = (id: string) => rows.find((r) => r.id === id)?.done ?? 0;
  const m = { protein: g("protein"), carbs: g("carbs"), fat: g("fat") };
  return m.protein + m.carbs + m.fat > 0 ? m : undefined;
};

const dayLabel = (d: string) => fromISO(d).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });

/** Back a day, forward a day (not past today), or any earlier date from the calendar. */
function DayPicker({ date, today, onPick }: { date: string; today: string; onPick: (d: string) => void }) {
  return (
    <span className={styles.picker}>
      <button type="button" aria-label="Day before" onClick={() => onPick(addDays(date, -1))}>
        ‹
      </button>
      <input type="date" aria-label="Pick a day" value={date} max={today} onChange={(e) => e.target.value && onPick(e.target.value)} />
      <button type="button" aria-label="Day after" disabled={date >= today} onClick={() => onPick(addDays(date, 1))}>
        ›
      </button>
      {date !== today && (
        <button type="button" className={styles.todayBtn} onClick={() => onPick(today)}>
          Today
        </button>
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
          <SadakMarigold />
          <span data-word="Shabash!">Done!</span>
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
          <SadakMarigold />
          <span data-word="Shabash!">Done!</span>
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
