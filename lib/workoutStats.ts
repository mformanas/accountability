// Progress numbers for the Workout page's Stats tab, worked out only from what the logs record.
import { addDays, fromISO, toISO } from "./dates";
import {
  cardioExtras,
  describeItem,
  DistanceUnit,
  elevationUnit,
  getExercise,
  setsOf,
  workingSets,
  Sport,
  UNITS,
  unitOf,
  WorkoutItem,
  WorkoutLog,
} from "./workouts";

const METRES: Record<DistanceUnit, number> = { mi: 1609.344, km: 1000, yd: 0.9144, m: 1 };
/** A distance from one unit to another (both of the same sport's units). */
export const convert = (n: number, from: DistanceUnit, to: DistanceUnit) => (from === to ? n : (n * METRES[from]) / METRES[to]);
/** Elevation follows the distance unit: feet with mi or yd, metres with km or m. */
const convertElevation = (n: number, from: DistanceUnit, to: DistanceUnit) => {
  const a = elevationUnit(from);
  const b = elevationUnit(to);
  return a === b ? n : a === "ft" ? n * 0.3048 : n / 0.3048;
};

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

/** Workout days in each of the last `count` weeks, oldest first. */
export function daysPerWeek(days: Set<string>, today: string, count: number) {
  const thisWeek = weekStart(today);
  return Array.from({ length: count }, (_, i) => {
    const start = addDays(thisWeek, (i - count + 1) * 7);
    let n = 0;
    for (let k = 0; k < 7; k++) if (days.has(addDays(start, k))) n++;
    return { start, days: n };
  });
}

/** How many sets an exercise counts for: its sets (a set and its drops count once), or one when it was logged without any (cardio). */
const setCount = (i: WorkoutItem) => workingSets(setsOf(i)).length || (i.sets ?? 1);

export type GroupStat = {
  group: string;
  /** Estimated minutes: see muscleGroupStats. */
  minutes: number;
  /** Days with at least one exercise for this group. */
  days: number;
  sets: number;
  /** Reps × pounds over every set, drops included. */
  volume: number;
  /** Last day this group was trained. */
  last: string;
  exercises: { id: string; minutes: number; days: number; sets: number }[];
};

/**
 * Per muscle group: time, days trained, sets, volume and the last day it was trained.
 *
 * Time is an estimate, because a workout keeps one total time, not one per exercise. Cardio exercises with
 * minutes count those minutes. The rest of a workout's total time is shared among its other exercises by how many
 * sets each had. A workout without a total time adds only its cardio minutes.
 */
export function muscleGroupStats(logs: WorkoutLog[]): GroupStat[] {
  type Acc = { minutes: number; days: Set<string>; sets: number; volume: number; last: string; ex: Map<string, { minutes: number; days: Set<string>; sets: number }> };
  const groups = new Map<string, Acc>();
  const add = (i: WorkoutItem, date: string, minutes: number) => {
    const group = getExercise(i.exerciseId)?.group ?? "Other";
    const g = groups.get(group) ?? { minutes: 0, days: new Set(), sets: 0, volume: 0, last: date, ex: new Map() };
    const sets = setCount(i);
    g.minutes += minutes;
    g.days.add(date);
    g.sets += sets;
    for (const set of setsOf(i)) if (set.weight && set.reps) g.volume += set.reps * set.weight;
    if (date > g.last) g.last = date;
    const e = g.ex.get(i.exerciseId) ?? { minutes: 0, days: new Set<string>(), sets: 0 };
    e.minutes += minutes;
    e.days.add(date);
    e.sets += sets;
    g.ex.set(i.exerciseId, e);
    groups.set(group, g);
  };
  for (const l of logs) {
    const cardioMin = (i: WorkoutItem) => (getExercise(i.exerciseId)?.measure === "cardio" && i.minutes ? i.minutes * (i.sets ?? 1) : 0);
    const cardioTotal = l.items.reduce((n, i) => n + cardioMin(i), 0);
    const rest = l.items.filter((i) => !cardioMin(i));
    const restSets = rest.reduce((n, i) => n + setCount(i), 0);
    const left = Math.max(0, (workoutMinutes(l) ?? 0) - cardioTotal);
    for (const i of l.items) {
      const c = cardioMin(i);
      add(i, l.date, c || (restSets ? (left * setCount(i)) / restSets : 0));
    }
  }
  return [...groups].map(([group, g]) => ({
    group,
    minutes: g.minutes,
    days: g.days.size,
    sets: g.sets,
    volume: g.volume,
    last: g.last,
    exercises: [...g.ex].map(([id, e]) => ({ id, minutes: e.minutes, days: e.days.size, sets: e.sets })),
  }));
}

/** How often each workout was done, by its name. */
export function workoutCounts(logs: WorkoutLog[]) {
  const totals = new Map<string, { label: string; value: number; guided: boolean }>();
  for (const l of logs) {
    const key = l.name.toLowerCase();
    const row = totals.get(key) ?? { label: l.name, value: 0, guided: l.mode === "quick" };
    row.value++;
    totals.set(key, row);
  }
  return [...totals.values()].sort((a, b) => b.value - a.value);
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

/** Time across all workouts: total and average of those with a time, and the cardio minutes logged. */
export function timeTotals(logs: WorkoutLog[]) {
  let total = 0;
  let timed = 0;
  let cardio = 0;
  for (const l of logs) {
    const m = workoutMinutes(l);
    if (m) {
      total += m;
      timed++;
    }
    for (const i of l.items) if (i.minutes) cardio += i.minutes * (i.sets ?? 1);
  }
  return { total, timed, average: timed ? Math.round(total / timed) : 0, cardio };
}

/** Workout minutes in each of the last `count` weeks (Sunday weeks), oldest first, with how many workouts had a time. */
export function minutesPerWeek(logs: WorkoutLog[], today: string, count: number) {
  const thisWeek = weekStart(today);
  const weeks = Array.from({ length: count }, (_, i) => ({ start: addDays(thisWeek, (i - count + 1) * 7), minutes: 0, timed: 0 }));
  const byStart = new Map(weeks.map((w) => [w.start, w]));
  for (const l of logs) {
    const m = workoutMinutes(l);
    const w = m ? byStart.get(weekStart(l.date)) : undefined;
    if (w && m) {
      w.minutes += m;
      w.timed++;
    }
  }
  return weeks;
}

/**
 * Average heart rate across cardio logged in the last `days` days (today included), weighted by each item's
 * minutes when it has them, with how many items had a heart rate. Null when none did.
 */
export function cardioHeartRate(logs: WorkoutLog[], today: string, days = 30) {
  const from = addDays(today, -(days - 1));
  let sum = 0;
  let weight = 0;
  let count = 0;
  for (const l of logs) {
    if (l.date < from || l.date > today) continue;
    for (const i of l.items) {
      if (!i.hrAvg || getExercise(i.exerciseId)?.measure !== "cardio") continue;
      const w = i.minutes || 1;
      sum += i.hrAvg * w;
      weight += w;
      count++;
    }
  }
  return count ? { bpm: Math.round(sum / weight), count } : null;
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

/** Exercises that appear in the logs: most logged first, then ones with a weight logged, then by name. */
export function loggedExercises(logs: WorkoutLog[]) {
  const counts = new Map<string, number>();
  const weighted = new Set<string>();
  for (const l of logs) {
    for (const id of new Set(l.items.map((i) => i.exerciseId))) counts.set(id, (counts.get(id) ?? 0) + 1);
    for (const i of l.items) if (i.weight) weighted.add(i.exerciseId);
  }
  return [...counts]
    .map(([id, sessions]) => ({ id, name: getExercise(id)?.name ?? id, sessions, weighted: weighted.has(id) }))
    .sort((a, b) => b.sessions - a.sessions || Number(b.weighted) - Number(a.weighted) || a.name.localeCompare(b.name));
}

export type Metric = "weight" | "volume" | "reps" | "seconds" | "distance" | "minutes" | "hr" | "power" | "calories";

export const METRIC_LABEL: Record<Metric, string> = {
  weight: "Top weight (lb)",
  volume: "Volume (reps × lb)",
  reps: "Total reps",
  seconds: "Total time (seconds)",
  distance: "Total distance",
  minutes: "Total minutes",
  hr: "Avg heart rate (bpm)",
  power: "Avg power (W)",
  calories: "Calories (kcal)",
};

/** Cardio numbers a chart can switch to, in the order offered. */
export const CARDIO_METRICS: Metric[] = ["distance", "minutes", "hr", "power", "calories"];

export type Session = {
  date: string;
  /** What was logged that day, e.g. "3 × 12", "45 lb", "Two 15 lb dumbbells". */
  detail: string;
  topWeight: number;
  /** Reps × weight added up over every set that has both. */
  volume: number;
  /** The highest effort (RPE) logged on any set that day, 0 when none was logged. */
  topEffort: number;
  reps: number;
  seconds: number;
  minutes: number;
  /** In the history's distance unit. */
  distance: number;
  /** In the elevation unit that goes with the history's distance unit. */
  elevation: number;
  /** Average heart rate and power that day (weighted by minutes when more than one entry), 0 when none. */
  hr: number;
  power: number;
  calories: number;
};

/** One row per day the exercise was logged, oldest first, plus which number best shows its progress. */
export function exerciseHistory(logs: WorkoutLog[], exerciseId: string) {
  const byDate = new Map<string, Session>();
  // Distances show in the unit used most recently (logs come newest first), so km stays km.
  const sport = getExercise(exerciseId)?.sport;
  let unit: DistanceUnit | undefined;
  if (sport) {
    for (const l of logs) {
      const i = l.items.find((x) => x.exerciseId === exerciseId && x.distance);
      if (i) {
        unit = unitOf(i);
        break;
      }
    }
    unit ??= UNITS[sport][0];
  }
  const avgs = new Map<string, [number, number]>();
  for (const l of logs)
    for (const i of l.items) {
      if (i.exerciseId !== exerciseId) continue;
      const s =
        byDate.get(l.date) ?? {
          date: l.date,
          detail: "",
          topWeight: 0,
          volume: 0,
          topEffort: 0,
          reps: 0,
          seconds: 0,
          minutes: 0,
          distance: 0,
          elevation: 0,
          hr: 0,
          power: 0,
          calories: 0,
        };
      // Set by set, so a heavier last set or fewer reps on the way down count as done.
      const list = setsOf(i);
      for (const set of list) {
        if (set.weight) s.topWeight = Math.max(s.topWeight, set.weight);
        if (set.weight && set.reps) s.volume += set.reps * set.weight;
        if (set.reps) s.reps += set.reps;
        if (set.seconds) s.seconds += set.seconds;
        if (set.effort) s.topEffort = Math.max(s.topEffort, set.effort);
      }
      if (!list.length && i.weight) s.topWeight = Math.max(s.topWeight, i.weight);
      if (i.minutes) s.minutes += setCount(i) * i.minutes;
      const from = unitOf(i);
      if (unit && from && i.distance) s.distance += convert(i.distance, from, unit);
      if (unit && from && i.elevation) s.elevation += convertElevation(i.elevation, from, unit);
      const w = i.minutes || 1;
      if (i.hrAvg) {
        const acc = (avgs.get(`${l.date}|hr`) ?? [0, 0]) as [number, number];
        avgs.set(`${l.date}|hr`, [acc[0] + i.hrAvg * w, acc[1] + w]);
        s.hr = Math.round((acc[0] + i.hrAvg * w) / (acc[1] + w));
      }
      if (i.powerAvg) {
        const acc = (avgs.get(`${l.date}|power`) ?? [0, 0]) as [number, number];
        avgs.set(`${l.date}|power`, [acc[0] + i.powerAvg * w, acc[1] + w]);
        s.power = Math.round((acc[0] + i.powerAvg * w) / (acc[1] + w));
      }
      if (i.calories) s.calories += i.calories;
      const text = [describeItem(i), ...cardioExtras(i), i.load].filter(Boolean).join(", ");
      s.detail = [s.detail, text].filter(Boolean).join("; ");
      byDate.set(l.date, s);
    }
  const sessions = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  const metric: Metric | null = sessions.some((s) => s.topWeight)
    ? "weight"
    : sessions.some((s) => s.reps)
      ? "reps"
      : sessions.some((s) => s.seconds)
        ? "seconds"
        : sessions.some((s) => s.distance)
          ? "distance"
          : sessions.some((s) => s.minutes)
            ? "minutes"
            : null;
  // Cardio can chart any number it has; the picker offers these.
  const metrics: Metric[] = (getExercise(exerciseId)?.measure === "cardio" ? CARDIO_METRICS : (["weight", "volume", "reps"] as Metric[])).filter(
    (m) => sessions.some((s) => metricValue(s, m) > 0),
  );
  return { sessions, metric, metrics, unit };
}

export const metricValue = (s: Session, m: Metric) =>
  m === "weight"
    ? s.topWeight
    : m === "volume"
      ? s.volume
      : m === "reps"
      ? s.reps
      : m === "seconds"
        ? s.seconds
        : m === "distance"
          ? s.distance
          : m === "hr"
            ? s.hr
            : m === "power"
              ? s.power
              : m === "calories"
                ? s.calories
                : s.minutes;

// ---------------------------------------------------------------------------------------------------------
// Trends and cardio progress.

/** One run, ride or swim, in its sport's default unit (miles, or yards for swimming). */
export type CardioActivity = {
  date: string;
  exerciseId: string;
  distance: number;
  minutes: number;
  /** Minutes per mile for running, minutes per 100 yd for swimming, mph for riding. 0 when time or distance is missing. */
  pace: number;
  hr: number;
  /** Seconds in heart rate zones 1 to 5, from Apple Health (or an older Strava sync). */
  zones?: number[];
};

export const SPORT_NAME: Record<Sport, { noun: string; verb: string; plural: string }> = {
  run: { noun: "run", verb: "Running", plural: "runs" },
  ride: { noun: "ride", verb: "Biking", plural: "rides" },
  swim: { noun: "swim", verb: "Swimming", plural: "swims" },
};

/** Riding is measured as speed (higher is better); running and swimming as pace (lower is better). */
export const higherIsBetter = (sport: Sport) => sport === "ride";

/** Shortest outing that counts for a fastest-pace record, so a 0.2 mi jog doesn't set one. */
const PACE_RECORD_MIN: Record<Sport, number> = { run: 1, ride: 3, swim: 200 };

export function paceOf(sport: Sport, distance: number, minutes: number) {
  if (!distance || !minutes) return 0;
  if (sport === "ride") {
    const mph = distance / (minutes / 60);
    return mph > 0 && mph < 60 ? mph : 0;
  }
  const per = sport === "swim" ? minutes / (distance / 100) : minutes / distance;
  return per > 0 && per < (sport === "swim" ? 15 : 30) ? per : 0;
}

/** Every logged outing of a sport, oldest first. */
export function cardioActivities(logs: WorkoutLog[], sport: Sport): CardioActivity[] {
  const out: CardioActivity[] = [];
  const unit = UNITS[sport][0];
  for (const l of logs)
    for (const i of l.items) {
      if (getExercise(i.exerciseId)?.sport !== sport) continue;
      const from = unitOf(i);
      const distance = from && i.distance ? convert(i.distance, from, unit) : 0;
      const minutes = i.minutes ?? 0;
      if (!distance && !minutes) continue;
      out.push({ date: l.date, exerciseId: i.exerciseId, distance, minutes, pace: paceOf(sport, distance, minutes), hr: i.hrAvg ?? 0,
        ...(validZones(i.hrZones) ? { zones: i.hrZones } : {}) });
    }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Five heart rate zones (the names Strava gives them, kept for older Strava workouts). */
export const HR_ZONES = ["Endurance", "Moderate", "Tempo", "Threshold", "Anaerobic"] as const;

const validZones = (z: unknown): z is number[] =>
  Array.isArray(z) && z.length === 5 && z.every((x) => typeof x === "number" && x >= 0) && z.some((x) => x > 0);

/** Seconds in each zone, added up over the outings that have zones. */
export function zoneTotals(list: { zones?: number[] }[]) {
  const totals = [0, 0, 0, 0, 0];
  for (const a of list) a.zones?.forEach((s, i) => (totals[i] += s));
  return totals;
}

/** What a workout counts as in Time in heart rate zones: one of the sports, other cardio (a walk), or strength. */
export type ZoneKind = Sport | "cardio" | "strength";

export const zoneKindOf = (exerciseId: string): ZoneKind => {
  const ex = getExercise(exerciseId);
  if (exerciseId === "strength-session") return "strength";
  return ex?.sport ?? (ex?.measure === "cardio" ? "cardio" : "strength");
};

/** One logged exercise that has heart rate zones, oldest first. distance is in the sport's own unit, 0 for other kinds. */
export type ZoneEntry = { date: string; exerciseId: string; kind: ZoneKind; zones: number[]; distance: number; minutes: number };

export function zoneEntries(logs: WorkoutLog[]): ZoneEntry[] {
  const out: ZoneEntry[] = [];
  for (const l of logs)
    for (const i of l.items) {
      if (!validZones(i.hrZones)) continue;
      const kind = zoneKindOf(i.exerciseId);
      let distance = 0;
      if (kind === "run" || kind === "ride" || kind === "swim") {
        const from = unitOf(i);
        distance = from && i.distance ? convert(i.distance, from, UNITS[kind][0]) : 0;
      }
      out.push({ date: l.date, exerciseId: i.exerciseId, kind, zones: i.hrZones, distance, minutes: i.minutes ?? 0 });
    }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Sports with at least one logged outing, in a fixed order. */
export function sportsLogged(logs: WorkoutLog[]): Sport[] {
  const seen = new Set<Sport>();
  for (const l of logs) for (const i of l.items) {
    const s = getExercise(i.exerciseId)?.sport;
    if (s && (i.distance || i.minutes)) seen.add(s);
  }
  return (["run", "ride", "swim"] as Sport[]).filter((s) => seen.has(s));
}

/** Average pace over a set of outings, weighted by distance (total time over total distance). 0 when none have both. */
export function averagePace(sport: Sport, list: CardioActivity[]) {
  const timed = list.filter((a) => a.pace > 0);
  const d = timed.reduce((n, a) => n + a.distance, 0);
  const m = timed.reduce((n, a) => n + a.minutes, 0);
  return paceOf(sport, d, m);
}

export type Period = { start: string; end: string };

/** The last `count` Sunday weeks, oldest first, the last one holding today. */
export function lastWeeks(today: string, count: number): Period[] {
  const thisWeek = weekStart(today);
  return Array.from({ length: count }, (_, i) => {
    const start = addDays(thisWeek, (i - count + 1) * 7);
    return { start, end: addDays(start, 6) };
  });
}

/** The last `count` calendar months, oldest first, the last one holding today. */
export function lastMonths(today: string, count: number): Period[] {
  const t = fromISO(today);
  return Array.from({ length: count }, (_, i) => {
    const first = new Date(t.getFullYear(), t.getMonth() - (count - 1 - i), 1);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    return { start: toISO(first), end: toISO(last) };
  });
}

/** Adds up a number per period. */
export function perPeriod<T extends { date: string }>(items: T[], periods: Period[], value: (t: T) => number) {
  const totals = periods.map(() => 0);
  for (const it of items) {
    const k = periods.findIndex((p) => it.date >= p.start && it.date <= p.end);
    if (k >= 0) totals[k] += value(it);
  }
  return totals;
}

/** Average of the last `size` values at each point (fewer at the start). Nulls are skipped. */
export function rollingAverage(values: (number | null)[], size: number): (number | null)[] {
  return values.map((_, i) => {
    const window = values.slice(Math.max(0, i - size + 1), i + 1).filter((v): v is number => v != null);
    return window.length ? window.reduce((a, b) => a + b, 0) / window.length : null;
  });
}

/** Records for one sport: longest outing, fastest pace (over a sensible minimum distance) and biggest week. */
export function cardioRecords(sport: Sport, list: CardioActivity[]) {
  const longest = list.reduce<CardioActivity | null>((a, b) => (!a || b.distance > a.distance ? b : a), null);
  const better = (a: number, b: number) => (higherIsBetter(sport) ? a > b : a < b);
  const fastest = list
    .filter((a) => a.pace > 0 && a.distance >= PACE_RECORD_MIN[sport])
    .reduce<CardioActivity | null>((a, b) => (!a || better(b.pace, a.pace) ? b : a), null);
  const weeks = new Map<string, number>();
  for (const a of list) weeks.set(weekStart(a.date), (weeks.get(weekStart(a.date)) ?? 0) + a.distance);
  let bestWeek: { start: string; distance: number } | null = null;
  for (const [start, distance] of weeks) if (!bestWeek || distance > bestWeek.distance) bestWeek = { start, distance };
  return { longest: longest && longest.distance > 0 ? longest : null, fastest, bestWeek: bestWeek && bestWeek.distance > 0 ? bestWeek : null };
}

/** Workout minutes per calendar day, for the consistency calendar (a ticked day with no log counts with 0 minutes). */
export function minutesByDay(logs: WorkoutLog[]) {
  const out = new Map<string, number>();
  for (const l of logs) out.set(l.date, (out.get(l.date) ?? 0) + (workoutMinutes(l) ?? 0));
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Run categories in Cardio progress.

/**
 * Run categories by distance, named for the race distance nearest them. Every run falls in exactly one, so
 * the counts add up: under 3 mi, 3 to 5 mi (5K), 5 to 9 mi (10K), 9 to 20 mi (half marathon), 20 mi and up.
 */
/** short is the name in the Distance dropdown, where room is tight. */
export const RUN_BANDS = [
  { id: "short", label: "Under 5K", short: "Short", noun: "short run", plural: "short runs", range: "under 3 mi", min: 0, max: 3 },
  { id: "5k", label: "5K", short: "5K", noun: "5K run", plural: "5K runs", range: "3 to 5 mi", min: 3, max: 5 },
  { id: "10k", label: "10K", short: "10K", noun: "10K run", plural: "10K runs", range: "5 to 9 mi", min: 5, max: 9 },
  { id: "half", label: "Half marathon", short: "Half", noun: "half-marathon run", plural: "half-marathon runs", range: "9 to 20 mi", min: 9, max: 20 },
  { id: "full", label: "Marathon", short: "Marathon", noun: "marathon run", plural: "marathon runs", range: "20 mi and up", min: 20, max: Infinity },
] as const;
export type RunBand = (typeof RUN_BANDS)[number];

/** The category a run of this many miles falls in. */
export const runBand = (miles: number) => RUN_BANDS.find((b) => miles >= b.min && miles < b.max) ?? RUN_BANDS[0];
