// A copy of the person's last-loaded data, kept on this device, so a screen can show it at once
// while the Sheet is asked for the fresh data (the Sheet's script takes a second or more per call).
// Only the person's own results are kept, under their user id, and "Switch person" clears them.
import { isDemo } from "./demo";
import { CACHE_PREFIX, getCurrentUser } from "./session";
import { START_CHECKED } from "./store/healthFrom";

const VERSION = "v1";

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
