// Goals on the home dashboard: today, this week and this month. Shown in the demo for now.
// A day is "finished" when every item that counts toward the day is ticked (the same rule as the star).
// To change a goal, change the numbers in GOALS.
import { addDays, fromISO, toISO } from "./dates";

export const GOALS = {
  /** Finished days wanted each week, Sunday to Saturday. */
  weekDays: 4,
  /** Finished days wanted each calendar month. */
  monthDays: 16,
};

export type PeriodGoal = {
  from: string;
  to: string;
  /** Finished days so far. */
  finished: number;
  goal: number;
  /** Days of the period gone by, today included. */
  elapsed: number;
  /** Days in the whole period. */
  length: number;
  /** Where an even pace toward the goal would be by today. */
  pace: number;
  /** Days still open for finishing: today (if not finished yet) and the days after it. */
  open: number;
  /** Days each counting item was ticked so far. */
  items: { id: string; days: number }[];
};

/** Sunday that starts the week holding this date. */
export function weekOf(date: string) {
  const d = fromISO(date);
  d.setDate(d.getDate() - d.getDay());
  const from = toISO(d);
  return { from, to: addDays(from, 6) };
}

/** First and last day of this date's month. */
export function monthRange(date: string) {
  const d = fromISO(date);
  return { from: toISO(new Date(d.getFullYear(), d.getMonth(), 1)), to: toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0)) };
}

export function periodGoal(
  range: { from: string; to: string },
  today: string,
  goal: number,
  ids: string[],
  isDone: (date: string, id: string) => boolean,
): PeriodGoal {
  let length = 0;
  let elapsed = 0;
  let finished = 0;
  let todayFinished = false;
  const counts = new Map(ids.map((id) => [id, 0]));
  for (let d = range.from; d <= range.to; d = addDays(d, 1)) {
    length++;
    if (d > today) continue;
    elapsed++;
    let all = ids.length > 0;
    for (const id of ids) {
      if (isDone(d, id)) counts.set(id, (counts.get(id) ?? 0) + 1);
      else all = false;
    }
    if (all) {
      finished++;
      if (d === today) todayFinished = true;
    }
  }
  return {
    ...range,
    finished,
    goal,
    elapsed,
    length,
    pace: (goal * elapsed) / length,
    open: length - elapsed + (todayFinished ? 0 : 1),
    items: ids.map((id) => ({ id, days: counts.get(id) ?? 0 })),
  };
}

/** One short line on how a week or month goal stands. */
export function goalStatus(g: PeriodGoal, period: "week" | "month") {
  if (g.finished >= g.goal) return { text: "Goal met", tone: "met" as const };
  const left = g.goal - g.finished;
  if (left > g.open) return { text: `Out of reach this ${period}`, tone: "behind" as const };
  const behind = Math.floor(g.pace) - g.finished;
  if (behind <= 0) return { text: `On pace, ${left} to go`, tone: "on" as const };
  return { text: `${behind} behind pace, ${left} to go`, tone: "behind" as const };
}
