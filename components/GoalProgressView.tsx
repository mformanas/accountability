"use client";

// Goal progress (Dec 29, his calls): today and this week side by side on one simple comic panel that fits on a
// screen without scrolling. Steps and calories, protein, carbs and fat come from the goals on the Goals page; run,
// bike and swim targets come from the race plan there. Each goal is one row in its habit's color; a tap shows the
// numbers behind its bars.
import Link from "next/link";
import { useEffect, useState } from "react";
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
/** Units worth showing beside the numbers; steps, reps and days read fine bare. */
type Loaded = { goals: Goals; data: GoalData; weightGoal?: WeightGoal; weights: WeightEntry[]; strengthToday: Set<string>; custom: CustomGoal[]; planned: { day: { run: number; ride: number; swim: number }; week: { run: number; ride: number; swim: number } } };

const num = (n: number, fine = false) => (fine ? (Math.round(n * 10) / 10).toLocaleString("en-US") : Math.round(n).toLocaleString("en-US"));

export function GoalProgressView() {
  // New designs show only in the demo (?demo=1), on its sample data; his own page keeps the version he has.
  const [demo] = useState(() => isDemo());
  // The demo page drops the app's comic look entirely (his Dec 29 call); his own page keeps it.
  useEffect(() => {
    if (!demo) return;
    document.documentElement.setAttribute("data-plain-progress", "");
    return () => document.documentElement.removeAttribute("data-plain-progress");
  }, [demo]);
  if (!demo) return <GoalProgressLive />;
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

  return <SimplePanel day={rowsFor("day")} week={rowsFor("week")} date={today} today={realToday} onPick={pick} weighIn={loaded.weights.find((w) => w.date === today)?.lb} />;
}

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

/** The three groups, in order (his Dec 29 calls). Nutrition is one line inside Daily goals. */
const GROUPS: { title: string; groups: Group[] }[] = [
  { title: "Daily goals", groups: ["daily"] },
  { title: "Cardio", groups: ["cardio"] },
  { title: "Strength", groups: ["workouts"] },
];

/**
 * Goal progress, as simple as it can be (his Dec 29 call): plain lists, no art or effects. Each line is a goal's
 * name and today's number against its goal. Calories, carbs and fat are limits, so going over just says "over".
 */
function SimplePanel({ day, week, date, today, onPick, weighIn }: { day: Row[]; week: Row[]; date: string; today: string; onPick: (d: string) => void; weighIn?: number }) {
  const rows = day.map((d, i) => ({ d, w: week[i] }));
  const set = day.filter((r) => r.target && !r.limit);
  const done = set.filter((r) => r.done >= r.target!).length;
  const food = ["kcal", "protein", "carbs", "fat"].map((id) => day.find((r) => r.id === id && r.target)).filter((r): r is Row => !!r);
  const unit = (r: Row) => (r.unit === "kcal" ? "" : r.unit === "g" ? "g" : ` ${r.unit}`);
  if (!set.length && !food.length && weighIn === undefined)
    return (
      <p className={styles.empty}>
        No goals set yet. <Link href="/goals/">Set your goals</Link> to see how you&apos;re doing.
      </p>
    );
  return (
    <div className={styles.plain}>
      <div className={styles.top}>
        <span>
          <b>{date === today ? "Today" : dayLabel(date)}</b> · {done} of {set.length} done
        </span>
        <DayPicker date={date} today={today} onPick={onPick} />
      </div>
      {GROUPS.map((g) => {
        const list = rows.filter(({ d, w }) => g.groups.includes(d.group) && (d.target || (d.group === "cardio" && w.target)));
        const daily = g.title === "Daily goals";
        if (!list.length && !(daily && (food.length || weighIn !== undefined))) return null;
        return (
          <section key={g.title} className={styles.group}>
            <h2>{g.title}</h2>
            <ul>
              {list.map(({ d, w }) => {
                const t = d.target;
                const met = !!t && !d.limit && d.done >= t;
                const weekPct = d.group === "cardio" && w.target ? Math.round((w.done / w.target) * 100) : null;
                return (
                  <li key={d.id}>
                    <span>{d.label}</span>
                    <span className={styles.val}>
                      {t ? (
                        <>
                          {num(d.done, d.fine)} / {num(t, d.fine)}
                          {d.unit === "steps" || d.unit === "days" ? "" : unit(d)}
                          {met && <span className={styles.ok}> ✓</span>}
                        </>
                      ) : (
                        <span className={styles.muted}>nothing planned today</span>
                      )}
                      {weekPct !== null && <span className={styles.muted}> · week {weekPct}%</span>}
                    </span>
                  </li>
                );
              })}
              {daily && food.length > 0 && (
                <li>
                  <span>Nutrition</span>
                  <span className={styles.val}>
                    {food.map((r, i) => {
                      const t = r.target!;
                      const over = !!r.limit && r.done > t;
                      const name = r.id === "kcal" ? "Cal" : r.label;
                      return (
                        <span key={r.id} className={styles.food}>
                          {i > 0 && <span className={styles.sep}> · </span>}
                          {name} {num(r.done)}/{num(t)}
                          {unit(r)}
                          {over && <span className={styles.over}> over</span>}
                        </span>
                      );
                    })}
                  </span>
                </li>
              )}
              {daily && (
                <li>
                  <span>Weight</span>
                  <span className={styles.val}>{weighIn !== undefined ? `${(Math.round(weighIn * 10) / 10).toLocaleString("en-US")} lb` : <span className={styles.muted}>no weigh-in</span>}</span>
                </li>
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
