"use client";

/** Workout page tabs. Strength opens unless the address names another. */
export const WORKOUT_TABS = [
  { id: "strength", name: "Strength" },
  { id: "cardio", name: "Cardio" },
  { id: "favorites", name: "Favorites" },
  { id: "stats", name: "Stats" },
] as const;
export const FALLBACK_TAB = "strength";

/** Old tab names (Quick workout, Custom saved as "manual") in an address open Strength. */
const OLD_TABS: Record<string, string> = { quick: "strength", manual: "strength", custom: "strength" };
const normalize = (v: unknown) => (typeof v === "string" ? OLD_TABS[v] ?? v : v);
const isTab = (v: unknown): v is string => typeof v === "string" && WORKOUT_TABS.some((t) => t.id === v);
export const tabName = (id: string) => WORKOUT_TABS.find((t) => t.id === id)?.name ?? id;

/** A tab named in the address (?tab=cardio). Old names (?tab=quick, custom) open Strength. */
export function tabFromUrl(): string | null {
  try {
    const v = normalize(new URLSearchParams(window.location.search).get("tab"));
    return isTab(v) ? v : null;
  } catch {
    return null;
  }
}

/**
 * Which part of Strength opens: Home workout when the address says ?tab=quick (or ?view=home), else the exercise
 * picker.
 */
export function strengthViewFromUrl(): "home" | null {
  try {
    const q = new URLSearchParams(window.location.search);
    return q.get("tab") === "quick" || q.get("view") === "home" ? "home" : null;
  } catch {
    return null;
  }
}

/** Which tab the Workout page opens on: the one the address names, else Strength. */
export const initialWorkoutTab = () => tabFromUrl() ?? FALLBACK_TAB;
