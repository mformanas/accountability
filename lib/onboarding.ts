"use client";

// First-time setup (Jan 1, his call): "the experience for the person who is setting up or seeing this web app for the
// first time." Name, then goals one habit at a time, then Apple Health if they want it, then the dashboard. Where they
// got to is saved per person (the settings tab, under "onboarding"), so leaving midway and coming back carries on from
// there. Only someone who started the setup has that row: a person who used the app before it never sees it.
//
// Demo only for now, as the demo's new person (?demo=new). See docs/ONBOARDING.md for what the real page needs.
import { isNewDemo } from "./demo";
import { getCurrentUser } from "./session";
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
export type WelcomeStep = "name" | GoalStep | RaceStep | FoodStep | "health" | "health-steps";
export const WELCOME_STEPS: readonly WelcomeStep[] = ["name", ...GOAL_STEPS, ...RACE_STEPS, ...FOOD_STEPS, "health", "health-steps"];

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

/** Whether the setup should show before the app. Always false outside the demo's new person, for now. */
export async function needsWelcome(): Promise<boolean> {
  if (!isNewDemo()) return false;
  if (!getCurrentUser()) return true;
  return !(await loadWelcome())?.done;
}
