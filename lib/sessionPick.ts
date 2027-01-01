"use client";

import { useEffect, useState } from "react";

/**
 * Dec 29 (his call): choices like the period filter stay put while he moves between pages, and go back to their
 * defaults when he refreshes the browser. Kept in sessionStorage (so a full page load between pages keeps them),
 * cleared once at the start of a page load that was a refresh. Any page can use it with its own key.
 */
const PREFIX = "accountability:pick:";
let checked = false;

/** Puts every kept choice back to its default (on a refresh, and when someone signs out). */
export function clearPicks(s: Storage = window.sessionStorage) {
  try {
    for (let i = s.length - 1; i >= 0; i--) {
      const k = s.key(i);
      if (k?.startsWith(PREFIX)) s.removeItem(k);
    }
  } catch {
    // Storage blocked: nothing was kept.
  }
}

function store(): Storage | null {
  try {
    if (typeof window === "undefined") return null;
    const s = window.sessionStorage;
    if (!checked) {
      checked = true;
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
      if (nav?.type === "reload") clearPicks(s);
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

/** Where on the app this is (page plus the item in its address), so each page's charts keep their own picks. */
export function pickScope(): string {
  if (typeof window === "undefined") return "";
  const q = new URLSearchParams(window.location.search);
  return `${window.location.pathname}|${q.get("id") ?? ""}|${q.get("section") ?? ""}`;
}

/**
 * Dec 30 (his call): "when I change anything, it should remember unless I refresh the page." State that starts at its
 * default, picks up what he chose earlier this visit, and keeps each change until a browser refresh.
 */
export function useKept<T extends string | number>(key: string, initial: T, ok: (v: string) => boolean = () => true): [T, (v: T) => void] {
  const [v, setV] = useState<T>(initial);
  useEffect(() => {
    const kept = getPick(key);
    if (kept != null && ok(kept)) setV((typeof initial === "number" ? Number(kept) : kept) as T);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return [v, (next: T) => { setV(next); setPick(key, String(next)); }];
}
