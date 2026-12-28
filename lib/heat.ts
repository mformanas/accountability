// The comic theme's heat scale (visual library, section 1): color means intensity, cooler is less, warmer is
// more, always measured against the person's own usual. Steps 1 to 5; 0 means nothing logged.
import { addDays, fromISO } from "./dates";
import { rangeStart, totals, type Range } from "./activity";
import type { Category, CheckIn } from "./store/types";
import type { WorkoutLog } from "./workouts";

/** Step from how a value compares with the usual: a normal amount is step 3. */
export function stepFor(ratio: number) {
  if (!(ratio > 0)) return 1;
  return ratio < 0.5 ? 1 : ratio < 0.85 ? 2 : ratio < 1.15 ? 3 : ratio < 1.6 ? 4 : 5;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** A value's step against the other values on the same chart (their median is "usual"). 0 for nothing. */
export function heatOf(v: number | null | undefined, values: (number | null | undefined)[]) {
  if (!v) return 0;
  const xs = values.filter((x): x is number => typeof x === "number" && x > 0);
  if (!xs.length) return 3;
  return stepFor(v / median(xs));
}

const num = (s: string) => Number((s.replace(/,/g, "").match(/[\d.]+/)?.[0] ?? "0")) || 0;
const BASE_DAYS = 84;

/**
 * Each habit's step for the period picked (Day, Week, Month), from its pace per day in this period against
 * its pace per day over the 12 weeks before the period started. Year and All have no earlier stretch loaded,
 * so they show step 3.
 */
export function habitHeat(categories: Category[], checkIns: CheckIn[], logs: WorkoutLog[], range: string, today: string): Record<string, number> {
  const out: Record<string, number> = {};
  if (range !== "day" && range !== "week" && range !== "month") {
    for (const t of totals(categories, checkIns, logs, today, today)) out[t.key] = 3;
    return out;
  }
  const start = rangeStart(range as Range, today);
  const days = Math.round((fromISO(today).getTime() - fromISO(start).getTime()) / 86400000) + 1;
  const now = totals(categories, checkIns, logs, start, today);
  const before = totals(categories, checkIns, logs, addDays(start, -BASE_DAYS), addDays(start, -1));
  for (const t of now) {
    const rate = num(t.value) / days;
    const b = before.find((x) => x.key === t.key);
    const usual = b ? num(b.value) / BASE_DAYS : 0;
    out[t.key] = rate <= 0 ? 1 : usual > 0 ? stepFor(rate / usual) : 3;
  }
  return out;
}
