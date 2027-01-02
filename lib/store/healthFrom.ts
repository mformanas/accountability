// Jan 2 (his call, "there should not be any data, I want to start from scratch" / "Clear, start today"): a person can
// start over. One settings row, key health_from (a date, YYYY-MM-DD), does two things on the real page:
//   - Apple Health counts only from that day. Health Sync may send older days again; every row dated before it is
//     left out (dashboard, detail pages, All and Year, Log a goal, weigh-ins, linking workouts).
//   - Each browser, the first time it sees a new value, throws away what it kept from before (copies of pages' data,
//     goal changes not yet sent, an unfinished workout, saved day and filters) and opens the page again, so nothing
//     old shows or is sent back to the Sheet.
// People without the row see all their Apple Health data, as before.
import { CACHE_PREFIX } from "../session";
import type { Store } from "./types";

const KEY = "health_from";
const SEEN = "accountability:start-over-seen";
/** Set in this tab once the check has passed, so copies of pages' data may show from then on (lib/localCache.ts). */
export const START_CHECKED = "accountability:start-over-checked";

const isDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

const asked = new Map<string, Promise<string | null>>();

/** Keys this browser kept from before a start-over, in localStorage and in this tab's sessionStorage. */
function forgetKept() {
  const starts = [CACHE_PREFIX, "accountability:pick:", "accountability:strength-draft:real", "accountability:workout-tab:real", "accountability:demo-quicklog"];
  for (const box of [localStorage, sessionStorage]) {
    const drop: string[] = [];
    for (let i = 0; i < box.length; i++) {
      const k = box.key(i);
      if (k && starts.some((s) => k.startsWith(s))) drop.push(k);
    }
    drop.forEach((k) => box.removeItem(k));
  }
}

/** When each person's value was last read from the Sheet in this tab. */
const askedAt = new Map<string, number>();

/**
 * The person's start-over day, or null. Runs the browser clean-up once per new value (then the page opens again).
 * fresh: read it from the Sheet again if the last read is over a minute old, so a tab left open across a start-over
 * can't send its old goals back (every write asks with fresh set).
 */
function startDay(store: Store, userId: string, fresh = false, forget?: () => void, onDay?: (userId: string, day: string | null) => void): Promise<string | null> {
  const id = userId.toLowerCase();
  if (fresh && asked.has(id) && Date.now() - (askedAt.get(id) ?? 0) > 60_000) {
    forget?.();
    asked.delete(id);
  }
  if (!asked.has(id)) askedAt.set(id, Date.now());
  if (!asked.has(id))
    asked.set(
      id,
      store.getSetting(id, KEY).then(
        (v) => {
          const day = isDay(v) ? v : null;
          try {
            const seen = localStorage.getItem(`${SEEN}:${id}`);
            if (day && seen !== day) {
              forgetKept();
              localStorage.setItem(`${SEEN}:${id}`, day);
              window.location.reload();
              return new Promise<string | null>(() => {}); // nothing else loads or sends before the reload
            }
            onDay?.(id, day);
            sessionStorage.setItem(START_CHECKED, "1");
          } catch {
            // Storage blocked: nothing was kept to throw away.
          }
          return day;
        },
        (e) => {
          asked.delete(id);
          throw e;
        },
      ),
    );
  return asked.get(id)!;
}

const after = (day: string | null, d: unknown) => !day || (isDay(String(d ?? "").slice(0, 10)) && String(d).slice(0, 10) >= day);

/**
 * The Sheet's store, with every call waiting for the start-over check and Apple Health rows cut at the start day.
 * forget drops the kept copy of the settings tab, so a write can read health_from fresh.
 * Everything that loads a person's data, the setup's check for someone with nothing yet included, goes through here,
 * so it runs only after this browser has thrown away what it kept from before.
 */
export function withStartOver(store: Store, forget?: () => void, onDay?: (userId: string, day: string | null) => void): Store {
  const reads = /^(list|get|first|can)/;
  const gate = <A extends unknown[], R>(name: string, fn: (...a: A) => Promise<R>) =>
    (async (...a: A) => {
      const userId = a[0];
      if (typeof userId === "string" && userId) await startDay(store, userId, !reads.test(name), forget, onDay);
      return fn(...a);
    }) as (...a: A) => Promise<R>;
  const out: Store = { ...store };
  for (const [name, fn] of Object.entries(store) as [string, unknown][]) {
    if (typeof fn === "function") (out as unknown as Record<string, unknown>)[name] = gate(name, (fn as (...a: unknown[]) => Promise<unknown>).bind(store));
  }
  out.listHealthRows = async (userId, from, to) => {
    const day = await startDay(store, userId, false, forget, onDay);
    const r = await store.listHealthRows(userId, day && from < day ? day : from, to);
    if (!day) return r;
    return { daily: r.daily.filter((x) => after(day, x.date)), workouts: r.workouts.filter((x) => after(day, x.date)), sleep: r.sleep.filter((x) => after(day, x.night)) };
  };
  if (store.listHealthDaily)
    out.listHealthDaily = async (userId, from, to) => {
      const day = await startDay(store, userId, false, forget, onDay);
      return (await store.listHealthDaily!(userId, day && from < day ? day : from, to)).filter((x) => after(day, x.date));
    };
  out.listHealthSteps = async (userId, from, to) => {
    const day = await startDay(store, userId, false, forget, onDay);
    return (await store.listHealthSteps(userId, day && from < day ? day : from, to)).filter((x) => after(day, x.date));
  };
  out.listHealthWorkouts = async (userId, date) => {
    const day = await startDay(store, userId, false, forget, onDay);
    return day && date < day ? [] : store.listHealthWorkouts(userId, date);
  };
  if (store.firstHealthDate)
    out.firstHealthDate = async (userId) => {
      const day = await startDay(store, userId, false, forget, onDay);
      const first = await store.firstHealthDate!(userId);
      return first && day && first < day ? day : first;
    };
  return out;
}
