// Trend numbers for one habit (a checklist item), worked out from the days it was ticked.
import { addDays, fromISO, toISO } from "./dates";
import { streaks, weekStart } from "./workoutStats";

export type TrendRange = "1m" | "3m" | "1y" | "all";

export const TREND_RANGES: { id: TrendRange; label: string }[] = [
  { id: "1m", label: "1 month" },
  { id: "3m", label: "3 months" },
  { id: "1y", label: "1 year" },
  { id: "all", label: "All" },
];

export type Period = {
  /** First day of the week, month or quarter. */
  start: string;
  /** Last day of the week, month or quarter. */
  end: string;
  /** Days ticked in it. */
  done: number;
  /** Days it could have been ticked: from when tracking began up to today. */
  possible: number;
  /** Still under way (it holds today). */
  current: boolean;
};

export type Unit = "week" | "month" | "quarter";

export type Trend = {
  unit: Unit;
  /** The day tracking began. */
  from: string;
  periods: Period[];
  done: number;
  possible: number;
  current: number;
  best: number;
  thisWeek: number;
};

const monthStart = (d: string) => `${d.slice(0, 8)}01`;
function monthEnd(d: string) {
  const x = fromISO(d);
  return toISO(new Date(x.getFullYear(), x.getMonth() + 1, 0));
}
function quarterStart(d: string) {
  const x = fromISO(d);
  return toISO(new Date(x.getFullYear(), Math.floor(x.getMonth() / 3) * 3, 1));
}
function quarterEnd(d: string) {
  const x = fromISO(quarterStart(d));
  return toISO(new Date(x.getFullYear(), x.getMonth() + 3, 0));
}
function monthsBetween(a: string, b: string) {
  const x = fromISO(a);
  const y = fromISO(b);
  return (y.getFullYear() - x.getFullYear()) * 12 + y.getMonth() - x.getMonth();
}

/**
 * The day tracking began: the earlier of the day the item was added and its first tick.
 * Days before it don't count against the habit.
 */
export function trackingStart(days: Set<string>, createdAt: string, today: string) {
  let start = /^\d{4}-\d{2}-\d{2}/.test(createdAt) ? toISO(new Date(createdAt)) : today;
  if (start > today) start = today;
  for (const d of days) if (d < start) start = d;
  return start;
}

function periodFor(unit: Unit, start: string, days: Set<string>, from: string, today: string): Period {
  const end = unit === "week" ? addDays(start, 6) : unit === "month" ? monthEnd(start) : quarterEnd(start);
  let done = 0;
  let possible = 0;
  for (let d = start; d <= end; d = addDays(d, 1)) {
    if (d > today) break;
    if (d >= from) possible++;
    if (days.has(d)) done++;
  }
  return { start, end, done, possible, current: start <= today && today <= end };
}

/**
 * Whole weeks for 1 month (5) and 3 months (13), whole months for 1 year (12),
 * and months since tracking began for All (quarters past two years).
 */
export function habitTrend(days: Set<string>, from: string, today: string, range: TrendRange): Trend {
  let unit: Unit;
  let starts: string[] = [];
  if (range === "1m" || range === "3m") {
    unit = "week";
    const count = range === "1m" ? 5 : 13;
    const thisWeek = weekStart(today);
    starts = Array.from({ length: count }, (_, i) => addDays(thisWeek, (i - count + 1) * 7));
  } else {
    const months = range === "1y" ? 12 : monthsBetween(from, today) + 1;
    unit = range === "all" && months > 24 ? "quarter" : "month";
    if (unit === "month") {
      const first = fromISO(monthStart(today));
      starts = Array.from({ length: months }, (_, i) =>
        toISO(new Date(first.getFullYear(), first.getMonth() - (months - 1 - i), 1)),
      );
    } else {
      for (let q = quarterStart(from); q <= today; ) {
        starts.push(q);
        const x = fromISO(q);
        q = toISO(new Date(x.getFullYear(), x.getMonth() + 3, 1));
      }
    }
  }
  // Periods that end before tracking began stay in (possible 0) so the chart keeps the range's shape.
  const periods = starts.map((s) => periodFor(unit, s, days, from, today));
  const { current, best } = streaks(days, today);
  const week = periodFor("week", weekStart(today), days, "0000-00-00", today);
  return {
    unit,
    from,
    periods,
    done: periods.reduce((n, p) => n + p.done, 0),
    possible: periods.reduce((n, p) => n + p.possible, 0),
    current,
    best,
    thisWeek: week.done,
  };
}

export const pct = (done: number, possible: number) => (possible ? Math.round((done / possible) * 100) : 0);
