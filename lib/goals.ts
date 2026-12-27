// Goals on the home dashboard: today, this week and this month. Shown in the demo for now.
// A day is "finished" when the daily goal is met: that many of the items that count are ticked (all, unless set lower).
// Each person sets their own goals (saved in the settings tab, lib/goalSettings.ts); GOALS are the starting ones.
import { addDays, fromISO, toISO } from "./dates";

export type Goals = {
  /** Items that count to tick each day for the day to be finished. null means all of them. */
  day: number | null;
  /** Finished days wanted each week, Sunday to Saturday. */
  week: number;
  /** Finished days wanted each calendar month. */
  month: number;
};

export const GOALS: Goals = { day: null, week: 4, month: 16 };

/** A usable set of goals from whatever was saved: whole numbers in range, else the starting ones. */
export function cleanGoals(v: unknown): Goals {
  let o: Record<string, unknown> = {};
  try {
    o = typeof v === "string" ? JSON.parse(v) : v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  } catch {
    o = {};
  }
  const whole = (x: unknown, lo: number, hi: number, fallback: number) =>
    typeof x === "number" && Number.isInteger(x) && x >= lo && x <= hi ? x : fallback;
  return {
    day: o.day === null || o.day === undefined ? null : whole(o.day, 1, 99, 0) || null,
    week: whole(o.week, 1, 7, GOALS.week),
    month: whole(o.month, 1, 31, GOALS.month),
  };
}

/** Items needed for a finished day: the daily goal, never more than the items that count. */
export const dayNeed = (g: Goals, items: number) => (g.day === null ? items : Math.min(g.day, items));

/** The monthly goal the weekly one works out to for this date's month: weekly goal x weeks in the month. */
export function suggestedMonth(week: number, date: string) {
  const d = fromISO(date);
  const days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return { days, value: Math.min(days, Math.round((week * days) / 7)) };
}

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
  /** Items to tick for a finished day; all of them when left out. */
  need: number = ids.length,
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
    let ticked = 0;
    for (const id of ids) {
      if (!isDone(d, id)) continue;
      ticked++;
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    if (ids.length > 0 && ticked >= Math.max(1, need)) {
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
