"use client";

import { loadWithCache, readCached, writeCached } from "./localCache";
import { getCurrentUser } from "./session";
import { getStore } from "./store";

/**
 * Workout page tabs, in their starting order. Each person can drag them into their own order, which is
 * saved in the Sheet (settings tab, key workout_tab_order) and copied on the device. The first tab in
 * that order is the one the page opens on, unless the address names another.
 */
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

/** Which tab the Workout page opens on: the one the address names, else the first in the person's order. */
export const initialWorkoutTab = () => tabFromUrl() ?? cachedTabOrder()[0] ?? FALLBACK_TAB;

const ORDER_KEY = "workout_tab_order"; // settings key in the Sheet; value like "cardio,strength,favorites,stats"
const ORDER_COPY = "workoutTabOrder"; // this device's copy (lib/localCache)
export const DEFAULT_TAB_ORDER: string[] = WORKOUT_TABS.map((t) => t.id);

/**
 * A usable order from whatever was saved: known tab ids only, each once, and any tab missing from it
 * (say, one added to the app later) at the end in its usual place.
 */
export function cleanTabOrder(v: unknown): string[] {
  const parts = Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : [];
  const seen: string[] = [];
  for (const p of parts) {
    const id = typeof p === "string" ? p.trim() : "";
    if (isTab(id) && !seen.includes(id)) seen.push(id);
  }
  return [...seen, ...DEFAULT_TAB_ORDER.filter((id) => !seen.includes(id))];
}

export const sameOrder = (a: string[], b: string[]) => a.length === b.length && a.every((id, i) => id === b[i]);

/** This device's copy of the person's tab order, or the starting order. Ready at once, before any load. */
export function cachedTabOrder(): string[] {
  return cleanTabOrder(readCached<string[]>(ORDER_COPY));
}

/** Shows the device's copy (if any), then the order saved in the Sheet. Returns a stop function. */
export function loadTabOrder(show: (order: string[]) => void): () => void {
  const user = getCurrentUser();
  if (!user) return () => {};
  return loadWithCache<string[]>(
    ORDER_COPY,
    async () => {
      const saved = await getStore().getSetting(user.id, ORDER_KEY);
      // Nothing in the Sheet yet: keep what this device has rather than resetting it.
      return saved === null ? cachedTabOrder() : cleanTabOrder(saved);
    },
    (order) => show(cleanTabOrder(order)),
    () => {}, // Sheet unreachable: the device's copy (or the starting order) stays.
  );
}

// Saves go one at a time, in order, so the last drag is the one the Sheet keeps.
let saving: Promise<unknown> = Promise.resolve();

/** Keeps the new order on this device at once, then saves it to the Sheet. */
export function saveTabOrder(order: string[]): Promise<void> {
  const clean = cleanTabOrder(order);
  writeCached(ORDER_COPY, clean);
  const user = getCurrentUser();
  if (!user) return Promise.resolve();
  const next = saving.then(async () => {
    await getStore().setSetting(user.id, ORDER_KEY, clean.join(","));
    // A Sheet read that began before this save may have put an older order in the device's copy.
    if (getCurrentUser()?.id === user.id) writeCached(ORDER_COPY, clean);
  });
  saving = next.catch(() => {});
  return next;
}
