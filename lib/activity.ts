// Running totals for what a person tracks, and the Home meal helpers. Pure functions, no loading.
import { addDays, fromISO, toISO } from "./dates";
import { categoryEmoji } from "./fun";
import { distanceTotals } from "./workoutStats";
import { isStepsCategory, isWeightItem, type Category, type CheckIn } from "./store/types";
import { isWorkoutCategory, withoutSports, type WorkoutLog } from "./workouts";

export type Range = "day" | "week" | "month" | "year";
export const RANGES: { id: Range; label: string }[] = [
  { id: "day", label: "Day" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "year", label: "Year" },
];

export const isCookingName = (name: string) => /cook|home meal/i.test(name);
/** Dec 31 (his call): Home meal, logged as breakfast, lunch or dinner; more than one a day, and any one is the day done.
 *  Saved as one number on the day: breakfast 1, lunch 2, dinner 4, added up. An older day ticked with no number is done
 *  with no meal named. */
export const HOME_MEAL = "Home meal";
/** Dec 31 (his call): Home meal is a record, not a goal: no done or not done, no part in any score. */
export const isHomeMeal = (name: string) => /^\s*home meals?\s*$/i.test(name);
type OwnGoal = { name: string; kind?: string };
/** Whether one of their own goals is the home meals record. A cooking goal saved before goals had a type (Jan 1) is too. */
export const isMealGoal = (c: OwnGoal) => isHomeMeal(c.name) || (c.kind === undefined && isCookingName(c.name));
/** The checklist item that home meals are kept on: Home meal, or Cooking from before. An item that one of their own
 *  goals logs to ("Cook dinner", or a goal they named Cooking) is that goal's, never this (Jan 1). */
export const mealItem = (cats: Category[], own: OwnGoal[]) => {
  const theirs = new Set(own.filter((c) => !isMealGoal(c)).map((c) => c.name.trim().toLowerCase()));
  return cats.find((c) => isHomeMeal(c.name)) ?? cats.find((c) => isCookingName(c.name) && !theirs.has(c.name.trim().toLowerCase()));
};
export const MEALS = ["Breakfast", "Lunch", "Dinner"] as const;
export const mealBit = (m: string) => 1 << MEALS.indexOf(m as (typeof MEALS)[number]);
export const mealsIn = (mask?: number) => MEALS.filter((_, i) => ((mask ?? 0) >> i) & 1);
/** Items that stay on the checklist but get no total (Manas, Dec 27: remove these from the numbers). */
const NO_TOTAL = /^\s*(healthy eating|books|sleep)\s*$/i;
export const isMeditationName = (name: string) => /meditat/i.test(name);

/** First day of the range holding today (weeks start on Sunday). */
export function rangeStart(range: Range, today: string) {
  const d = fromISO(today);
  if (range === "day") return today;
  if (range === "week") return addDays(today, -d.getDay());
  if (range === "month") return toISO(new Date(d.getFullYear(), d.getMonth(), 1));
  return toISO(new Date(d.getFullYear(), 0, 1));
}

/** Earliest day any range needs, so one load covers them all. */
export const loadStart = (today: string) => [rangeStart("week", today), rangeStart("year", today)].sort()[0];

export type Total = {
  key: string;
  emoji: string;
  value: string;
  label: string;
};

const whole = (n: number) => Math.round(n).toLocaleString();
const oneDecimal = (n: number) => (Math.round(n * 10) / 10).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const plural = (shown: string, one: string, many: string) => (shown === "1" || shown === "1.0" ? one : many);

/** Totals for the items the person tracks, between from and to (inclusive), biggest wins first in a fixed order. */
export function totals(
  categories: Category[],
  checkIns: CheckIn[],
  logs: WorkoutLog[],
  from: string,
  to: string,
): Total[] {
  const inRange = (d: string) => d >= from && d <= to;
  const rows = checkIns.filter((c) => inRange(c.date));
  const out: Total[] = [];
  // Steps, workouts, meditation and cooking first, then the rest in the person's order.
  const rank = (c: Category) =>
    isStepsCategory(c.name) ? 0 : isWorkoutCategory(c.name) ? 1 : /protein|water|hydrat/i.test(c.name) ? 2 : isMeditationName(c.name) ? 3 : isCookingName(c.name) ? 4 : 5;
  for (const c of [...categories].sort((a, b) => rank(a) - rank(b))) {
    if (isWeightItem(c) || NO_TOTAL.test(c.name)) continue;
    const mine = rows.filter((r) => r.categoryId === c.id);
    const doneDays = new Set(mine.filter((r) => r.done).map((r) => r.date)).size;
    if (isStepsCategory(c.name)) {
      const steps = mine.reduce((s, r) => s + (typeof r.value === "number" ? r.value : 0), 0);
      out.push({ key: c.id, emoji: "👟", value: whole(steps), label: plural(whole(steps), "step", "steps") });
    } else if (isWorkoutCategory(c.name)) {
      const range = logs.filter((l) => inRange(l.date) && !l.open);
      const count = withoutSports(range).length;
      const miles = distanceTotals(range);
      out.push({ key: `${c.id}-workouts`, emoji: "💪", value: whole(count), label: plural(whole(count), "workout", "workouts") });
      out.push({ key: `${c.id}-run`, emoji: "🏃", value: oneDecimal(miles.run), label: "miles run" });
      out.push({ key: `${c.id}-ride`, emoji: "🚴", value: oneDecimal(miles.ride), label: "miles biked" });
      out.push({ key: `${c.id}-swim`, emoji: "🏊", value: whole(miles.swim), label: "meters swum" });
    } else if (/protein/i.test(c.name)) {
      const grams = mine.reduce((s, r) => s + (typeof r.value === "number" ? r.value : 0), 0);
      out.push({ key: c.id, emoji: "🥚", value: whole(grams), label: "grams of protein" });
    } else if (/water|hydrat/i.test(c.name)) {
      const glasses = mine.reduce((s, r) => s + (typeof r.value === "number" ? r.value : 0), 0);
      out.push({ key: c.id, emoji: "💧", value: whole(glasses), label: `${plural(whole(glasses), "glass", "glasses")} of water` });
    } else if (isMeditationName(c.name)) {
      const minutes = mine.reduce((s, r) => s + (typeof r.value === "number" ? r.value : 0), 0);
      const hours = minutes / 60;
      out.push({ key: c.id, emoji: "🧘", value: oneDecimal(hours), label: `${plural(oneDecimal(hours), "hour", "hours")} of meditation` });
    } else if (isCookingName(c.name)) {
      out.push({ key: c.id, emoji: "🍳", value: whole(doneDays), label: `${plural(whole(doneDays), "day", "days")} cooked at home` });
    } else {
      out.push({ key: c.id, emoji: categoryEmoji(c.name), value: whole(doneDays), label: `${plural(whole(doneDays), "day", "days")} of ${c.name}` });
    }
  }
  return out;
}
