// Body weight: one entry per person per day, always kept in pounds.
import { addDays, fromISO } from "./dates";

export type WeightEntry = {
  /** Calendar day, YYYY-MM-DD, in the person's own time zone. */
  date: string;
  /** Pounds, to one decimal place. */
  lb: number;
  updatedAt: string;
};

/**
 * Weight rows live in the checkins tab with this in the category_id column and the pounds
 * in the done column, so no new tab or script redeploy is needed. The Weight checklist item uses
 * this same id (other items have random ids), so a day with a weight counts as Weight done. It counts
 * toward the day only when the person makes Weight an essential; the pounds are never shared.
 */
export const WEIGHT_ROW_ID = "weight";

export const MIN_LB = 50;
export const MAX_LB = 900;

/** Reads what someone typed ("180", "180.4", "180,4", "180.4 lb"). Returns pounds or an error message. */
export function parseWeight(raw: string): { lb: number } | { error: string } {
  const t = raw.trim().replace(/\s*(lbs?|pounds?)\.?$/i, "").replace(",", ".");
  if (!t) return { error: "Type your weight in pounds." };
  if (!/^\d{1,3}(\.\d+)?$/.test(t)) return { error: "Use numbers only, like 180.4." };
  const lb = Math.round(Number(t) * 10) / 10;
  if (lb < MIN_LB || lb > MAX_LB) return { error: `Enter a weight from ${MIN_LB} to ${MAX_LB} lb.` };
  return { lb };
}

/** A weight cell from the Sheet: a plain number, or nothing when the entry was removed. */
export function readWeightCell(v: string): number | null {
  const t = v.trim();
  if (!/^\d{1,3}(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return n >= MIN_LB && n <= MAX_LB ? Math.round(n * 10) / 10 : null;
}

export const formatLb = (lb: number) => `${lb.toFixed(1)} lb`;

/** "+1.2 lb", "−0.8 lb" or "no change". */
export function formatChange(d: number) {
  const r = Math.round(d * 10) / 10;
  if (r === 0) return "no change";
  return `${r > 0 ? "+" : "−"}${Math.abs(r).toFixed(1)} lb`;
}

/** Spoken form: "up 1.2 lb", "down 0.8 lb", "no change". */
export function sayChange(d: number) {
  const r = Math.round(d * 10) / 10;
  if (r === 0) return "no change";
  return `${r > 0 ? "up" : "down"} ${Math.abs(r).toFixed(1)} lb`;
}

export type TrendPoint = { date: string; lb: number; trend: number };

const DAILY_SMOOTHING = 0.1;

/**
 * A smoothed trend: each day's weigh-in moves the trend 10% of the way toward it, so a salty
 * dinner or a missed day doesn't swing it. Skipped days let the next weigh-in move it further,
 * as if the same weight had been seen on each missing day.
 */
export function withTrend(entries: WeightEntry[]): TrendPoint[] {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const out: TrendPoint[] = [];
  let trend = 0;
  let last = "";
  for (const e of sorted) {
    if (!last) trend = e.lb;
    else {
      const gap = Math.max(1, daysBetween(last, e.date));
      trend += (1 - Math.pow(1 - DAILY_SMOOTHING, gap)) * (e.lb - trend);
    }
    out.push({ date: e.date, lb: e.lb, trend: Math.round(trend * 100) / 100 });
    last = e.date;
  }
  return out;
}

export function daysBetween(a: string, b: string) {
  return Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / 86400000);
}

/**
 * How much the trend moved over the last `days` days, ending at the latest weigh-in.
 * Null until there's a weigh-in at least that far back.
 */
export function trendChange(points: TrendPoint[], days: number): number | null {
  if (points.length < 2) return null;
  const end = points[points.length - 1];
  const cutoff = addDays(end.date, -days);
  let start: TrendPoint | null = null;
  for (const p of points) if (p.date <= cutoff) start = p;
  return start ? end.trend - start.trend : null;
}
