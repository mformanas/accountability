// Numbers for one habit's own stats page (tap a card under Your habits on Home). Pure functions, no loading.
import { logSource, type EntrySource } from "./entrySource";
import { addDays, fromISO, toISO, todayISO } from "./dates";
import { convert, paceOf, weekStart, workoutMinutes } from "./workoutStats";
import { elevationUnit, getExercise, type Sport, UNITS, unitOf, type WorkoutItem, type WorkoutLog } from "./workouts";

/** Which page a card opens: one of the workout cards, or an item's own numbers or days. */
export type HabitView = "workouts" | Sport | "amount" | "days";

export type StatsRange = "day" | "week" | "month" | "year" | "all";
export const STATS_RANGES: { id: StatsRange; label: string }[] = [
  { id: "day", label: "Day" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "year", label: "Year" },
  { id: "all", label: "All" },
];

/** The address of a habit's stats page. Home's Day switch opens the week. */
export function habitHref(categoryId: string, view: HabitView | null, range: string) {
  const r = STATS_RANGES.some((x) => x.id === range) ? range : "week";
  return `/habit/?id=${encodeURIComponent(categoryId)}${view && view !== "amount" && view !== "days" ? `&view=${view}` : ""}&range=${r}`;
}

/** What the page covers: start to today, the same stretch before it to compare with, and words for both. */
export type Window = {
  range: StatsRange;
  start: string;
  end: string;
  /** "this week", "this month", "this year", "since March 2026". */
  within: string;
  prev?: { start: string; end: string; words: string };
  /** Days from start to today, both counted. */
  days: number;
};

/**
 * Dec 31 (his answer): Year means the last 12 months, ending today, not the calendar year. The 12 months are whole
 * months: this month so far and the 11 before it, one bar each.
 */
const monthName = (d: string) => fromISO(d).toLocaleDateString(undefined, { month: "short", year: "numeric" });
/** The first day of the 12 months that end in d's month. */
export function yearStart(d: string) {
  const t = fromISO(d);
  return toISO(new Date(t.getFullYear(), t.getMonth() - 11, 1));
}
/** The same date a year before (Feb 29 becomes Feb 28). */
function yearBefore(d: string) {
  const t = fromISO(d);
  return toISO(new Date(t.getFullYear() - 1, t.getMonth(), Math.min(t.getDate(), new Date(t.getFullYear() - 1, t.getMonth() + 1, 0).getDate())));
}
/** "Last 12 months", or "Feb 2025 to Jan 2026" for an earlier stretch. */
export function yearLabel(d: string, today: string) {
  return d.slice(0, 7) === today.slice(0, 7) ? "Last 12 months" : `${monthName(yearStart(d))} to ${monthName(d)}`;
}

const daysBetween = (a: string, b: string) => Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86_400_000);

/**
 * The stats window for a range. Jan 1: the window keeps its "before" period only when the records (from `first`)
 * reach back to that period's start, give or take a tenth of it, so "up 908% on the 12 months before" never
 * compares a full year against a few weeks of tracking.
 */
export function windowFor(range: StatsRange, today: string, first: string): Window {
  const w = rawWindow(range, today, first);
  if (!w.prev) return w;
  const slack = Math.floor((daysBetween(w.prev.start, w.prev.end) + 1) / 10);
  if (!first || daysBetween(w.prev.start, first) > slack) return { ...w, prev: undefined };
  return w;
}

function rawWindow(range: StatsRange, today: string, first: string): Window {
  const t = fromISO(today);
  // Dec 29 (his call): one day. `today` is the day picked (the page can step back through days).
  if (range === "day") {
    const words = fromISO(today).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
    return { range, start: today, end: today, within: `on ${words}`, prev: { start: addDays(today, -1), end: addDays(today, -1), words: "the day before" }, days: 1 };
  }
  if (range === "week") {
    const start = weekStart(today);
    return {
      range,
      start,
      end: today,
      within: weekStart(todayISO()) === start ? "this week" : `the week of ${fromISO(start).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`,
      prev: { start: addDays(start, -7), end: addDays(today, -7), words: "the same days last week" },
      days: daysBetween(start, today) + 1,
    };
  }
  if (range === "month") {
    const start = toISO(new Date(t.getFullYear(), t.getMonth(), 1));
    const prevStart = toISO(new Date(t.getFullYear(), t.getMonth() - 1, 1));
    const prevLast = new Date(t.getFullYear(), t.getMonth(), 0);
    const prevEnd = toISO(new Date(prevLast.getFullYear(), prevLast.getMonth(), Math.min(t.getDate(), prevLast.getDate())));
    return { range, start, end: today, within: todayISO().slice(0, 7) === start.slice(0, 7) ? "this month" : `in ${t.toLocaleDateString(undefined, { month: "long", year: "numeric" })}`, prev: { start: prevStart, end: prevEnd, words: "the same days last month" }, days: t.getDate() };
  }
  if (range === "year") {
    const start = yearStart(today);
    const prevEnd = yearBefore(today);
    return {
      range,
      start,
      end: today,
      within: todayISO().slice(0, 7) === today.slice(0, 7) ? "in the last 12 months" : `in the 12 months to ${monthName(today)}`,
      prev: { start: yearStart(prevEnd), end: prevEnd, words: "the 12 months before" },
      days: daysBetween(start, today) + 1,
    };
  }
  const start = first && first < today ? first : today;
  const when = fromISO(start).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  return { range, start, end: today, within: `since ${when}`, days: daysBetween(start, today) + 1 };
}

/** One bar on a chart: a day, a week, a month or a year. Days after today are left empty. */
export type Bucket = { start: string; end: string; label: string; full: string; future: boolean };

const short = (d: string) => fromISO(d).toLocaleDateString(undefined, { month: "short", day: "numeric" });
const long = (d: string) => fromISO(d).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" });

function days(from: string, to: string, today: string): Bucket[] {
  const out: Bucket[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const date = fromISO(d);
    out.push({
      start: d,
      end: d,
      label: to === addDays(from, 6) ? date.toLocaleDateString(undefined, { weekday: "short" }) : String(date.getDate()),
      full: long(d),
      future: d > today,
    });
  }
  return out;
}

function months(from: string, to: string, today: string): Bucket[] {
  const out: Bucket[] = [];
  const f = fromISO(from);
  const t = fromISO(to);
  for (let y = f.getFullYear(), m = f.getMonth(); y < t.getFullYear() || (y === t.getFullYear() && m <= t.getMonth()); m === 11 ? (y++, (m = 0)) : m++) {
    const first = new Date(y, m, 1);
    const start = toISO(first);
    out.push({
      start,
      end: toISO(new Date(y, m + 1, 0)),
      label: first.toLocaleDateString(undefined, { month: "short" }),
      full: first.toLocaleDateString(undefined, { month: "long", year: "numeric" }),
      future: start > today,
    });
  }
  return out;
}

function weeks(from: string, to: string, today: string): Bucket[] {
  const out: Bucket[] = [];
  for (let s = weekStart(from); s <= to; s = addDays(s, 7)) {
    const start = s < from ? from : s;
    const end = addDays(s, 6) > to ? to : addDays(s, 6);
    out.push({ start, end, label: short(start), full: `${short(start)} to ${short(end)}`, future: start > today });
  }
  return out;
}

/**
 * The bars for a window: each day of the week or month, each month of the year, and for All each month
 * (each year past three years). `coarse` turns a month's days into weeks, for yes-or-no habits.
 */
export function bucketsFor(w: Window, today: string, coarse = false): Bucket[] {
  const t = fromISO(today);
  if (w.range === "day") return days(w.start, w.start, today);
  if (w.range === "week") return days(w.start, addDays(w.start, 6), today);
  if (w.range === "month") {
    const last = toISO(new Date(t.getFullYear(), t.getMonth() + 1, 0));
    return coarse ? weeks(w.start, last, today) : days(w.start, last, today);
  }
  if (w.range === "year") return months(w.start, toISO(new Date(t.getFullYear(), t.getMonth() + 1, 0)), today);
  const all = months(w.start, today, today);
  if (all.length <= 36) return all;
  const out: Bucket[] = [];
  for (let y = fromISO(w.start).getFullYear(); y <= t.getFullYear(); y++) {
    const start = `${y}-01-01`;
    out.push({ start: start < w.start ? w.start : start, end: `${y}-12-31`, label: String(y), full: String(y), future: false });
  }
  return out;
}

/** Up or down against the stretch before, as a short phrase: "up 12%", "down 3%", "the same". */
export function change(now: number, before: number) {
  if (before <= 0) return null;
  const pct = Math.round(((now - before) / before) * 100);
  if (pct === 0) return { text: "about the same", up: null as boolean | null };
  return { text: `${pct > 0 ? "up" : "down"} ${Math.abs(pct)}%`, up: pct > 0 };
}

// ---------------------------------------------------------------------------------------------------------
// Runs, rides and swims.

/** One run, ride or swim with everything the log (and Apple Health) recorded, in the sport's own units. */
export type Outing = {
  key: string;
  /** The workout log it came from, and where that log came from (Dec 31: the list tags it). */
  logId: string;
  src?: EntrySource;
  /** The log's quick note (Dec 31). */
  logNote?: string;
  date: string;
  logName: string;
  item: WorkoutItem;
  /** Miles for running and riding, yards for swimming. */
  distance: number;
  minutes: number;
  /** Minutes per mile, minutes per 100 yd, or mph for riding. 0 when time or distance is missing. */
  pace: number;
  hr: number;
  hrMax: number;
  /** Climb in feet. */
  climb: number;
  calories: number;
  zones?: number[];
};

const validZones = (z: unknown): z is number[] =>
  Array.isArray(z) && z.length === 5 && z.every((x) => typeof x === "number" && x >= 0) && z.some((x) => x > 0);

/** Every outing of a sport, oldest first. */
export function outings(logs: WorkoutLog[], sport: Sport): Outing[] {
  const out: Outing[] = [];
  const unit = UNITS[sport][0];
  for (const l of logs) {
    if (l.open) continue;
    l.items.forEach((i, k) => {
      if (getExercise(i.exerciseId)?.sport !== sport) return;
      const from = unitOf(i);
      const distance = from && i.distance ? convert(i.distance, from, unit) : 0;
      const minutes = i.minutes ?? 0;
      if (!distance && !minutes) return;
      const climb = i.elevation ? (elevationUnit(from) === "m" ? i.elevation * 3.28084 : i.elevation) : 0;
      out.push({
        key: `${l.id}-${k}`,
        logId: l.id,
        src: logSource(l),
        ...(l.note ? { logNote: l.note } : {}),
        date: l.date,
        logName: l.name,
        item: i,
        distance,
        minutes,
        pace: paceOf(sport, distance, minutes),
        hr: i.hrAvg ?? 0,
        hrMax: i.hrMax ?? 0,
        climb,
        calories: i.calories ?? 0,
        ...(validZones(i.hrZones) ? { zones: i.hrZones } : {}),
      });
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
}

/** Totals for a list of outings. */
export function outingTotals(sport: Sport, list: Outing[]) {
  const distance = list.reduce((n, o) => n + o.distance, 0);
  const minutes = list.reduce((n, o) => n + o.minutes, 0);
  const paced = list.filter((o) => o.pace > 0);
  const pace = paceOf(
    sport,
    paced.reduce((n, o) => n + o.distance, 0),
    paced.reduce((n, o) => n + o.minutes, 0),
  );
  const withHr = list.filter((o) => o.hr > 0);
  const hrWeight = withHr.reduce((n, o) => n + (o.minutes || 1), 0);
  const hr = withHr.length ? Math.round(withHr.reduce((n, o) => n + o.hr * (o.minutes || 1), 0) / hrWeight) : 0;
  const climb = list.reduce((n, o) => n + o.climb, 0);
  const calories = list.reduce((n, o) => n + o.calories, 0);
  const longest = list.reduce<Outing | null>((a, b) => (!a || b.distance > a.distance ? b : a), null);
  return { count: list.length, distance, minutes, pace, hr, climb, calories, longest: longest && longest.distance > 0 ? longest : null };
}

/** Shortest outing that counts for a fastest record, so a short jog doesn't set one. */
const RECORD_MIN: Record<Sport, number> = { run: 1, ride: 3, swim: 200 };

/** All-time bests for a sport. */
export function outingRecords(sport: Sport, list: Outing[]) {
  const fast = (a: number, b: number) => (sport === "ride" ? a > b : a < b);
  const pick = (f: (o: Outing) => number, min = 0) => list.filter((o) => f(o) > min).reduce<Outing | null>((a, b) => (!a || f(b) > f(a) ? b : a), null);
  const fastest = list.filter((o) => o.pace > 0 && o.distance >= RECORD_MIN[sport]).reduce<Outing | null>((a, b) => (!a || fast(b.pace, a.pace) ? b : a), null);
  const byWeek = new Map<string, number>();
  const byMonth = new Map<string, number>();
  for (const o of list) {
    byWeek.set(weekStart(o.date), (byWeek.get(weekStart(o.date)) ?? 0) + o.distance);
    byMonth.set(o.date.slice(0, 7), (byMonth.get(o.date.slice(0, 7)) ?? 0) + o.distance);
  }
  const top = (m: Map<string, number>) => [...m].reduce<[string, number] | null>((a, b) => (!a || b[1] > a[1] ? b : a), null);
  // Fastest whole mile from the watch's splits (running only).
  let mile: { seconds: number; date: string } | null = null;
  if (sport === "run")
    for (const o of list) for (const s of o.item.splits ?? []) if (s >= 150 && (!mile || s < mile.seconds)) mile = { seconds: s, date: o.date };
  return {
    longest: pick((o) => o.distance),
    longestTime: pick((o) => o.minutes),
    fastest,
    mostClimb: sport === "swim" ? null : pick((o) => o.climb),
    bestWeek: top(byWeek),
    bestMonth: top(byMonth),
    mile,
  };
}

// ---------------------------------------------------------------------------------------------------------
// Workouts of any kind.

const exerciseName = (id: string) => getExercise(id)?.name ?? id;

/** What a workout was, in a word or two: "Running", "Strength", "Yoga", or Apple Health's own name. */
export function workoutKind(l: WorkoutLog): string {
  const first = l.items[0];
  if (!first) return "Other";
  const sports = new Set(l.items.map((i) => getExercise(i.exerciseId)?.sport).filter(Boolean));
  if (sports.size === 1 && l.items.every((i) => getExercise(i.exerciseId)?.sport)) {
    const s = [...sports][0];
    return s === "run" ? "Running" : s === "ride" ? "Biking" : "Swimming";
  }
  if (first.exerciseId === "other-workout") return first.healthType || "Other";
  if (first.exerciseId === "strength-session") return "Strength";
  if (l.items.some((i) => getExercise(i.exerciseId)?.measure !== "cardio")) return "Strength";
  if (l.items.length === 1) return exerciseName(first.exerciseId).replace(/ (session|workout)$/i, "");
  return "Mixed cardio";
}

export function workoutCalories(l: WorkoutLog) {
  return l.items.reduce((n, i) => n + (i.calories ?? 0), 0);
}

export function workoutTotals(list: WorkoutLog[]) {
  const daysActive = new Set(list.map((l) => l.date)).size;
  const minutes = list.reduce((n, l) => n + (workoutMinutes(l) ?? 0), 0);
  const calories = list.reduce((n, l) => n + workoutCalories(l), 0);
  return { count: list.length, days: daysActive, minutes, calories };
}

// ---------------------------------------------------------------------------------------------------------
// Numbers per day (steps, protein, water, meditation) and yes-or-no days.

/** Days in a window with a number, and the numbers' total. */
export function amountTotals(values: Map<string, number>, from: string, to: string, min: number) {
  let total = 0;
  let logged = 0;
  let atMin = 0;
  let best: { date: string; value: number } | null = null;
  for (const [d, v] of values) {
    if (d < from || d > to || !(v > 0)) continue;
    total += v;
    logged++;
    if (v >= min) atMin++;
    if (!best || v > best.value) best = { date: d, value: v };
  }
  return { total, logged, atMin, best, average: logged ? total / logged : 0 };
}

/** Average per weekday (Sunday first) over the days that have a number, or a count of days for yes-or-no habits. */
export function byWeekday(dates: Iterable<[string, number]>, from: string, to: string, mode: "average" | "count") {
  const sum = [0, 0, 0, 0, 0, 0, 0];
  const n = [0, 0, 0, 0, 0, 0, 0];
  for (const [d, v] of dates) {
    if (d < from || d > to || !(v > 0)) continue;
    const k = fromISO(d).getDay();
    sum[k] += v;
    n[k]++;
  }
  return sum.map((s, k) => (mode === "count" ? n[k] : n[k] ? s / n[k] : 0));
}

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Dec 30 (his call): a KPI card with nothing in it for the chosen period doesn't show at all. */
export function emptyTile(v: string | undefined | null): boolean {
  const t = (v ?? "").trim();
  // Jan 1: "0 of 0" (no days in the period to count) is an empty tile too, so an empty period shows one line.
  return !t || /^[–—-]$/.test(t) || /^0 of 0$/.test(t) || /^0(\.0+)?( [a-z%/]+)?$/i.test(t) || /^0:00( [a-z/]+)?$/i.test(t) || /^(none|no data|n\/a)$/i.test(t);
}
