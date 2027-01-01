// Weight goal (Dec 29, his ask): current weight, target weight and date, plus what the estimate needs (height,
// age, sex, activity). Suggests daily calories and protein, carbs and fat; he can use them for his daily goals.
// Method, shown on the page: Mifflin-St Jeor resting burn x activity = maintenance; 3,500 kcal per pound.
// Safety: loss capped at 1% of body weight a week (gain at 0.5%), calories never below the larger of resting
// burn and 1,500 (male) or 1,200 (female); a date that needs a faster rate is flagged with the date a safe rate reaches.
import { addDays, fromISO, todayISO } from "./dates";

export type Sex = "male" | "female";
export type Activity = "low" | "light" | "moderate" | "high";
export type WeightGoal = {
  current?: number; // lb
  target?: number; // lb
  date?: string;
  heightIn?: number;
  age?: number;
  sex?: Sex;
  activity?: Activity;
};

export const ACTIVITY: { key: Activity; label: string; factor: number }[] = [
  { key: "low", label: "Mostly sitting", factor: 1.2 },
  { key: "light", label: "Light: 1 to 3 workouts a week", factor: 1.375 },
  { key: "moderate", label: "Moderate: 3 to 5 a week", factor: 1.55 },
  { key: "high", label: "Hard: 6 or more a week", factor: 1.725 },
];

export type WeightPlan = {
  /** "lean": Katch-McArdle from lean mass (Apple Health); "standard": Mifflin-St Jeor from height, age and sex. */
  method: "lean" | "standard";
  bmr: number;
  maintenance: number;
  weeks: number;
  wantedPerWeek: number; // lb, negative = loss
  perWeek: number; // lb actually used
  capped: boolean;
  safeDate: string | null;
  kcal: number;
  floorHit: boolean;
  protein: number;
  fat: number;
  carbs: number;
};

/** The last term of Mifflin-St Jeor. */
const SEX_TERM = { male: 5, female: -161, neutral: -78 };

const num = (v: unknown, min: number, max: number) => (typeof v === "number" && v >= min && v <= max ? v : undefined);

export function cleanWeight(v: unknown): WeightGoal {
  if (!v || typeof v !== "object") return {};
  const o = v as Record<string, unknown>;
  return {
    current: num(o.current, 50, 800),
    target: num(o.target, 50, 800),
    date: typeof o.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.date) ? o.date : undefined,
    heightIn: num(o.heightIn, 36, 96),
    age: num(o.age, 13, 110),
    sex: o.sex === "male" || o.sex === "female" ? o.sex : undefined,
    activity: ACTIVITY.find((a) => a.key === o.activity)?.key,
  };
}

/**
 * The suggestion, or null until the inputs it needs are there. With lean mass (from Apple Health's lean mass or body
 * fat), resting burn is Katch-McArdle (370 + 21.6 x lean kg) and height and age aren't needed; protein is then 1 g per
 * lb of lean mass. Otherwise Mifflin-St Jeor, and protein 0.8 g per lb of target weight.
 * The first-time setup (lib/foodTargets.ts) also passes "neutral", halfway between the two sexes' formulas, for someone
 * who would rather not say, and its own limit on pounds lost a week.
 */
export function weightPlan(w: Omit<WeightGoal, "sex"> & { sex?: Sex | "neutral" }, today = todayISO(), leanKg?: number, maxLoss = Infinity): WeightPlan | null {
  if (!w.current || !w.target || !w.date || !w.sex || !w.activity) return null;
  if (!leanKg && (!w.heightIn || !w.age)) return null;
  const kg = w.current * 0.4536;
  const bmr = leanKg ? 370 + 21.6 * leanKg : 10 * kg + 6.25 * (w.heightIn! * 2.54) - 5 * w.age! + SEX_TERM[w.sex];
  const maintenance = bmr * ACTIVITY.find((a) => a.key === w.activity)!.factor;
  const days = Math.max(1, Math.round((fromISO(w.date).getTime() - fromISO(today).getTime()) / 864e5));
  const weeks = days / 7;
  const diff = w.target - w.current;
  const wantedPerWeek = diff / weeks;
  const cap = diff < 0 ? Math.min(w.current * 0.01, maxLoss) : w.current * 0.005;
  const capped = Math.abs(wantedPerWeek) > cap;
  const perWeek = capped ? Math.sign(diff) * cap : wantedPerWeek;
  const safeDate = capped ? addDays(today, Math.ceil((Math.abs(diff) / cap) * 7)) : null;
  const floor = Math.max(bmr, w.sex === "female" ? 1200 : 1500);
  let kcal = maintenance + (perWeek * 3500) / 7;
  const floorHit = kcal < floor;
  if (floorHit) kcal = floor;
  kcal = Math.round(kcal / 10) * 10;
  // Protein (see above), fat 0.3 g per lb of goal weight (at least 20% of calories), carbs the rest.
  const protein = Math.round(leanKg ? leanKg * 2.20462 : 0.8 * w.target);
  const fat = Math.round(Math.max(0.3 * w.target, (kcal * 0.2) / 9));
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { method: leanKg ? "lean" : "standard", bmr: Math.round(bmr), maintenance: Math.round(maintenance), weeks: Math.round(weeks * 10) / 10, wantedPerWeek, perWeek, capped, safeDate, kcal, floorHit, protein, fat, carbs };
}
