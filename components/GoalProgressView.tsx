"use client";

// Goal progress (Dec 29, his call): two views together, today for daily motivation and this week for the weekly
// goals. Steps and calories, protein, carbs and fat come from the goals on the Goals page; run, bike and swim
// targets come from the race plan there. Each goal is a Home-style comic strip with its habit's art and hue; a tap
// flips it between the percent and how much is left.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { HabitArt } from "@/components/HabitArt";
import { HabitScene } from "@/components/HabitScene";
import { InkLoader } from "@/components/InkLoader";
import { rangeStart } from "@/lib/activity";
import { api } from "@/lib/api";
import { addDays, todayISO } from "@/lib/dates";
import { goalDone, loadGoals, type GoalData, type Goals } from "@/lib/goals";
import { mergedForStats } from "@/lib/healthLink";
import { buildCalendar, loadRacePlan, plannedBetween } from "@/lib/racePlan";
import { workoutApi } from "@/lib/workoutApi";
import styles from "./GoalProgressView.module.css";

type Row = { id: string; kind: string; label: string; unit: string; done: number; target: number | null; fine?: boolean };
type Loaded = { goals: Goals; data: GoalData; planned: { day: { run: number; ride: number; swim: number }; week: { run: number; ride: number; swim: number } } };

const num = (n: number, fine = false) => (fine ? (Math.round(n * 10) / 10).toLocaleString("en-US") : Math.round(n).toLocaleString("en-US"));
/** Cool to warm, like the rest of the app: 1 barely started, 5 done. */
const heatOf = (pct: number) => (pct >= 100 ? 5 : pct >= 75 ? 4 : pct >= 50 ? 3 : pct >= 25 ? 2 : 1);

/** Counts up to the number once, so the strips fill in when the page opens. */
function CountUp({ to }: { to: number }) {
  const [n, setN] = useState(0);
  const start = useRef<number | null>(null);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return setN(to);
    let raf = 0;
    start.current = null;
    const step = (t: number) => {
      if (start.current === null) start.current = t;
      const k = Math.min(1, (t - start.current) / 700);
      setN(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{n}</>;
}

function Strip({ r, when }: { r: Row; when: string }) {
  const [flipped, setFlipped] = useState(false);
  const pct = Math.round((r.done / r.target!) * 100);
  const left = Math.max(0, r.target! - r.done);
  const met = pct >= 100;
  return (
    <li className={`has-link ${styles.strip}`} data-kind={r.kind} data-heat={heatOf(pct)} data-met={met || undefined}>
      <HabitScene kind={r.kind} />
      <HabitArt kind={r.kind} />
      <strong>
        {flipped ? (met ? "Done!" : num(left, r.fine)) : <><CountUp to={pct} />%</>}
      </strong>
      <span className="total-label">
        {flipped ? (met ? `${num(r.done, r.fine)} of ${num(r.target!, r.fine)} ${r.unit}` : `${r.unit} of ${r.label.toLowerCase()} to go ${when}`) : `of your ${r.label.toLowerCase()} goal`}
      </span>
      <span className={styles.bar} aria-hidden="true">
        <span style={{ width: `${Math.min(100, pct)}%` }} />
      </span>
      {met && (
        <span className={styles.burst} aria-hidden="true">
          POW!
        </span>
      )}
      <button type="button" className="total-link" aria-pressed={flipped} onClick={() => setFlipped((f) => !f)}>
        <span className="visually-hidden">
          {r.label}: {pct}% of the goal, {num(r.done, r.fine)} of {num(r.target!, r.fine)} {r.unit}. Tap to see {flipped ? "the percent" : "what's left"}.
        </span>
      </button>
    </li>
  );
}

export function GoalProgressView() {
  const today = todayISO();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const from = rangeStart("week", today);
    const to = addDays(from, 6);
    Promise.all([
      api.categories(),
      api.checkIns(from, today),
      workoutApi.history(),
      api.healthRows(from, today).then((h) => h.daily, () => []),
      loadGoals(),
      loadRacePlan().catch(() => null),
    ]).then(
      ([categories, checkIns, logs, healthDaily, g, rp]) => {
        const plan = rp ? buildCalendar(rp, rp.split) : null;
        const none = { run: 0, ride: 0, swim: 0 };
        setLoaded({
          goals: g.saved ? g.goals : {},
          data: { categories, checkIns, logs: mergedForStats(logs), healthDaily },
          planned: { day: plan ? plannedBetween(plan, today, today) : none, week: plan ? plannedBetween(plan, from, to) : none },
        });
      },
      () => setFailed(true),
    );
  }, [today]);

  if (failed) return <p className="error">Couldn&apos;t load your goals. Try refreshing the page.</p>;
  if (!loaded) return <InkLoader label="Adding up your goals" />;

  const rowsFor = (span: "day" | "week"): Row[] => {
    const from = span === "day" ? today : rangeStart("week", today);
    const days = span === "day" ? 1 : 7;
    const g = loaded.goals;
    const steps = goalDone("steps", from, today, loaded.data);
    const food = goalDone("protein", from, today, loaded.data);
    const dist = (k: "run" | "ride" | "swim") => goalDone(k, from, today, loaded.data)[`${k}Week`] ?? 0;
    const p = loaded.planned[span];
    const daily = (v: number | undefined) => (v ? v * days : null);
    const planned = (v: number) => (v > 0 ? v : null);
    return [
      { id: "steps", kind: "steps", label: "Steps", unit: "steps", done: steps.steps ?? 0, target: daily(g.steps) },
      { id: "run", kind: "run", label: "Running", unit: "mi", done: dist("run"), target: planned(p.run), fine: true },
      { id: "ride", kind: "ride", label: "Biking", unit: "mi", done: dist("ride"), target: planned(p.ride), fine: true },
      { id: "swim", kind: "swim", label: "Swimming", unit: "m", done: dist("swim"), target: planned(p.swim) },
      { id: "kcal", kind: "protein", label: "Calories", unit: "kcal", done: food.kcal ?? 0, target: daily(g.kcal) },
      { id: "protein", kind: "protein", label: "Protein", unit: "g", done: food.protein ?? 0, target: daily(g.protein) },
      { id: "carbs", kind: "protein", label: "Carbs", unit: "g", done: food.carbs ?? 0, target: daily(g.carbs) },
      { id: "fat", kind: "protein", label: "Fat", unit: "g", done: food.fat ?? 0, target: daily(g.fat) },
    ];
  };

  const view = (span: "day" | "week") => {
    const rows = rowsFor(span);
    const set = rows.filter((r) => r.target);
    const missing = rows.filter((r) => !r.target);
    const done = set.filter((r) => r.done >= r.target!).length;
    const title = span === "day" ? "Today" : "This week";
    return (
      <section className="activity-card" aria-labelledby={`progress-${span}`}>
        <div className="activity-head">
          <h2 id={`progress-${span}`}>{title}</h2>
          {set.length > 0 && (
            <span className={styles.score}>
              {done} of {set.length} goals done
            </span>
          )}
        </div>
        {set.length === 0 ? (
          <p className="hint">
            No goals for {span === "day" ? "today" : "this week"} yet. <Link href="/goals/">Set your goals</Link>
          </p>
        ) : (
          <ul className="totals">
            {set.map((r) => (
              <Strip key={r.id} r={r} when={span === "day" ? "today" : "this week"} />
            ))}
          </ul>
        )}
        {set.length > 0 && missing.length > 0 && (
          <p className={styles.note}>
            No goal {span === "day" ? "today" : "this week"} for {missing.map((r) => r.label.toLowerCase()).join(", ")}.
            {missing.some((r) => ["run", "ride", "swim"].includes(r.id)) ? " Run, bike and swim goals come from your race plan." : ""}{" "}
            <Link href="/goals/">Goals</Link>
          </p>
        )}
      </section>
    );
  };

  return (
    <div className="activity">
      {view("day")}
      {view("week")}
    </div>
  );
}
