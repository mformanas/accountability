// Lets every list of logged workouts on the page (Today's workout, the Stats tab) stay in step when one
// is removed or brought back, without one owning the other's data.
import { useEffect } from "react";
import type { WorkoutLog } from "./workouts";

export type LogChange =
  | { type: "removed"; log: WorkoutLog }
  | { type: "restored"; log: WorkoutLog }
  /** A log was edited (its total time); lists that hold it swap in the new copy. */
  | { type: "changed"; log: WorkoutLog }
  /** Every log read again (after linking an Apple Health workout by hand, which hides or brings back an entry). */
  | { type: "reload"; logs: WorkoutLog[] }
  /** The day's Workout tick came off (removing the day's last log) or went back on (Undo). */
  | { type: "tick"; date: string; done: boolean };

const listeners = new Set<(c: LogChange) => void>();

export function emitLogChange(c: LogChange) {
  listeners.forEach((fn) => fn(c));
}

export function useLogChanges(fn: (c: LogChange) => void) {
  useEffect(() => {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, [fn]);
}

const newestFirst = (a: WorkoutLog, b: WorkoutLog) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt);

/** Applies a removal or a restore to a newest-first list. `keep` says which logs belong in this list. */
export function applyLogChange(list: WorkoutLog[], c: LogChange, keep: (l: WorkoutLog) => boolean = () => true) {
  if (c.type === "removed") return list.some((l) => l.id === c.log.id) ? list.filter((l) => l.id !== c.log.id) : list;
  if (c.type === "changed") return list.map((l) => (l.id === c.log.id ? c.log : l));
  // A list that held only the newest logs keeps about as many (one more, for an entry that came back).
  if (c.type === "reload") return c.logs.filter(keep).slice(0, list.length + 1);
  if (c.type === "restored") {
    if (!keep(c.log) || list.some((l) => l.id === c.log.id)) return list;
    return [...list, c.log].sort(newestFirst);
  }
  return list;
}
