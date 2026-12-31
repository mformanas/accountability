// Dec 31 (his calls): "In the detail page at the bottom where everything is listed, mark it if it was entered
// manually or coming from Apple Health data. Or if it was manually entered and then get synced with Apple Health
// data, also mention that." / "If it was manually entered, have a edit icon next to it and then that edit icon will
// take you to the log detail page."

import { isDemo } from "./demo";
import { isHealthLog } from "./healthLink";
import type { WorkoutLog } from "./workouts";

/** manual: typed in the app. health: from Apple Health. both: typed in the app and joined with Apple Health. */
export type EntrySource = "manual" | "health" | "both";

export const SOURCE_LABEL: Record<EntrySource, string> = {
  manual: "Manual",
  health: "Apple Health",
  both: "Manual + Apple Health",
};

/**
 * A workout's source: an Apple Health workout on its own; a typed workout joined with one (matched by time, or linked
 * by hand); or typed only. undefined when the log doesn't say (none today, kept for older imports).
 */
export function logSource(l: Pick<WorkoutLog, "id" | "health" | "healthLinks">): EntrySource | undefined {
  if (isHealthLog(l)) return "health";
  if (l.health?.length || l.healthLinks?.length) return "both";
  return "manual";
}

export type LogTabId = "daily" | "meal" | "cardio" | "strength";

/** The Log a goal page on that day and tab, with that entry open for editing (key as DayHistory names it). */
export function editHref(day: string, tab: LogTabId, key: string): string {
  const q = new URLSearchParams({ day, tab, edit: key });
  if (isDemo()) q.set("demo", "1");
  return `/log/?${q.toString()}`;
}
