// Dec 31 (his call): every quick log saves when it was logged. Demo only for now: entries live in this tab's
// session storage, next to the demo data, and never reach the Sheet.
//
// Most logs also go through the normal store (steps, weight, cooking, workouts) so the dashboard and the detail
// pages count them. Water and meals have no row of their own in the store; they ride on top of the demo's
// Apple Health rows (see healthOverlay, used by lib/store/demo.ts).

import { isNewDemo } from "./demo";

export type LogKind = "steps" | "water" | "weight" | "cooking" | "goal" | "meal" | "cardio" | "moves" | "workout";
export type LogEntry = {
  id: string;
  /** When it was logged (UTC ISO). */
  at: string;
  /** The day it counts for, YYYY-MM-DD. */
  date: string;
  kind: LogKind;
  /** Short name, e.g. "Water" or "Lunch". */
  label: string;
  /** What was logged, e.g. "0.5 L" or "620 kcal · 42 g protein". */
  detail: string;
  /** Apple Health style daily rows this entry adds (water in mL, dietary_energy, protein, carbs, fat). */
  health?: { metric: string; value: number; unit: string }[];
};

const key = () => (isNewDemo() ? "accountability:demo-quicklog:new" : "accountability:demo-quicklog");

const storage = (): Storage | undefined => {
  try {
    return typeof sessionStorage === "undefined" ? undefined : sessionStorage;
  } catch {
    return undefined;
  }
};

export function readLog(): LogEntry[] {
  try {
    const raw = storage()?.getItem(key());
    const list = raw ? (JSON.parse(raw) as LogEntry[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function addLog(e: Omit<LogEntry, "id" | "at">): LogEntry {
  const entry: LogEntry = { ...e, id: `q${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, at: new Date().toISOString() };
  try {
    storage()?.setItem(key(), JSON.stringify([entry, ...readLog()].slice(0, 500)));
  } catch {
    // Storage full or blocked: the entry still counted in the store where it could.
  }
  return entry;
}

export function clearLog() {
  try {
    storage()?.removeItem(key());
  } catch {
    // Nothing to clear.
  }
}

/** Daily rows (like the Health Sync rows) for water and meals logged between from and to. */
export function healthOverlay(from: string, to: string): Record<string, string>[] {
  const out: Record<string, string>[] = [];
  for (const e of readLog()) {
    if (!e.health || e.date < from || e.date > to) continue;
    for (const h of e.health) out.push({ date: e.date, metric: h.metric, value: String(h.value), unit: h.unit, updated_at: e.at, created_at: e.at });
  }
  return out;
}

/** "9:42 AM" in the person's own clock. */
export const timeOf = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

/** Changes one entry (its detail, label or health rows) in place, keeping when it was logged. */
export function updateLog(id: string, patch: Partial<Omit<LogEntry, "id" | "at" | "date" | "kind">>) {
  try {
    storage()?.setItem(key(), JSON.stringify(readLog().map((e) => (e.id === id ? { ...e, ...patch } : e))));
  } catch {
    // Storage blocked: nothing changes.
  }
}

/** Takes one entry out. */
export function removeLog(id: string) {
  try {
    storage()?.setItem(key(), JSON.stringify(readLog().filter((e) => e.id !== id)));
  } catch {
    // Storage blocked: nothing changes.
  }
}
