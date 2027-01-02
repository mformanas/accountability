// Jan 1 (his call): "while setting up a new goal, it could be number tracking with custom unit (or no unit), yes or no
// type, or option type just like home meal where i can create my own options". An options goal is a record, like Home
// meal: each option shows as a box that fills when it's logged, and the goal counts once any option is logged (OPTIONS_COUNT below).
//
// What's logged on a day is one number on the goal's checklist item: each option has a fixed bit (the first 1, the
// second 2, the third 4...), added up. Home meal is the options goal whose options are Breakfast, Lunch and Dinner, on
// bits 0, 1 and 2, so the meals logged before options existed read the same. An option keeps its bit for good: renaming
// it keeps what was logged under the new name, and a removed option stays in the list (marked removed) so the days it
// was logged still show it. A bit is never given to another option.
import { HOME_MEAL, isMealGoal, MEALS, mealItem } from "./activity";
import type { Category } from "./store/types";

export type GoalOption = { bit: number; label: string; removed?: true };
type OwnGoal = { name: string; kind?: string; options?: GoalOption[] };

/** The most options a goal shows at once, so the boxes still fit a narrow card. */
export const MAX_OPTIONS = 6;
/** Bits 0 to 15: a day's number stays within what the Sheet keeps as a whole number. */
const MAX_BITS = 16;
export const OPTION_LABEL_MAX = 20;

export const MEAL_OPTIONS: GoalOption[] = MEALS.map((label, bit) => ({ bit, label }));

/** Whether one of their own goals is an options goal: one made with options, or Home meal (and Cooking from before). */
export const isOptionsGoal = (c: OwnGoal) => c.kind === "options" || isMealGoal(c);

/** Every option the goal has had, removed ones included, in the order they show. */
export const allOptions = (c: OwnGoal): GoalOption[] => (c.options?.length ? c.options : isMealGoal(c) ? MEAL_OPTIONS : []);
/** The options to log and to show as boxes. */
export const liveOptions = (c: OwnGoal) => allOptions(c).filter((o) => !o.removed);

/** The options offered now, in words: "Breakfast, Lunch and Dinner". */
export const optionNames = (c: OwnGoal) => {
  const l = liveOptions(c).map((o) => o.label);
  return l.length > 1 ? `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}` : l[0] ?? "";
};

export const bitOf = (o: GoalOption) => 1 << o.bit;
/** The options logged in a day's number, removed ones included, in their order. */
export const optionsIn = (opts: GoalOption[], mask?: number) => opts.filter((o) => ((mask ?? 0) >> o.bit) & 1);
/** The bit a new option gets: one no option of this goal has ever had. Null once all are used. */
export const nextBit = (opts: GoalOption[]) => {
  const used = new Set(opts.map((o) => o.bit));
  for (let b = 0; b < MAX_BITS; b++) if (!used.has(b)) return b;
  return null;
};

/** The checklist item an options goal logs to: Home meal's own (Home meal, or Cooking from before), else the item named
 *  like the goal. */
export const optionsItem = (cats: Category[], goal: OwnGoal, own: OwnGoal[]) =>
  isMealGoal(goal) ? mealItem(cats, own) : cats.find((c) => c.name.trim().toLowerCase() === goal.name.trim().toLowerCase());

/** The name an options goal shows under: Home meal for the meals record, else its own. */
export const optionsName = (goal: OwnGoal) => (isMealGoal(goal) ? HOME_MEAL : goal.name.trim());

/** Tidies options saved in the goal settings. */
export function cleanOptions(v: unknown): GoalOption[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const seen = new Set<number>();
  const out: GoalOption[] = [];
  for (const o of v) {
    if (!o || typeof o !== "object") continue;
    const { bit, label, removed } = o as Record<string, unknown>;
    if (typeof bit !== "number" || !Number.isInteger(bit) || bit < 0 || bit >= MAX_BITS || seen.has(bit)) continue;
    if (typeof label !== "string" || !label.trim()) continue;
    seen.add(bit);
    out.push({ bit, label: label.trim().slice(0, OPTION_LABEL_MAX), ...(removed === true ? { removed: true as const } : {}) });
  }
  return out.length ? out : undefined;
}

/**
 * How an options goal counts toward the done number: the one rule for the dashboard's banner, the day's total at the
 * top and the date picker's counts. Dec 31 (his call) it counted in no score; Jan 1 (his word, "Number didn't move")
 * it should count, and how is being asked: "each" (every option logged adds one), "any" (any one option makes the
 * day done) or "all" (the day is done once every option is logged). "none" keeps it out until that answer.
 */
export type OptionsCount = "none" | "each" | "any" | "all";
export const OPTIONS_COUNT: OptionsCount = "any";

/** What an options goal adds to the done number over a span: the masks of the days logged in it, the options offered
 *  now, and how many days of the span the goal existed. */
export function optionsScore(masks: number[], live: GoalOption[], liveDays: number, rule: OptionsCount = OPTIONS_COUNT) {
  const all = live.reduce((n, o) => n | bitOf(o), 0);
  if (rule === "none" || !all || liveDays <= 0) return { done: 0, set: 0 };
  const picked = (m: number) => live.filter((o) => m & bitOf(o)).length;
  if (rule === "each") return { done: masks.reduce((n, m) => n + picked(m), 0), set: live.length * liveDays };
  if (rule === "any") return { done: masks.filter((m) => m & all).length, set: liveDays };
  return { done: masks.filter((m) => (m & all) === all).length, set: liveDays };
}
