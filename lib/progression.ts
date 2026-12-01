// Progressive overload helpers: what you did last time for an exercise, and a small next step.
import { getExercise, WorkoutItem, WorkoutLog } from "./workouts";

/** Reps to reach before adding weight (double progression: add reps, then weight). */
export const TOP_REPS = 12;
/** Reps to drop back to after a weight increase. */
const RESET_REPS = 8;
const WEIGHT_STEP = 5;
const SECONDS_STEP = 5;

export type LastTime = { date: string; item: WorkoutItem };

const NUMBER_KEYS = ["sets", "reps", "seconds", "minutes", "weight", "distance", "elevation"] as const;

/** The newest logged entry of each exercise. Logs come newest first. */
export function lastTimes(logs: WorkoutLog[]): Map<string, LastTime> {
  const out = new Map<string, LastTime>();
  for (const l of logs) {
    for (const item of l.items) if (!out.has(item.exerciseId)) out.set(item.exerciseId, { date: l.date, item });
  }
  return out;
}

/** Only the numbers, so a logged item can be laid over a favorite's item without losing its load or note. */
export function numbersOf(i: WorkoutItem): Partial<WorkoutItem> {
  const n: Partial<WorkoutItem> = {};
  for (const k of NUMBER_KEYS) if (i[k] !== undefined) n[k] = i[k];
  if (i.unit !== undefined) n.unit = i.unit;
  return n;
}

/**
 * Starting numbers for a session: the last logged numbers for that exercise, else the favorite's own.
 * Weight carries over only when it was logged, so a guided routine's "Two 25 lb dumbbells" still shows.
 */
export function prefill(items: WorkoutItem[], last: Map<string, LastTime>): WorkoutItem[] {
  return items.map((i) => {
    const prev = last.get(i.exerciseId);
    return prev ? { ...i, ...numbersOf(prev.item) } : { ...i };
  });
}

/**
 * One small step up from last time, or null when there's nothing sensible to suggest.
 * Reps go up by one until TOP_REPS; then the weight goes up 5 lb and reps drop to 8.
 * Timed moves add 5 seconds. Cardio gets no suggestion.
 */
export function nextStep(last: WorkoutItem): WorkoutItem | null {
  const measure = getExercise(last.exerciseId)?.measure;
  if (measure === "cardio") return null;
  if (measure === "time") return last.seconds ? { ...last, seconds: last.seconds + SECONDS_STEP } : null;
  if (!last.reps) return null;
  if (last.weight && last.reps >= TOP_REPS) return { ...last, weight: last.weight + WEIGHT_STEP, reps: RESET_REPS };
  return { ...last, reps: last.reps + 1 };
}

/** True when the session numbers already match the suggestion. */
export function sameNumbers(a: WorkoutItem, b: WorkoutItem) {
  return NUMBER_KEYS.every((k) => (a[k] ?? 0) === (b[k] ?? 0));
}

/** "Nov 28" from YYYY-MM-DD, without time zone shifts. */
export function shortDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
}
