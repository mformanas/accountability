// Food targets for the first-time setup (Jan 1, his call): "an option to generate the target nutrition" from the weight
// goal. The sum is the one on Set goals (lib/weightGoal.ts): resting burn by Mifflin-St Jeor (Am J Clin Nutr 1990;
// 51:241-7), times activity, less or more for the pace of the weight goal. Without a weight goal it aims to stay the same.
//
// Limits, on top of that file's own (1% of body weight a week, never under the larger of resting burn and 1,500 kcal,
// or 1,200 for women): at most 2 lb lost a week (NHLBI: 1 to 2), no suggestion for anyone under 18, and none that loses
// or holds weight when the goal is under the healthy range for the height (BMI 18.5, NHLBI). Protein stays within 35%
// of the calories. Height, age, sex and activity are used here once and not saved.
import { addDays, todayISO } from "./dates";
import { weightPlan, type Activity, type Sex, type WeightPlan } from "./weightGoal";

export type FoodAnswers = { current: number; heightIn: number; age: number; sex: Sex | "neutral"; activity: Activity };
export type FoodTargets = Pick<WeightPlan, "kcal" | "protein" | "carbs" | "fat">;
export type FoodEstimate = { ok: true; targets: FoodTargets; plan: WeightPlan } | { ok: false; why: "under18" | "lowWeight"; healthyFrom?: number };

const MAX_LOSS = 2; // lb a week
/** The lowest weight in the healthy range for a height, in lb: BMI 18.5 x inches squared / 703. */
export const healthyFrom = (heightIn: number) => Math.ceil((18.5 * heightIn * heightIn) / 703);

export function foodEstimate(a: FoodAnswers, goal?: { target?: number; date?: string }, today = todayISO()): FoodEstimate | null {
  if (a.age < 18) return { ok: false, why: "under18" };
  const target = goal?.target && goal.date ? goal.target : a.current;
  const low = healthyFrom(a.heightIn);
  if (target < low && target <= a.current) return { ok: false, why: "lowWeight", healthyFrom: low };
  const plan = weightPlan({ ...a, target, date: goal?.target && goal.date ? goal.date : addDays(today, 90) }, today, undefined, MAX_LOSS);
  if (!plan) return null;
  const protein = Math.min(plan.protein, Math.floor((plan.kcal * 0.35) / 4));
  const carbs = Math.max(0, Math.round((plan.kcal - protein * 4 - plan.fat * 9) / 4));
  return { ok: true, plan, targets: { kcal: plan.kcal, protein, carbs, fat: plan.fat } };
}
