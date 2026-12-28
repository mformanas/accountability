"use client";

// One shared copy of this person's weigh-ins for the page, so the entry on the calendar and the
// weight page agree at once after a save, a removal or an Undo.
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { api } from "./api";
import { onRefresh } from "./dataRefresh";
import { readCached, writeCached } from "./localCache";
import { addDays, todayISO } from "./dates";
import { getCurrentUser } from "./session";
import type { WeightEntry } from "./weight";

type State = { userId: string | null; entries: WeightEntry[] | null; error: string | null };

let state: State = { userId: null, entries: null, error: null };
// Whether entries came from the Sheet on this page load (rather than from this device's copy).
let fresh = false;
// Saves and removals made while only the copy was showing, laid over the Sheet's list when it arrives
// (that read may have begun before the save).
const earlyEdits = new Map<string, WeightEntry | null>();
const CACHE_NAME = "weights";
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
// Refresh: the next page to show weigh-ins asks the Sheet again (the list on screen stays until it answers).
onRefresh(() => {
  fresh = false;
});

function set(next: Partial<State>) {
  state = { ...state, ...next };
  // Keep this device's copy in step, once the Sheet's own list has arrived.
  if (fresh && next.entries && state.userId === getCurrentUser()?.id) writeCached(CACHE_NAME, next.entries);
  listeners.forEach((l) => l());
}

function load(force = false) {
  const userId = getCurrentUser()?.id ?? null;
  if (!userId) return;
  if (!force && state.userId === userId && ((state.entries && fresh) || loading)) return;
  if (state.userId !== userId) {
    fresh = false;
    earlyEdits.clear();
    // Show this device's last copy at once while the Sheet is asked.
    set({ userId, entries: readCached<WeightEntry[]>(CACHE_NAME) ?? null, error: null });
  } else set({ error: null });
  const run = api
    .weights("2000-01-01", addDays(todayISO(), 1))
    // The Sheet's script sometimes drops a request, so try once more by itself before showing an error.
    .catch(() => new Promise<void>((r) => setTimeout(r, 1500)).then(() => api.weights("2000-01-01", addDays(todayISO(), 1))))
    .then(
      (entries) => {
        if (state.userId !== userId) return;
        fresh = true;
        let list = entries;
        earlyEdits.forEach((entry, date) => {
          list = list.filter((e) => e.date !== date);
          if (entry) list = [...list, entry].sort((a, b) => a.date.localeCompare(b.date));
        });
        earlyEdits.clear();
        set({ entries: list });
      },
      (e: Error) => {
        // With a copy showing, keep it rather than an error.
        if (state.userId === userId && !(state.entries && !fresh)) set({ error: e.message });
      },
    )
    .finally(() => {
      if (loading === run) loading = null;
    });
  loading = run;
}

/** Puts a saved entry in place (or removes the day's entry with lb null) without reloading. */
export function setLocalWeight(date: string, entry: WeightEntry | null) {
  if (!state.entries) return;
  if (!fresh) earlyEdits.set(date, entry);
  const rest = state.entries.filter((e) => e.date !== date);
  set({ entries: entry ? [...rest, entry].sort((a, b) => a.date.localeCompare(b.date)) : rest });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const snapshot = () => state;
const serverSnapshot = (): State => ({ userId: null, entries: null, error: null });

/** This person's weigh-ins, oldest first (null while loading), plus any load error. */
export function useWeights() {
  const s = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  useEffect(() => load(), []);
  const retry = useCallback(() => load(true), []);
  return { entries: s.entries, error: s.error, retry };
}
