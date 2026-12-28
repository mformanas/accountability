"use client";

// Data loaded from the Sheet is kept for as long as the page stays open, so moving between pages
// shows it at once with no new call. Fresh data comes only when the person presses Refresh (or
// reloads the page). Their own saves still show at once: a write drops the kept copy of the tab it
// changes, so the next read of that tab is fresh (see lib/store/sheets.ts).
import { Fragment, createElement, useSyncExternalStore, type ReactNode } from "react";

type State = {
  /** Goes up on every Refresh; the page is drawn again from scratch under a new key. */
  generation: number;
  /** When the first Sheet read of this generation came back (ms), or null before any has. */
  loadedAt: number | null;
  /** Sheet reads still waiting for an answer. */
  pending: number;
};

let state: State = { generation: 0, loadedAt: null, pending: 0 };
const forgetters: (() => void)[] = [];
const listeners = new Set<() => void>();

function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

/** Code that keeps loaded data registers here how to drop it when the person presses Refresh. */
export function onRefresh(forget: () => void) {
  forgetters.push(forget);
}

/** Drops every kept copy and draws the page again, so it asks the Sheet for fresh data. */
export function refreshData() {
  for (const forget of forgetters) {
    try {
      forget();
    } catch {}
  }
  set({ generation: state.generation + 1, loadedAt: null });
}

/** Counts a Sheet read while it's waiting, for the Refresh button's "Refreshing…". */
export function trackRead<T>(read: Promise<T>): Promise<T> {
  const generation = state.generation;
  set({ pending: state.pending + 1 });
  read.then(
    () => {
      const first = state.generation === generation && state.loadedAt === null;
      set({ pending: state.pending - 1, ...(first ? { loadedAt: Date.now() } : {}) });
    },
    () => set({ pending: state.pending - 1 }),
  );
  return read;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
const serverState: State = { generation: 0, loadedAt: null, pending: 0 };

export function useDataState(): State {
  return useSyncExternalStore(subscribe, () => state, () => serverState);
}

/** Wraps the page so a Refresh draws it again from scratch, which loads its data afresh. */
export function DataGeneration({ children }: { children: ReactNode }) {
  const { generation } = useDataState();
  return createElement(Fragment, { key: generation }, children);
}
