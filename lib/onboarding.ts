"use client";

// First-time setup (Jan 1, his call): "the experience for the person who is setting up or seeing this web app for the
// first time." Name, then goals one habit at a time, then Apple Health if they want it, then the dashboard. Where they
// got to is saved per person (the settings tab, under "onboarding"), so leaving midway and coming back carries on from
// there. Only someone who started the setup has that row.
//
// The demo's new person (?demo=new) gets it, and on the real page anyone with no goals and nothing logged
// (needsWelcome). Someone with any of it never does. See docs/ONBOARDING.md.
import { isDemo, isNewDemo } from "./demo";
import { getCurrentUser, markSetup, setupMark, type SetupMark } from "./session";
import { SETUP_ON_REAL } from "./setupOn";
import { getStore } from "./store";

/** The goal screens, in the order they come. The cardio ones a race plan covers are left out (lib/raceSetup.ts). */
export const GOAL_STEPS = ["race", "run", "ride", "swim", "steps", "strength", "moves", "weight", "food", "own"] as const;
export type GoalStep = (typeof GOAL_STEPS)[number];
/** The food goal's own screens, after its choice: type the targets, or answer a few questions and check the estimate. */
export const FOOD_STEPS = ["food-type", "food-generate", "food-check"] as const;
export type FoodStep = (typeof FOOD_STEPS)[number];
/** A race's own screens: its details, how they train, then the suggested plan. */
export const RACE_STEPS = ["race-details", "race-training", "race-plan"] as const;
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
  if (!user) return;
  await getStore().setSetting(user.id, KEY, JSON.stringify(state));
  markSetup(state.done ? "done" : "doing");
}

/** Whether a saved setting holds anything. One that can't be read counts as something, so it's never written over. */
function holds(raw: string | null): boolean {
  if (!raw?.trim()) return false;
  const any = (v: unknown, key = ""): boolean =>
    key === "swimUnit" || key === "askedRace" ? false : Array.isArray(v) ? v.some((x) => any(x)) : v && typeof v === "object" ? Object.entries(v).some(([k, x]) => any(x, k)) : !!v;
  try {
    return any(JSON.parse(raw));
  } catch {
    return true;
  }
}

/** Where this person stands, from the Sheet (or the demo's data). Throws when it can't be read. */
async function standing(): Promise<"setup" | SetupMark> {
  const user = getCurrentUser();
  if (!user) return isNewDemo() ? "setup" : "before";
  if (isDemo() && !isNewDemo()) return "before";
  const state = await loadWelcome();
  if (state) return state.done ? "done" : "setup";
  if (isNewDemo()) return "setup";
  const store = getStore();
  const [goals, plan] = await Promise.all([store.getSetting(user.id, "goals"), store.getSetting(user.id, "racePlan")]);
  if (holds(goals) || holds(plan)) return "before";
  // Only the Sheet can say that someone has nothing at all.
  return !store.hasOwnData || (await store.hasOwnData(user.id)) ? "before" : "setup";
}

/**
 * Whether the setup should show before the app (Jan 2, his call: "there should not be any data, I want to start from
 * scratch"): for anyone with no goals and nothing logged, until they finish it. What this browser remembers never
 * decides it, only the Sheet's own answer; a failed read throws, and the page then opens as it is.
 */
export async function needsWelcome(): Promise<boolean> {
  if (!SETUP_ON_REAL && !isNewDemo()) return false;
  const now = await standing();
  if (now === "setup") markSetup("doing");
  else markSetup(now);
  return now === "setup";
}

/** What is known without asking the Sheet, so someone who has been here before never waits for it. */
export function knownStanding(): "before" | "done" | undefined {
  if (isNewDemo()) return undefined;
  if (isDemo() || !SETUP_ON_REAL) return "before";
  const m = setupMark();
  return m === "doing" ? undefined : m;
}
