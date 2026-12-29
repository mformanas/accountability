"use client";

// The Goal progress page he has now, kept as it was while new designs are tried on the demo link only
// (Dec 29, his call: "whatever changes I'm making is not affecting my real data. Until I am satisfied").
// Goal progress (Dec 29, his calls): today and this week side by side on one simple comic panel that fits on a
// screen without scrolling. Steps and calories, protein, carbs and fat come from the goals on the Goals page; run,
// bike and swim targets come from the race plan there. Each goal is one row in its habit's color; a tap shows the
// numbers behind its bars.
import Link from "next/link";
import { useEffect, useState } from "react";
import { InkLoader } from "@/components/InkLoader";
import { rangeStart } from "@/lib/activity";
import { api } from "@/lib/api";
import { addDays, todayISO } from "@/lib/dates";
import { goalDone, loadGoals, type GoalData, type Goals } from "@/lib/goals";
import { mergedForStats } from "@/lib/healthLink";
import { buildCalendar, loadRacePlan, plannedBetween } from "@/lib/racePlan";
import { workoutApi } from "@/lib/workoutApi";
import styles from "./GoalProgressLive.module.css";

type Row = { id: string; kind: string; label: string; unit: string; done: number; target: number | null; fine?: boolean };
type Loaded = { goals: Goals; data: GoalData; planned: { day: { run: number; ride: number; swim: number }; week: { run: number; ride: number; swim: number } } };

const num = (n: number, fine = false) => (fine ? (Math.round(n * 10) / 10).toLocaleString("en-US") : Math.round(n).toLocaleString("en-US"));

/** ?preview=sample: made-up numbers so the page can be seen full before there is real data. Nothing is read or saved. */
const SAMPLE: { day: Row[]; week: Row[] } = {
  day: [
    { id: "steps", kind: "steps", label: "Steps", unit: "steps", done: 6420, target: 8000 },
    { id: "run", kind: "run", label: "Run", unit: "mi", done: 4.2, target: 4, fine: true },
    { id: "ride", kind: "ride", label: "Bike", unit: "mi", done: 0, target: null, fine: true },
    { id: "swim", kind: "swim", label: "Swim", unit: "m", done: 0, target: null },
    { id: "kcal", kind: "protein", label: "Calories", unit: "kcal", done: 1640, target: 2300 },
    { id: "protein", kind: "protein", label: "Protein", unit: "g", done: 112, target: 140 },
    { id: "carbs", kind: "protein", label: "Carbs", unit: "g", done: 150, target: 250 },
    { id: "fat", kind: "protein", label: "Fat", unit: "g", done: 48, target: 70 },
  ],
  week: [
    { id: "steps", kind: "steps", label: "Steps", unit: "steps", done: 31800, target: 56000 },
    { id: "run", kind: "run", label: "Run", unit: "mi", done: 9.7, target: 14, fine: true },
    { id: "ride", kind: "ride", label: "Bike", unit: "mi", done: 22, target: 40, fine: true },
    { id: "swim", kind: "swim", label: "Swim", unit: "m", done: 2400, target: 2000 },
    { id: "kcal", kind: "protein", label: "Calories", unit: "kcal", done: 8900, target: 16100 },
    { id: "protein", kind: "protein", label: "Protein", unit: "g", done: 560, target: 980 },
    { id: "carbs", kind: "protein", label: "Carbs", unit: "g", done: 905, target: 1750 },
    { id: "fat", kind: "protein", label: "Fat", unit: "g", done: 262, target: 490 },
  ],
};

export function GoalProgressLive() {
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

function LiveProgress() {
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
      { id: "run", kind: "run", label: "Run", unit: "mi", done: dist("run"), target: planned(p.run), fine: true },
      { id: "ride", kind: "ride", label: "Bike", unit: "mi", done: dist("ride"), target: planned(p.ride), fine: true },
      { id: "swim", kind: "swim", label: "Swim", unit: "m", done: dist("swim"), target: planned(p.swim) },
      { id: "kcal", kind: "protein", label: "Calories", unit: "kcal", done: food.kcal ?? 0, target: daily(g.kcal) },
      { id: "protein", kind: "protein", label: "Protein", unit: "g", done: food.protein ?? 0, target: daily(g.protein) },
      { id: "carbs", kind: "protein", label: "Carbs", unit: "g", done: food.carbs ?? 0, target: daily(g.carbs) },
      { id: "fat", kind: "protein", label: "Fat", unit: "g", done: food.fat ?? 0, target: daily(g.fat) },
    ];
  };

  return <ProgressPanel day={rowsFor("day")} week={rowsFor("week")} />;
}

function ProgressPanel({ day, week }: { day: Row[]; week: Row[] }) {
  const rows = day.map((d, i) => ({ d, w: week[i] })).filter(({ d, w }) => d.target || w.target);
  const count = (list: Row[]) => {
    const set = list.filter((r) => r.target);
    return { done: set.filter((r) => r.done >= r.target!).length, of: set.length };
  };
  const dayCount = count(day);
  const weekCount = count(week);

  if (rows.length === 0)
    return (
      <p className={styles.empty}>
        No goals set yet. <Link href="/goals/">Set your goals</Link> to see how much of each you&apos;ve done today and this week.
      </p>
    );

  return (
    <section className={styles.panel} aria-label="Goal progress">
      <div className={styles.head} aria-hidden="true">
        <span />
        <span className={styles.col}>
          Today <small>{dayCount.done}/{dayCount.of}</small>
        </span>
        <span className={styles.col}>
          This week <small>{weekCount.done}/{weekCount.of}</small>
        </span>
      </div>
      <ul className={styles.rows}>
        {rows.map(({ d, w }) => (
          <GoalRow key={d.id} d={d} w={w} />
        ))}
      </ul>
      <p className={styles.hint}>Tap a goal to see the numbers. Run, bike and swim targets come from your race plan on Goals.</p>
    </section>
  );
}

/** One goal: its name, then a bar for today and a bar for this week. A tap shows the numbers behind both. */
function GoalRow({ d, w }: { d: Row; w: Row }) {
  const [open, setOpen] = useState(false);
  const cell = (r: Row, when: string) => {
    if (!r.target) return <span className={styles.none}>No goal {when}</span>;
    const pct = Math.round((r.done / r.target) * 100);
    const met = pct >= 100;
    return (
      <span className={styles.cell} data-met={met || undefined}>
        <span className={styles.bar}>
          <span style={{ width: `${Math.min(100, pct)}%` }} />
        </span>
        <span className={styles.pct}>{met ? "Done!" : `${pct}%`}</span>
        {open && (
          <span className={styles.nums}>
            {num(r.done, r.fine)} of {num(r.target, r.fine)} {r.unit}
            {!met && ` · ${num(r.target - r.done, r.fine)} to go`}
          </span>
        )}
      </span>
    );
  };
  return (
    <li className={styles.row} data-kind={d.id}>
      <button type="button" className={styles.name} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className={styles.swatch} aria-hidden="true" />
        {d.label}
      </button>
      <span className={styles.cellWrap}>
        <span className="visually-hidden">Today: </span>
        {cell(d, "today")}
      </span>
      <span className={styles.cellWrap}>
        <span className="visually-hidden">This week: </span>
        {cell(w, "this week")}
      </span>
    </li>
  );
}
