"use client";

// Goal progress (Dec 29, his calls): today and this week side by side on one simple comic panel that fits on a
// screen without scrolling. Steps and calories, protein, carbs and fat come from the goals on the Goals page; run,
// bike and swim targets come from the race plan there. Each goal is one row in its habit's color; a tap shows the
// numbers behind its bars.
import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import { GoalProgressLive } from "@/components/GoalProgressLive";
import { HabitArt } from "@/components/HabitArt";
import { HabitScene } from "@/components/HabitScene";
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

export function GoalProgressView() {
  // New designs show only in the demo (?demo=1), on its sample data; his own page keeps the version he has.
  const [demo] = useState(() => isDemo());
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

  return <StripsPanel day={rowsFor("day")} week={rowsFor("week")} date={today} today={realToday} onPick={pick} weight={weightView(loaded.weightGoal, loaded.weights, today)} />;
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

/** The four sections, in order (his Dec 29 calls). Calories and the macros share Nutrition. */
const SECTIONS: { title: string; groups: Group[] }[] = [
  { title: "Daily goals", groups: ["daily"] },
  { title: "Cardio goals", groups: ["cardio"] },
  { title: "Strength goals", groups: ["workouts"] },
  { title: "Nutrition", groups: ["calories", "macros"] },
];

/** Home's habit art and scene for each goal; goals with no art of their own borrow the closest one. */
const ART: Record<string, string> = { steps: "steps", run: "run", ride: "ride", swim: "swim", workouts: "workouts", protein: "protein", custom: "water", weight: "steps" };
/** Each goal's hue. Macros: protein green, carbs purple, fat yellow (his Dec 29 call). */
const HUE: Record<string, string> = { protein: "#2e9e4f", carbs: "#7c5cff", fat: "#f2c200" };

/**
 * Goal progress in Home's slanted comic strips (his Dec 29 call), grouped under Daily goals, Cardio, Strength and
 * Nutrition. Each strip shows the number done and the goal; a tap shows how much is left.
 */
function StripsPanel({ day, week, date, today, onPick, weight }: { day: Row[]; week: Row[]; date: string; today: string; onPick: (d: string) => void; weight?: WeightView }) {
  const rows = day.map((d, i) => ({ d, w: week[i] })).filter(({ d, w }) => d.target || (d.group === "cardio" && w.target));
  const set = day.filter((r) => r.target && !r.limit);
  const done = set.filter((r) => r.done >= r.target!).length;
  if (rows.length === 0 && !weight)
    return (
      <p className={styles.empty}>
        No goals set yet. <Link href="/goals/">Set your goals</Link> to see how much of each you&apos;ve done today.
      </p>
    );
  const mix = mixOf(day);
  return (
    <div className={styles.strips}>
      <div className={styles.dayBar}>
        <span className={styles.col}>
          {date === today ? "Today" : dayLabel(date)} <small>{done}/{set.length} done</small>
        </span>
        <DayPicker date={date} today={today} onPick={onPick} />
      </div>
      <div className={styles.cols}>
        {[SECTIONS.slice(0, 2), SECTIONS.slice(2)].map((col, ci) => (
          <div key={ci} className={styles.colStack}>
            {col.map((sec) => {
              const list = rows.filter(({ d }) => sec.groups.includes(d.group));
              const withWeight = sec.title === "Daily goals" && weight;
              if (!list.length && !withWeight) return null;
              return (
                <section key={sec.title} className={styles.stripSection} aria-label={sec.title}>
                  <h2 className={styles.stripTitle}>{sec.title}</h2>
                  <ul className="totals">
                    {list.map(({ d, w }, i) => (
                      <Fragment key={d.id}>
                        <Strip r={d} w={d.group === "cardio" ? w : undefined} mix={d.id === "kcal" ? mix : undefined} />
                        {withWeight && i === 0 && <WeightStrip v={weight} />}
                      </Fragment>
                    ))}
                    {withWeight && !list.length && <WeightStrip v={weight} />}
                  </ul>
                </section>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function Strip({ r, w, mix }: { r: Row; w?: Row; mix?: Mix }) {
  const [open, setOpen] = useState(false);
  const has = !!r.target;
  const target = r.target ?? 0;
  const pct = has ? (r.done / target) * 100 : 0;
  const met = has && !r.limit && r.done >= target;
  const over = has && !!r.limit && r.done > target;
  const u = shortUnit(r.unit) || (r.unit === "steps" || r.unit === "reps" || r.unit === "days" ? r.unit : "");
  const hue = HUE[r.id];
  const weekPct = w?.target ? Math.round((w.done / w.target) * 100) : null;
  const kcal = mix ? { protein: mix.protein * 4, carbs: mix.carbs * 4, fat: mix.fat * 9 } : null;
  const kcalSum = kcal ? kcal.protein + kcal.carbs + kcal.fat || 1 : 1;
  return (
    <li
      className={`has-link ${styles.strip}`}
      data-kind={r.kind === "custom" || r.kind === "weight" ? undefined : r.kind}
      data-met={met || undefined}
      data-over={over || undefined}
      style={hue ? ({ "--tc": hue, "--hc": hue } as React.CSSProperties) : undefined}
    >
      <HabitScene kind={ART[r.kind] ?? "steps"} />
      <HabitArt kind={ART[r.kind] ?? "steps"} />
      {has &&
        (kcal ? (
          <span className={`${styles.fill} ${styles.mixFill}`} style={{ width: `${Math.min(100, pct)}%` }} aria-hidden="true">
            {(["protein", "carbs", "fat"] as const).map((k) => (
              <span key={k} style={{ width: `${(kcal[k] / kcalSum) * 100}%`, background: HUE[k] }} />
            ))}
          </span>
        ) : (
          <span className={styles.fill} style={{ width: `${Math.min(100, pct)}%` }} aria-hidden="true" />
        ))}
      {/* The habit scene draws this number in ink dots. */}
      <strong>{has ? num(r.done, r.fine) : "–"}</strong>
      <span className="total-label">
        {r.label}
        <span className={styles.goal}>
          {has ? ` / ${num(target, r.fine)}${u ? ` ${u}` : ""}` : " · nothing planned today"}
          {over && ` · ${num(r.done - target, r.fine)} over`}
          {open && has && !over && (met ? (r.done > target ? ` · ${num(r.done - target, r.fine)} extra` : " · hit it") : ` · ${num(target - r.done, r.fine)} ${r.limit ? "left" : "to go"}`)}
        </span>
      </span>
      {weekPct !== null && (
        <span className={styles.weekTag} data-met={weekPct >= 100 || undefined}>
          Week {weekPct}%
        </span>
      )}
      {met && (
        <span className={styles.pow} aria-hidden="true">
          POW!
        </span>
      )}
      {over && (
        <span className={styles.overTag} aria-hidden="true">
          Over
        </span>
      )}
      <button type="button" className="total-link" aria-pressed={open} onClick={() => setOpen((o) => !o)}>
        <span className="visually-hidden">
          {r.label}: {has ? `${num(r.done, r.fine)} of ${num(target, r.fine)} ${r.unit}` : "nothing planned today"}. Tap to see what&apos;s left.
        </span>
      </button>
    </li>
  );
}

/** The day's weigh-in against the weight goal, as a strip. */
function WeightStrip({ v }: { v: WeightView }) {
  const [open, setOpen] = useState(false);
  const losing = v.target < v.start;
  const lb = (n: number) => (Math.round(n * 10) / 10).toLocaleString("en-US");
  const short = (d: string) => fromISO(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const now = v.now;
  const met = now !== undefined && (losing ? now <= v.target : now >= v.target);
  const pct = now === undefined ? 0 : Math.max(0, Math.min(100, ((v.start - now) / (v.start - v.target)) * 100));
  const change = now !== undefined && v.prev ? now - v.prev.lb : null;
  return (
    <li className={`has-link ${styles.strip}`} data-met={met || undefined} style={{ "--tc": "#0e7490", "--hc": "#0e7490" } as React.CSSProperties}>
      <HabitScene kind="steps" />
      <HabitArt kind="steps" />
      <span className={styles.fill} style={{ width: `${pct}%` }} aria-hidden="true" />
      <strong>{now !== undefined ? lb(now) : "–"}</strong>
      <span className="total-label">
        Weight
        <span className={styles.goal}>
          {now !== undefined ? ` lb · goal ${lb(v.target)}${v.by ? ` by ${short(v.by)}` : ""}` : ` · no weigh-in${v.last ? `, last ${lb(v.last.lb)} on ${short(v.last.date)}` : ""}`}
          {change !== null && (change === 0 ? " · same as last" : ` · ${change < 0 ? "▼" : "▲"} ${lb(Math.abs(change))}`)}
          {open && now !== undefined && ` · ${met ? "goal reached" : `${lb(Math.abs(now - v.target))} lb to go`}`}
        </span>
      </span>
      {met && (
        <span className={styles.pow} aria-hidden="true">
          POW!
        </span>
      )}
      <button type="button" className="total-link" aria-pressed={open} onClick={() => setOpen((o) => !o)}>
        <span className="visually-hidden">Weight: tap to see how far from the goal.</span>
      </button>
    </li>
  );
}
