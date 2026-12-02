"use client";

import { getCurrentUser } from "./session";
import { getStore } from "./store";

/** Workout page tabs a person can choose to open on. Quick workout opens when nothing is chosen. */
export const WORKOUT_TABS = [
  { id: "quick", name: "Quick workout" },
  { id: "manual", name: "Custom" },
  { id: "favorites", name: "Favorites" },
  { id: "stats", name: "Stats" },
] as const;
export const FALLBACK_TAB = "quick";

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
    const v = localStorage.getItem(key());
    return isTab(v) && v !== FALLBACK_TAB ? v : null;
  } catch {
    return null; // Storage blocked: fall back to Quick workout.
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
 * on (null for Quick workout, chosen or by default), or undefined if the Sheet couldn't be read.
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
      const saved = await getStore().getSetting(user, SETTING);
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
 * Saves the choice: null (or Quick workout) goes back to the usual default. Kept on this device at once,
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
    // Quick workout is saved too, so "chose Quick" isn't mistaken for "never chose" on another device.
    const save = writes.then(() => getStore().setSetting(user, SETTING, next));
    writes = save.catch(() => undefined);
    await save;
    return { device, sheet: true };
  } catch (e) {
    return { device, sheet: false, error: (e as Error).message };
  }
}

/** A tab named in the address (?tab=custom) wins over the saved choice. */
export function tabFromUrl(): string | null {
  try {
    const raw = new URLSearchParams(window.location.search).get("tab");
    // Custom keeps the id "manual" it had when it was called Manual, so saved choices still work.
    const v = raw === "custom" ? "manual" : raw;
    return isTab(v) ? v : null;
  } catch {
    return null;
  }
}

/** Which tab the Workout page opens on: the address first, then this person's choice, then Quick workout. */
export const initialWorkoutTab = () => tabFromUrl() ?? getDefaultTab() ?? FALLBACK_TAB;
