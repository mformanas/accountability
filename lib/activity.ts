// Running totals for what a person tracks, and the Home meal helpers. Pure functions, no loading.
import { addDays, fromISO, toISO } from "./dates";
import { type Category } from "./store/types";

export type Range = "day" | "week" | "month" | "year";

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

/** First day of the range holding today (weeks start on Sunday). */
export function rangeStart(range: Range, today: string) {
  const d = fromISO(today);
  if (range === "day") return today;
  if (range === "week") return addDays(today, -d.getDay());
  if (range === "month") return toISO(new Date(d.getFullYear(), d.getMonth(), 1));
  return toISO(new Date(d.getFullYear(), 0, 1));
}
