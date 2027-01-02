// Body weight: one entry per person per day, always kept in pounds.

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
