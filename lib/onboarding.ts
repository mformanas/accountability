"use client";

// First-time setup (Jan 1, his call): "the experience for the person who is setting up or seeing this web app for the
// first time." Name, then goals one habit at a time, then Apple Health if they want it, then the dashboard. Where they
// got to is saved per person (the settings tab, under "onboarding"), so leaving midway and coming back carries on from
// there. Only someone who started the setup has that row: a person who used the app before it never sees it.
//
// Demo only for now, as the demo's new person (?demo=new). The real page's part is built and off: one switch
// (lib/setupOn.ts) shows it there to a brand-new Google account, and to nobody else. See docs/ONBOARDING.md.
import { isNewDemo } from "./demo";
import { getCurrentUser, isNewAccount } from "./session";
import { SETUP_ON_REAL } from "./setupOn";
import { getStore } from "./store";

/** The goal screens, in the order they come. The cardio ones a race plan covers are left out (lib/raceSetup.ts). */
export const GOAL_STEPS = ["race", "run", "ride", "swim", "steps", "strength", "moves", "weight", "food", "own"] as const;
export type GoalStep = (typeof GOAL_STEPS)[number];
/** The food goal's own screens, after its choice: type the targets, or answer a few questions and check the estimate. */
export const FOOD_STEPS = ["food-type", "food-generate", "food-check"] as const;
export type FoodStep = (typeof FOOD_STEPS)[number];
/** A race's own screens: its details, then the suggested plan. */
export const RACE_STEPS = ["race-details", "race-plan"] as const;
export type RaceStep = (typeof RACE_STEPS)[number];
export type WelcomeStep = "signin" | "name" | GoalStep | RaceStep | FoodStep | "health" | "health-steps";
export const WELCOME_STEPS: readonly WelcomeStep[] = ["signin", "name", ...GOAL_STEPS, ...RACE_STEPS, ...FOOD_STEPS, "health", "health-steps"];

export type WelcomeState = { at: WelcomeStep; done: boolean };
const KEY = "onboarding";

/** Where this person is in the setup, or null when they never started it. */
export async function loadWelcome(): Promise<WelcomeState | null> {
  const user = getCurrentUser();
  if (!user) return null;
  const raw = await getStore().getSetting(user.id, KEY);
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Partial<WelcomeState>;
    return { at: WELCOME_STEPS.find((s) => s === o.at) ?? GOAL_STEPS[0], done: o.done === true };
  } catch {
    return null;
  }
}

export async function saveWelcome(state: WelcomeState): Promise<void> {
  const user = getCurrentUser();
  if (user) await getStore().setSetting(user.id, KEY, JSON.stringify(state));
}

/** Whether this is someone the setup is for. Everyone else goes straight to their dashboard, with nothing to look up. */
export const setupIsFor = (): boolean => isNewDemo() || (SETUP_ON_REAL && isNewAccount());

/** A new Google account that was used before the setup came to the real page: it has goals or something logged. */
async function usedBefore(id: string): Promise<boolean> {
  const store = getStore();
  const [goals, plan, workouts, days] = await Promise.all([store.getSetting(id, "goals"), store.getSetting(id, "racePlan"), store.listWorkoutLogs(id, 1), store.listCheckIns(id, "2000-01-01", "2100-01-01")]);
  return !!goals || !!plan || workouts.length > 0 || days.length > 0;
}

/** Whether the setup should show before the app. */
export async function needsWelcome(): Promise<boolean> {
  if (!setupIsFor()) return false;
  const user = getCurrentUser();
  if (!user) return true;
  const state = await loadWelcome();
  if (state) return !state.done;
  if (isNewDemo() || !(await usedBefore(user.id))) return true;
  await saveWelcome({ at: GOAL_STEPS[0], done: true });
  return false;
}
