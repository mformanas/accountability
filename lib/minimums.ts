"use client";

// Daily minimums for number items (steps, protein, water, meditation): the day counts as done once the
// day's number reaches the minimum. Saved per person in the settings tab (key "minimums", JSON by item id).
import { getStore } from "./store";
import { requireUser } from "./session";
import { isStepsCategory, type Category } from "./store/types";

export type Amount = { kind: "steps" | "protein" | "water" | "meditation"; unit: string; step: string; adds: boolean; fallback: number; max: number };

/** Which items take a number, and what that number is. */
export function amountOf(c: Category): Amount | null {
  if (isStepsCategory(c.name)) return { kind: "steps", unit: "steps", step: "1", adds: false, fallback: 7000, max: 200000 };
  if (/protein/i.test(c.name)) return { kind: "protein", unit: "g", step: "1", adds: true, fallback: 100, max: 1000 };
  if (/water|hydrat/i.test(c.name)) return { kind: "water", unit: "glasses", step: "1", adds: true, fallback: 8, max: 50 };
  if (/meditat/i.test(c.name)) return { kind: "meditation", unit: "min", step: "1", adds: true, fallback: 10, max: 1440 };
  return null;
}

export type Minimums = Record<string, number>;

export function cleanMinimums(v: unknown): Minimums {
  let o: unknown = v;
  try {
    if (typeof v === "string") o = JSON.parse(v);
  } catch {
    o = {};
  }
  const out: Minimums = {};
  if (o && typeof o === "object")
    for (const [k, n] of Object.entries(o as Record<string, unknown>)) if (typeof n === "number" && n > 0 && n <= 200000) out[k] = n;
  return out;
}

/**
 * Jan 1 (the switch): a goal saved in Set goals (steps, protein) comes first, then an older per-item minimum, then the
 * built-in default, so a page never holds him to an old number in place of the one he set. Set goals' numbers ride in
 * as "goal:steps" and "goal:protein" (see useData in HabitStatsView).
 */
export const minimumFor = (c: Category, mins: Minimums) => {
  const am = amountOf(c);
  return (am && mins[`goal:${am.kind}`]) || (mins[c.id] ?? am?.fallback ?? 1);
};

export async function loadMinimums(): Promise<Minimums> {
  return cleanMinimums(await getStore().getSetting(requireUser().id, "minimums"));
}

export async function saveMinimums(m: Minimums): Promise<void> {
  await getStore().setSetting(requireUser().id, "minimums", JSON.stringify(cleanMinimums(m)));
}

/** Numbers hidden from Your numbers (keys of the totals), saved per person (key "hidden_totals"). */
export async function loadHidden(): Promise<Set<string>> {
  const v = await getStore().getSetting(requireUser().id, "hidden_totals");
  try {
    const list = v ? JSON.parse(v) : [];
    return new Set(Array.isArray(list) ? list.filter((x: unknown) => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export async function saveHidden(keys: Set<string>): Promise<void> {
  await getStore().setSetting(requireUser().id, "hidden_totals", JSON.stringify([...keys]));
}
