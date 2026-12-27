"use client";

import { cleanGoals, type Goals } from "./goals";
import { loadWithCache, readCached, writeCached } from "./localCache";
import { getCurrentUser } from "./session";
import { getStore } from "./store";

// The person's goals, saved in the Sheet (settings tab, key "goals", value as JSON) and copied on the device.
const KEY = "goals";
const COPY = "goals";

/** This device's copy of the goals, or the starting ones. Ready at once. */
export const cachedGoals = (): Goals => cleanGoals(readCached<Goals>(COPY));

/** Shows the device's copy (if any), then the goals saved in the Sheet. Returns a stop function. */
export function loadGoals(show: (g: Goals) => void): () => void {
  const user = getCurrentUser();
  if (!user) return () => {};
  return loadWithCache<Goals>(
    COPY,
    async () => {
      const saved = await getStore().getSetting(user.id, KEY);
      return saved === null ? cachedGoals() : cleanGoals(saved);
    },
    (g) => show(cleanGoals(g)),
    () => {},
  );
}

/** Keeps the goals on this device at once, then saves them to the Sheet. */
export async function saveGoals(g: Goals): Promise<void> {
  const clean = cleanGoals(g);
  writeCached(COPY, clean);
  const user = getCurrentUser();
  if (!user) return;
  await getStore().setSetting(user.id, KEY, JSON.stringify(clean));
}
