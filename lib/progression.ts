// Progressive overload helpers: what you did last time for an exercise, and a small next step.
import { getExercise, SetEntry, setsOf, withSets, WorkoutItem, WorkoutLog } from "./workouts";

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
  // Always present, so laying an older log (no set list) over a favorite clears the favorite's own sets.
  // Effort is how one session felt, so it isn't carried into the next one.
  n.setList = i.setList?.map(({ effort: _, ...s }) => ({ ...s }));
  // Same for drop set or pyramid, so a straight-set log clears a favorite's old style.
  n.style = i.style;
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
 * The same item with every weight box empty, for a favorite started fresh: the weight is typed on the day, with
 * last time's weights shown faintly in the boxes (weightsOf) as a guide.
 */
export function withoutWeights(i: WorkoutItem): WorkoutItem {
  const { weight: _, ...rest } = i;
  const list = setsOf(i);
  return list.length ? withSets(rest, list.map(({ weight: _w, ...s }) => s)) : rest;
}

/** Each set's weight (pounds), in order, for the faint guide numbers in the weight boxes. */
export function weightsOf(i: WorkoutItem | undefined): (number | undefined)[] {
  if (!i) return [];
  const list = setsOf(i);
  return list.length ? list.map((s) => s.weight) : i.weight ? [i.weight] : [];
}

/**
 * One small step up from last time, or null when there's nothing sensible to suggest.
 * Sets at the same weight move together (double progression): each set below TOP_REPS gets one more rep,
 * and once every set at that weight reaches TOP_REPS they all go up 5 lb and back to 8 reps.
 * Sets at different weights (a pyramid) each follow that rule on their own.
 * Drops stay as they were (they're taken to failure) and don't count toward topping out a weight.
 * Timed moves add 5 seconds a set. Cardio gets no suggestion.
 */
export function nextStep(last: WorkoutItem): WorkoutItem | null {
  const measure = getExercise(last.exerciseId)?.measure;
  if (measure === "cardio") return null;
  const timed = measure === "time";
  // The suggestion is numbers only; effort is logged fresh each time.
  const list = setsOf(last).map(({ effort: _, ...s }) => s);
  if (!list.some((s) => (timed ? s.seconds : s.reps))) return null;
  if (timed)
    return withSets(last, list.map((s) => (s.seconds && !s.drop ? { ...s, seconds: s.seconds + SECONDS_STEP } : s)));
  const topped = new Map<number, boolean>();
  for (const s of list) {
    if (s.drop) continue;
    const w = s.weight ?? 0;
    topped.set(w, (topped.get(w) ?? true) && (s.reps ?? 0) >= TOP_REPS);
  }
  const next = list.map((s): SetEntry => {
    if (!s.reps || s.drop) return s;
    if (s.weight && topped.get(s.weight)) return { ...s, weight: s.weight + WEIGHT_STEP, reps: RESET_REPS };
    return s.reps < TOP_REPS ? { ...s, reps: s.reps + 1 } : s;
  });
  // Bodyweight sets already at the top still get a rep, so there's always a step to take.
  const moved = next.some((s, i) => s !== list[i]);
  return withSets(last, moved ? next : list.map((s) => (s.reps && !s.drop ? { ...s, reps: s.reps + 1 } : s)));
}

/** True when the session numbers already match the suggestion, set by set. */
export function sameNumbers(a: WorkoutItem, b: WorkoutItem) {
  const sa = setsOf(a);
  const sb = setsOf(b);
  if (sa.length !== sb.length) return false;
  const same = (x: SetEntry, y: SetEntry) =>
    (x.reps ?? 0) === (y.reps ?? 0) &&
    (x.seconds ?? 0) === (y.seconds ?? 0) &&
    (x.weight ?? 0) === (y.weight ?? 0) &&
    !x.drop === !y.drop;
  if (!sa.every((s, i) => same(s, sb[i]))) return false;
  return (["minutes", "distance", "elevation"] as const).every((k) => (a[k] ?? 0) === (b[k] ?? 0));
}

/** "Nov 28" from YYYY-MM-DD, without time zone shifts. */
export function shortDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
}
