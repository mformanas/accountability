"use client";

import { getCurrentUser } from "./session";
import { getStore } from "./store";

/** Workout page tabs a person can choose to open on. Strength opens when nothing is chosen. */
export const WORKOUT_TABS = [
  { id: "strength", name: "Strength" },
  { id: "cardio", name: "Cardio" },
  { id: "favorites", name: "Favorites" },
  { id: "stats", name: "Stats" },
] as const;
export const FALLBACK_TAB = "strength";

/**
 * Tabs that were folded into Strength: Quick workout (now Strength > Home workout) and Custom (saved as "manual",
 * now Strength's own exercise picker). A choice saved under an old name opens Strength.
 */
const OLD_TABS: Record<string, string> = { quick: "strength", manual: "strength", custom: "strength" };
const normalize = (v: unknown) => (typeof v === "string" ? OLD_TABS[v] ?? v : v);
const isTab = (v: unknown): v is string => typeof v === "string" && WORKOUT_TABS.some((t) => t.id === v);
export const tabName = (id: string) => WORKOUT_TABS.find((t) => t.id === id)?.name ?? id;

/*
 * The choice is saved in the Sheet (settings tab, key workout_tab), so it follows the person to any
 * device. This device keeps a copy, one per person (keyed by user id), so the Workout page can open on
 * the right tab straight away and still works if the Sheet can't be reached.
 */
const SETTING = "workout_tab";
const key = () => `accountability:workoutTab:${getCurrentUser()?.id ?? "anyone"}`;

/** The tab this person chose to open on (this device's copy), or null if they never chose one. */
export function getDefaultTab(): string | null {
  try {
    const v = normalize(localStorage.getItem(key()));
    return isTab(v) && v !== FALLBACK_TAB ? v : null;
  } catch {
    return null; // Storage blocked: fall back to Strength.
  }
}

/** Keeps this device's copy. Returns false if storage is blocked. */
function keepOnDevice(id: string | null): boolean {
  try {
    if (!id || id === FALLBACK_TAB) localStorage.removeItem(key());
    else localStorage.setItem(key(), id);
    return true;
  } catch {
    return false;
  }
}

// Changes made on this device: a Sheet read that began before a change mustn't undo it.
let edits = 0;
let writes: Promise<unknown> = Promise.resolve(); // Sheet saves go one after another, so the last choice lands last.
let lastSync: { user: string; at: number; result: Promise<string | null | undefined> } | null = null;

/**
 * Reads this person's choice from the Sheet and keeps a copy on this device. Returns the tab to open
 * on (null for Strength, chosen or by default), or undefined if the Sheet couldn't be read.
 * A choice made on this device before the Sheet kept it is saved to the Sheet the first time.
 * Calls within a minute of each other share one read.
 */
export function syncDefaultTab(): Promise<string | null | undefined> {
  const user = getCurrentUser()?.id;
  if (!user) return Promise.resolve(undefined);
  if (lastSync && lastSync.user === user && Date.now() - lastSync.at < 60_000) return lastSync.result;
  const startedAt = edits;
  const result = (async () => {
    try {
      const saved = normalize(await getStore().getSetting(user, SETTING));
      if (edits !== startedAt) return undefined; // Changed here meanwhile; that save wins.
      if (isTab(saved)) {
        keepOnDevice(saved);
        return saved === FALLBACK_TAB ? null : saved;
      }
      // Nothing in the Sheet yet: carry over this device's choice, if any.
      const local = getDefaultTab();
      if (local) await getStore().setSetting(user, SETTING, local);
      return local;
    } catch {
      return undefined; // Sheet unreachable (or its script predates the settings tab): keep this device's copy.
    }
  })();
  lastSync = { user, at: Date.now(), result };
  return result;
}

/**
 * Saves the choice: null (or Strength) goes back to the usual default. Kept on this device at once,
 * then in the Sheet. Says which of the two worked, with the Sheet's error if it didn't.
 */
export async function setDefaultTab(id: string | null): Promise<{ device: boolean; sheet: boolean; error?: string }> {
  const next = isTab(id) ? id : FALLBACK_TAB;
  edits++;
  lastSync = null;
  const device = keepOnDevice(next);
  const user = getCurrentUser()?.id;
  if (!user) return { device, sheet: false, error: "Nobody is signed in." };
  try {
    // Strength is saved too, so "chose Strength" isn't mistaken for "never chose" on another device.
    const save = writes.then(() => getStore().setSetting(user, SETTING, next));
    writes = save.catch(() => undefined);
    await save;
    return { device, sheet: true };
  } catch (e) {
    return { device, sheet: false, error: (e as Error).message };
  }
}

/** A tab named in the address (?tab=cardio) wins over the saved choice. Old names (?tab=quick, custom) open Strength. */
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

/** Which tab the Workout page opens on: the address first, then this person's choice, then Strength. */
export const initialWorkoutTab = () => tabFromUrl() ?? getDefaultTab() ?? FALLBACK_TAB;
