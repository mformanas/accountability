"use client";

// Goals he sets on the Set goals page (Dec 28): a daily steps goal, weekly distance goals for running, biking and
// swimming, weekly leg / push / pull days and daily push-ups, pull-ups, squats and dead hang for workouts, and daily
// nutrients (calories, protein, carbs, fat). Saved per person in the settings tab under "goals" (JSON), beside the
// older "minimums", which stay as they are.
import { getStore } from "./store";
import { keepAndSend, keptSetting } from "./unsent";
import { isNewPerson, requireUser } from "./session";
import { bumpData } from "./changes";
import type { MoveKey } from "./racePlan";
import { distanceTotals } from "./workoutStats";
import { getExercise, type WorkoutItem, type WorkoutLog } from "./workouts";
import { isStepsCategory, type Category, type CheckIn } from "./store/types";

export type GoalKey =
  | "steps"
  | "legsWeek"
  | "pushWeek"
  | "pullWeek"
  | "pushups"
  | "pullups"
  | "squats"
  | "hangMin"
  | "runWeek"
  | "rideWeek"
  | "swimWeek"
  | "kcal"
  | "protein"
  | "carbs"
  | "fat";
export type Goals = Partial<Record<GoalKey, number>>;

/** Each goal: what it is called, its unit, and whether it is set per day or per week. */
export const GOAL_FIELDS: { key: GoalKey; label: string; unit: string; per: "day" | "week"; max: number }[] = [
  { key: "steps", label: "Steps", unit: "steps", per: "day", max: 200000 },
  { key: "legsWeek", label: "Leg days", unit: "days", per: "week", max: 7 },
  { key: "pushWeek", label: "Push days", unit: "days", per: "week", max: 7 },
  { key: "pullWeek", label: "Pull days", unit: "days", per: "week", max: 7 },
  { key: "pushups", label: "Push-ups", unit: "reps", per: "day", max: 5000 },
  { key: "pullups", label: "Pull-ups", unit: "reps", per: "day", max: 2000 },
  { key: "squats", label: "Squats", unit: "reps", per: "day", max: 5000 },
  { key: "hangMin", label: "Dead hang", unit: "min", per: "day", max: 600 },
  { key: "runWeek", label: "Running", unit: "mi", per: "week", max: 500 },
  { key: "rideWeek", label: "Biking", unit: "mi", per: "week", max: 2000 },
  { key: "swimWeek", label: "Swimming", unit: "m", per: "week", max: 100000 },
  { key: "kcal", label: "Calories", unit: "kcal", per: "day", max: 20000 },
  { key: "protein", label: "Protein", unit: "g", per: "day", max: 1000 },
  { key: "carbs", label: "Carbs", unit: "g", per: "day", max: 2000 },
  { key: "fat", label: "Fat", unit: "g", per: "day", max: 1000 },
];

/** The daily moves, in the order they show: the goal, the exercise one is logged as, and the amount the setup suggests. */
export const DAILY_MOVES: { key: MoveKey; exercise: string; label: string; unit: "reps" | "min"; suggest: number }[] = [
  { key: "pushups", exercise: "pushup", label: "Push-ups", unit: "reps", suggest: 20 },
  { key: "pullups", exercise: "pull-up", label: "Pull-ups", unit: "reps", suggest: 5 },
  { key: "squats", exercise: "squat", label: "Squats", unit: "reps", suggest: 30 },
  { key: "hangMin", exercise: "dead-hang", label: "Dead hang", unit: "min", suggest: 1 },
];

/** The weekly workout days start at what he asked for: two leg days, one push day, one pull day. Someone new has none. */
export const GOAL_DEFAULTS: Goals = { legsWeek: 2, pushWeek: 1, pullWeek: 1 };

export function cleanGoals(v: unknown): Goals {
  let o: unknown = v;
  try {
    if (typeof v === "string") o = JSON.parse(v);
  } catch {
    o = {};
  }
  const out: Goals = {};
  if (o && typeof o === "object")
    for (const f of GOAL_FIELDS) {
      const n = (o as Record<string, unknown>)[f.key];
      if (typeof n === "number" && n > 0 && n <= f.max) out[f.key] = n;
    }
  return out;
}

export async function loadGoals(): Promise<{ goals: Goals; saved: boolean }> {
  // A change not yet saved (kept on this device, lib/unsent.ts) wins over what the Sheet last had.
  const raw = keptSetting("goals") ?? (await getStore().getSetting(requireUser().id, "goals"));
  return raw ? { goals: cleanGoals(raw), saved: true } : { goals: isNewPerson() ? {} : { ...GOAL_DEFAULTS }, saved: false };
}

export async function saveGoals(g: Goals): Promise<void> {
  await keepAndSend("goals", JSON.stringify(cleanGoals(g)));
  bumpData();
}

// ---------------------------------------------------------------------------------------------------------
// Workouts: which days were leg, push or pull days, and the day's push-ups, pull-ups, squats and dead hang.

export type Split = "legs" | "push" | "pull";

const setsOf = (i: WorkoutItem) => i.setList?.length || i.sets || 1;
const repsOf = (i: WorkoutItem) =>
  i.setList?.length ? i.setList.reduce((s, x) => s + (x.reps ?? 0), 0) : (i.reps ?? 0) * (i.sets || 1);
const secondsOf = (i: WorkoutItem) =>
  i.setList?.length ? i.setList.reduce((s, x) => s + (x.seconds ?? 0), 0) : (i.seconds ?? 0) * (i.sets || 1) + (i.minutes ?? 0) * 60;

export function splitOf(exerciseId: string): Split | null {
  const e = getExercise(exerciseId);
  if (!e || e.id === "dead-hang") return null;
  if (e.group === "Legs") return "legs";
  if (e.group === "Chest" || e.group === "Shoulders") return "push";
  if (e.group === "Back") return "pull";
  if (e.group === "Arms") return /curl|chin|row/i.test(e.id + e.name) ? "pull" : "push";
  return null;
}

/**
 * A workout counts as a leg, push or pull day from the moves logged in it: a kind counts when it has at least
 * 3 sets and at least 40% of the workout's leg, push and pull sets. Workouts from Apple Health or Strava carry
 * no moves, so they can't be sorted this way.
 */
export function splitsOf(log: WorkoutLog): Set<Split> {
  const sets: Record<Split, number> = { legs: 0, push: 0, pull: 0 };
  for (const i of log.items) {
    const s = splitOf(i.exerciseId);
    if (s) sets[s] += setsOf(i);
  }
  const all = sets.legs + sets.push + sets.pull;
  return new Set((Object.keys(sets) as Split[]).filter((k) => sets[k] >= 3 && sets[k] >= all * 0.4));
}

/** Push-ups, pull-ups and squats (reps) and dead hang (minutes) logged in these workouts. */
export function dailyMoves(logs: WorkoutLog[]) {
  const out = { pushups: 0, pullups: 0, squats: 0, hangMin: 0 };
  for (const l of logs)
    for (const i of l.items) {
      if (/pushup/.test(i.exerciseId)) out.pushups += repsOf(i);
      else if (/pull-up|chin-up/.test(i.exerciseId)) out.pullups += repsOf(i);
      else if (/squat/.test(i.exerciseId)) out.squats += repsOf(i);
      else if (i.exerciseId === "dead-hang") out.hangMin += secondsOf(i) / 60;
    }
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Progress for a period.

export type HabitGoalKind = "steps" | "workouts" | "run" | "ride" | "swim" | "protein";

export type GoalData = {
  categories: Category[];
  checkIns: CheckIn[];
  logs: WorkoutLog[];
  /** Apple Health daily rows (date, metric, value), for nutrients. */
  healthDaily?: Record<string, string>[];
};

/** What was done for one habit over [from, today], by goal key. */
export function goalDone(kind: HabitGoalKind, from: string, today: string, data: GoalData): Partial<Record<GoalKey, number>> {
  const inRange = (d: string) => d >= from && d <= today;
  const done: Partial<Record<GoalKey, number>> = {};
  if (kind === "steps") {
    const ids = new Set(data.categories.filter((c) => isStepsCategory(c.name)).map((c) => c.id));
    done.steps = data.checkIns.filter((r) => ids.has(r.categoryId) && inRange(r.date)).reduce((s, r) => s + (typeof r.value === "number" ? r.value : 0), 0);
  } else if (kind === "run" || kind === "ride" || kind === "swim") {
    const t = distanceTotals(data.logs.filter((l) => !l.open && inRange(l.date)));
    done[`${kind}Week` as GoalKey] = t[kind];
  } else if (kind === "workouts") {
    const logs = data.logs.filter((l) => !l.open && inRange(l.date));
    const days: Record<Split, Set<string>> = { legs: new Set(), push: new Set(), pull: new Set() };
    for (const l of logs) for (const s of splitsOf(l)) days[s].add(l.date);
    done.legsWeek = days.legs.size;
    done.pushWeek = days.push.size;
    done.pullWeek = days.pull.size;
    Object.assign(done, dailyMoves(logs));
  } else if (kind === "protein") {
    const sum = (metric: string) =>
      (data.healthDaily ?? []).filter((r) => r.metric === metric && r.date && inRange(r.date)).reduce((s, r) => s + (Number(r.value) || 0), 0);
    done.kcal = sum("dietary_energy");
    done.carbs = sum("carbs");
    done.fat = sum("fat");
    // Protein: Apple Health's number for a day, or the grams logged in the app on days Health has none.
    const healthDays = new Set((data.healthDaily ?? []).filter((r) => r.metric === "protein" && inRange(r.date)).map((r) => r.date));
    const ids = new Set(data.categories.filter((c) => /protein/i.test(c.name)).map((c) => c.id));
    const logged = data.checkIns
      .filter((r) => ids.has(r.categoryId) && inRange(r.date) && !healthDays.has(r.date))
      .reduce((s, r) => s + (typeof r.value === "number" ? r.value : 0), 0);
    done.protein = sum("protein") + logged;
  }
  return done;
}

