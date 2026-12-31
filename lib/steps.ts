// Step counts sent from Apple Health by the Health Sync iPhone app (see README: Apple Health steps).
import type { CheckIn } from "./store/types";

/**
 * Synced step rows live in the checkins tab with this in the category_id column and the day's
 * step count in the done column. Health Sync sends them to the script's "steps" link (doGet in
 * apps-script/Code.gs). They never overwrite the 7k steps item's own tick: the app reads both
 * and the item is done if it's ticked or the count reaches the goal.
 */
export const STEPS_ROW_ID = "steps";

/** The daily goal behind the "7k steps" item. */
export const STEPS_GOAL = 7000;

const MAX_STEPS = 200000;

/**
 * A synced step count, or null for a blank or unreadable cell. Older rows from the retired iPhone
 * Shortcut may hold "8,123", "8123.0" or "8123 count", so separators, decimals and a trailing word are allowed.
 */
export function readStepsCell(v: string): number | null {
  const m = /^(\d[\d,]*(\.\d+)?)(\s*[a-z]+)?$/i.exec(v.trim());
  if (!m) return null;
  const n = Math.round(Number(m[1].replace(/,/g, "")));
  return n <= MAX_STEPS ? n : null;
}

export type SyncedSteps = { steps: number; updatedAt: string };

/** One day's count from Apple Health. updatedAt is when it was last sent (UTC). */
export type HealthSteps = { date: string } & SyncedSteps;

/**
 * Folds synced counts into the steps item's check-ins: the count is shown as the item's value,
 * and the item is done when it was ticked or the count reached the goal.
 */
export function mergeSyncedSteps(list: CheckIn[], synced: Map<string, SyncedSteps>, itemId?: string): CheckIn[] {
  if (!itemId || synced.size === 0) return list;
  const seen = new Set<string>();
  const out = list.map((c) => {
    if (c.categoryId !== itemId) return c;
    const s = synced.get(c.date);
    if (!s) return c;
    seen.add(c.date);
    // A number typed in the app that Health Sync then synced is both; a bare tick on that day only adds the tick.
    return { ...c, done: c.done || s.steps >= STEPS_GOAL, value: s.steps, src: (c.value ?? 0) > 0 ? ("both" as const) : ("health" as const) };
  });
  synced.forEach((s, date) => {
    if (!seen.has(date)) out.push({ date, categoryId: itemId, done: s.steps >= STEPS_GOAL, value: s.steps, updatedAt: s.updatedAt, src: "health" });
  });
  return out;
}
