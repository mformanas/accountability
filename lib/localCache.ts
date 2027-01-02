// A copy of the person's last-loaded data, kept on this device, so a screen can show it at once
// while the Sheet is asked for the fresh data (the Sheet's script takes a second or more per call).
// Only the person's own results are kept, under their user id, and "Switch person" clears them.
import { isDemo } from "./demo";
import { CACHE_PREFIX, getCurrentUser } from "./session";
import { START_CHECKED } from "./store/healthFrom";

const VERSION = "v1";
const MAX_CHARS = 400_000;

const storageKey = (userId: string, name: string) => `${CACHE_PREFIX}${VERSION}:${userId}:${name}`;

/** This person's last copy of `name`, or undefined if there is none. */
export function readCached<T>(name: string): T | undefined {
  // The demo keeps no copies, so it can never show or replace the real person's.
  if (isDemo()) return undefined;
  const userId = getCurrentUser()?.id;
  if (!userId) return undefined;
  try {
    // Nothing kept shows in a tab until the start-over check has run in it (lib/store/healthFrom.ts).
    if (!sessionStorage.getItem(START_CHECKED)) return undefined;
    const raw = localStorage.getItem(storageKey(userId, name));
    if (!raw) return undefined;
    const v = JSON.parse(raw);
    return v && typeof v === "object" && "data" in v ? (v.data as T) : undefined;
  } catch {
    return undefined;
  }
}

/** Keeps a copy of `data` for this person. Quietly does nothing if storage is blocked or full. */
export function writeCached(name: string, data: unknown) {
  if (isDemo()) return;
  const userId = getCurrentUser()?.id;
  if (!userId) return;
  try {
    const raw = JSON.stringify({ at: new Date().toISOString(), data });
    if (raw.length > MAX_CHARS) return;
    localStorage.setItem(storageKey(userId, name), raw);
  } catch {
    // Storage blocked or full: the screen just waits for the Sheet, as before.
  }
}

/**
 * Shows this person's last copy at once (fresh = false), then asks the Sheet and shows that
 * (fresh = true) and keeps it. `fail` hears about errors, and whether a copy was already showing.
 * Returns a function that stops any later updates (for effect clean-up).
 */
export function loadWithCache<T>(
  name: string,
  load: () => Promise<T>,
  show: (data: T, fresh: boolean) => void,
  fail: (error: Error, hadCopy: boolean) => void,
): () => void {
  let live = true;
  const who = getCurrentUser()?.id;
  const copy = readCached<T>(name);
  if (copy !== undefined) show(copy, false);
  load().then(
    (data) => {
      if (getCurrentUser()?.id === who) writeCached(name, data);
      if (live) show(data, true);
    },
    (e: Error) => {
      if (live) fail(e, copy !== undefined);
    },
  );
  return () => {
    live = false;
  };
}
