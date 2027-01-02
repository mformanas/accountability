// Progress numbers for the Workout page's Stats tab, worked out only from what the logs record.
import { addDays, fromISO, toISO } from "./dates";
import { DistanceUnit, getExercise, Sport, UNITS, unitOf, WorkoutLog } from "./workouts";

const METRES: Record<DistanceUnit, number> = { mi: 1609.344, km: 1000, yd: 0.9144, m: 1 };
/** A distance from one unit to another (both of the same sport's units). */
export const convert = (n: number, from: DistanceUnit, to: DistanceUnit) => (from === to ? n : (n * METRES[from]) / METRES[to]);

/** Sunday that starts the week holding this date (the calendar's weeks start on Sunday too). */
export function weekStart(date: string) {
  const d = fromISO(date);
  d.setDate(d.getDate() - d.getDay());
  return toISO(d);
}

/** Current and best run of back-to-back days. The current run may end yesterday if today has nothing yet. */
export function streaks(days: Set<string>, today: string) {
  let current = 0;
  let cursor = days.has(today) ? today : addDays(today, -1);
  while (days.has(cursor)) {
    current++;
    cursor = addDays(cursor, -1);
  }
  let best = 0;
  for (const d of days) {
    if (days.has(addDays(d, -1))) continue; // only count from the first day of each run
    let run = 0;
    let c = d;
    while (days.has(c)) {
      run++;
      c = addDays(c, 1);
    }
    best = Math.max(best, run);
  }
  return { current, best };
}

/**
 * A workout's total time in minutes: the time saved with it, or, for a log of cardio only, its cardio minutes
 * added up (that's how long it took). Anything else without a saved time has none.
 */
export function workoutMinutes(l: WorkoutLog): number | undefined {
  if (l.minutes) return l.minutes;
  if (!l.items.length || !l.items.every((i) => getExercise(i.exerciseId)?.measure === "cardio" && i.minutes)) return undefined;
  return Math.round(l.items.reduce((n, i) => n + (i.minutes ?? 0) * (i.sets ?? 1), 0)) || undefined;
}

/** All-time distance for each sport, in its default unit (miles for running and riding, yards for swimming). */
export function distanceTotals(logs: WorkoutLog[]) {
  const totals: Record<Sport, number> = { run: 0, ride: 0, swim: 0 };
  for (const l of logs)
    for (const i of l.items) {
      const sport = getExercise(i.exerciseId)?.sport;
      const unit = unitOf(i);
      if (sport && unit && i.distance) totals[sport] += convert(i.distance, unit, UNITS[sport][0]);
    }
  return totals;
}

export function paceOf(sport: Sport, distance: number, minutes: number) {
  if (!distance || !minutes) return 0;
  if (sport === "ride") {
    const mph = distance / (minutes / 60);
    return mph > 0 && mph < 60 ? mph : 0;
  }
  const per = sport === "swim" ? minutes / (distance / 100) : minutes / distance;
  return per > 0 && per < (sport === "swim" ? 15 : 30) ? per : 0;
}

/** Five heart rate zones (the names Strava gives them, kept for older Strava workouts). */
export const HR_ZONES = ["Endurance", "Moderate", "Tempo", "Threshold", "Anaerobic"] as const;

/** Average of the last `size` values at each point (fewer at the start). Nulls are skipped. */
export function rollingAverage(values: (number | null)[], size: number): (number | null)[] {
  return values.map((_, i) => {
    const window = values.slice(Math.max(0, i - size + 1), i + 1).filter((v): v is number => v != null);
    return window.length ? window.reduce((a, b) => a + b, 0) / window.length : null;
  });
}
