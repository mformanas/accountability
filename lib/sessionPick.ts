"use client";

/**
 * Dec 29 (his call): choices like the period filter stay put while he moves between pages, and go back to their
 * defaults when he refreshes the browser. Kept in sessionStorage (so a full page load between pages keeps them),
 * cleared once at the start of a page load that was a refresh. Any page can use it with its own key.
 */
const PREFIX = "accountability:pick:";
let checked = false;

function store(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    const s = window.sessionStorage;
    if (!checked) {
      checked = true;
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      if (nav?.type === "reload") {
        for (let i = s.length - 1; i >= 0; i--) {
          const k = s.key(i);
          if (k?.startsWith(PREFIX)) s.removeItem(k);
        }
      }
    }
    return s;
  } catch {
    return null;
  }
}

export function getPick(key: string): string | null {
  return store()?.getItem(PREFIX + key) ?? null;
}

export function setPick(key: string, value: string) {
  try {
    store()?.setItem(PREFIX + key, value);
  } catch {
    /* private mode or full: the pick just lasts for this page */
  }
}

/** The shared period filter (Day, Week, Month, Year, All) for Home, the habit pages and Goals. */
export const PERIOD_KEY = "period";
