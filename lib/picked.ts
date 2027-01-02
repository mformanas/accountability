// Jan 2 (his call): "if I skip everything, still it shows steps and water in the log option. That should not be there if
// I skip everything. The log a goal should not be an even option. It should start with set a goal." What someone new can
// log is what they picked. Everyone from before the setup keeps the whole page, so this answers null for them.
import { isDemo } from "./demo";
import { DAILY_MOVES, loadGoals, type Goals } from "./goals";
import { goalKind, isOff, loadRacePlan, RACES, type CustomGoal, type MoveKey, type SavedPlan } from "./racePlan";
import { isNewPerson } from "./session";

export type PickedSport = "run" | "ride" | "swim";
export type PickedGoals = {
  /** Anything at all: with nothing, Log a goal isn't offered anywhere. */
  any: boolean;
  /** The pages of Log a goal they have something on. */
  tabs: { daily: boolean; meal: boolean; cardio: boolean; strength: boolean };
  steps: boolean;
  /** Food targets, so meals are logged. */
  food: boolean;
  sports: PickedSport[];
  /** Leg, push or pull days, so whole workouts are logged. */
  workouts: boolean;
  moves: MoveKey[];
};

/** Their own Daily goals number for water, logged on the Water card. */
export const isWaterGoal = (c: CustomGoal) => /water/i.test(c.name) && goalKind(c) === "track" && !c.section;

/** What they picked, or null for someone who has the whole page. */
export function pickedGoals(g: Goals, p: SavedPlan, today: string): PickedGoals | null {
  if (!isNewPerson()) return null;
  const own = (p.custom ?? []).filter((c) => c.name.trim() && !isOff(c.off, today));
  const sections = new Set(own.map((c) => c.section ?? "daily"));
  const tri = p.races.some((r) => RACES[r.kind]?.tri);
  const sports: PickedSport[] = [
    ...(g.runWeek || p.races.length ? (["run"] as const) : []),
    ...(g.rideWeek || tri ? (["ride"] as const) : []),
    ...(g.swimWeek || tri ? (["swim"] as const) : []),
  ];
  const split = p.split;
  const workouts = !!(g.legsWeek || g.pushWeek || g.pullWeek || split?.legs.length || split?.push.length || split?.pull.length);
  const moves = DAILY_MOVES.map((m) => m.key).filter((k) => !!g[k] && !isOff(p.movesOff?.[k], today));
  const food = !!(g.kcal || g.protein || g.carbs || g.fat);
  const tabs = {
    daily: !!g.steps || !!p.weight?.target || sections.has("daily"),
    // Meals are logged on the demo only for now; on the real page food comes from Apple Health. Own nutrition goals
    // are logged on that tab everywhere (Jan 2, his call).
    meal: (isDemo() && food) || sections.has("nutrition"),
    cardio: sports.length > 0 || sections.has("cardio"),
    strength: workouts || moves.length > 0 || sections.has("strength"),
  };
  return { any: Object.values(tabs).some(Boolean), tabs, steps: !!g.steps, food, sports, workouts, moves };
}

/** The same, read from what is saved. If it can't be read they keep the whole page, so logging is never shut out. */
export async function loadPicked(today: string): Promise<PickedGoals | null> {
  if (!isNewPerson()) return null;
  try {
    const [g, p] = await Promise.all([loadGoals(), loadRacePlan()]);
    return pickedGoals(g.goals, p, today);
  } catch {
    return null;
  }
}
