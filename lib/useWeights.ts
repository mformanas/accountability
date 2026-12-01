"use client";

// One shared copy of this person's weigh-ins for the page, so the entry on the calendar and the
// weight page agree at once after a save, a removal or an Undo.
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { api } from "./api";
import { addDays, todayISO } from "./dates";
import { getCurrentUser } from "./session";
import type { WeightEntry } from "./weight";

type State = { userId: string | null; entries: WeightEntry[] | null; error: string | null };

let state: State = { userId: null, entries: null, error: null };
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

function load(force = false) {
  const userId = getCurrentUser()?.id ?? null;
  if (!userId) return;
  if (!force && state.userId === userId && (state.entries || loading)) return;
  if (state.userId !== userId) set({ userId, entries: null, error: null });
  else set({ error: null });
  const run = api
    .weights("2000-01-01", addDays(todayISO(), 1))
    // The Sheet's script sometimes drops a request, so try once more by itself before showing an error.
    .catch(() => new Promise<void>((r) => setTimeout(r, 1500)).then(() => api.weights("2000-01-01", addDays(todayISO(), 1))))
    .then(
      (entries) => {
        if (state.userId === userId) set({ entries });
      },
      (e: Error) => {
        if (state.userId === userId) set({ error: e.message });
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
