"use client";

import { getCurrentUser } from "./session";

/** Workout page tabs a person can choose to open on. Quick workout opens when nothing is chosen. */
export const WORKOUT_TABS = [
  { id: "quick", name: "Quick workout" },
  { id: "manual", name: "Manual" },
  { id: "favorites", name: "Favorites" },
  { id: "stats", name: "Stats" },
] as const;
export const FALLBACK_TAB = "quick";

const isTab = (v: unknown): v is string => typeof v === "string" && WORKOUT_TABS.some((t) => t.id === v);
export const tabName = (id: string) => WORKOUT_TABS.find((t) => t.id === id)?.name ?? id;

// Kept on this device, one choice per person (keyed by their user id).
const key = () => `accountability:workoutTab:${getCurrentUser()?.id ?? "anyone"}`;

/** The tab this person chose to open on, or null if they never chose one. */
export function getDefaultTab(): string | null {
  try {
    const v = localStorage.getItem(key());
    return isTab(v) && v !== FALLBACK_TAB ? v : null;
  } catch {
    return null; // Storage blocked: fall back to Quick workout.
  }
}

/** Save the choice; null (or Quick workout) goes back to the usual default. Returns false if storage is blocked. */
export function setDefaultTab(id: string | null): boolean {
  try {
    if (!id || id === FALLBACK_TAB) localStorage.removeItem(key());
    else localStorage.setItem(key(), id);
    return true;
  } catch {
    return false;
  }
}

/** A tab named in the address (?tab=manual) wins over the saved choice. */
export function tabFromUrl(): string | null {
  try {
    const v = new URLSearchParams(window.location.search).get("tab");
    return isTab(v) ? v : null;
  } catch {
    return null;
  }
}

/** Which tab the Workout page opens on: the address first, then this person's choice, then Quick workout. */
export const initialWorkoutTab = () => tabFromUrl() ?? getDefaultTab() ?? FALLBACK_TAB;
