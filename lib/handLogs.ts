// Water and meals logged by hand on Log a goal, and how they add up with Apple Health.
//
// A hand entry is kept as it was typed (lib/quickLog.ts LogEntry: water in mL, a meal's calories, protein, carbs and
// fat). Each page adds them to the day's Apple Health rows the same way, so the numbers match everywhere.
//
// The rule (so a meal isn't counted twice when it is both typed here and logged in a food app that writes to Apple
// Health, such as MyFitnessPal):
//   - Water typed here always adds to the day's water from Apple Health.
//   - A meal typed here is the same meal as an Apple Health meal on the same day (Health Sync sends each day's meals
//     in its meals_json row) when their calories are within 10%, or within 50 kcal for small meals. Without calories
//     on either, protein within 10% or 5 g decides. Each Apple Health meal matches one typed meal at most, the closest
//     first. A matched meal counts once, with Apple Health's numbers, and shows as "Manual + Apple Health".
//   - A typed meal that matches nothing adds its numbers to the day, and shows as "Manual".
//   - A day with no meal-by-meal data from Apple Health (no meals_json row) can't be matched, so typed meals add.

import type { LogEntry } from "./quickLog";

export type HandEntry = LogEntry & { src?: "manual" | "both" };

type HealthMeal = { kcal?: number; protein_g?: number };

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

/** The typed meal's value of a metric (calories as dietary_energy, protein as protein). */
const valueOf = (e: LogEntry, metric: string) => num(e.health?.find((h) => h.metric === metric)?.value);

/** Apple Health's meals for each day, from the meals_json rows among the daily rows. */
function healthMealsByDay(daily: Record<string, string>[]): Map<string, HealthMeal[]> {
  const out = new Map<string, HealthMeal[]>();
  for (const r of daily) {
    if (r.metric !== "meals_json") continue;
    try {
      const list = JSON.parse(r.value);
      if (Array.isArray(list)) out.set(r.date, list.filter((m) => m && typeof m === "object"));
    } catch {}
  }
  return out;
}

const close = (a: number, b: number, pct: number, abs: number) => Math.abs(a - b) <= Math.max(abs, b * pct);

/**
 * Which typed meals are the same meal as one from Apple Health (their ids), by the rule above. Closest pairs first,
 * each Apple Health meal used once.
 */
export function matchedMeals(entries: LogEntry[], daily: Record<string, string>[]): Set<string> {
  const byDay = healthMealsByDay(daily);
  const pairs: { id: string; day: string; k: number; gap: number }[] = [];
  for (const e of entries) {
    if (e.kind !== "meal") continue;
    const meals = byDay.get(e.date) ?? [];
    const kcal = valueOf(e, "dietary_energy");
    const protein = valueOf(e, "protein");
    meals.forEach((m, k) => {
      const hk = num(m.kcal);
      const hp = num(m.protein_g);
      if (kcal !== undefined && hk !== undefined) {
        if (close(kcal, hk, 0.1, 50)) pairs.push({ id: e.id, day: e.date, k, gap: Math.abs(kcal - hk) / hk });
      } else if (kcal === undefined && hk === undefined && protein !== undefined && hp !== undefined) {
        if (close(protein, hp, 0.1, 5)) pairs.push({ id: e.id, day: e.date, k, gap: Math.abs(protein - hp) / hp });
      }
    });
  }
  pairs.sort((a, b) => a.gap - b.gap || a.id.localeCompare(b.id));
  const usedMeal = new Set<string>();
  const matched = new Set<string>();
  for (const p of pairs) {
    const mk = `${p.day}|${p.k}`;
    if (matched.has(p.id) || usedMeal.has(mk)) continue;
    matched.add(p.id);
    usedMeal.add(mk);
  }
  return matched;
}

/** Each entry with where it counts from: "both" for a typed meal matched with Apple Health, else "manual". */
export function withSources(entries: LogEntry[], daily: Record<string, string>[]): HandEntry[] {
  const matched = matchedMeals(entries, daily);
  return entries.map((e) => ({ ...e, src: matched.has(e.id) ? "both" : "manual" }));
}

/**
 * Daily rows (in Health Sync's row shape) that the typed entries add to the day: every water entry, and every typed
 * meal that matched no Apple Health meal. Rows carry source "manual" and the entry's id.
 */
export function handRows(entries: LogEntry[], daily: Record<string, string>[], from: string, to: string): Record<string, string>[] {
  const matched = matchedMeals(entries, daily);
  const out: Record<string, string>[] = [];
  for (const e of entries) {
    if (!e.health || e.date < from || e.date > to || matched.has(e.id)) continue;
    for (const h of e.health)
      out.push({ date: e.date, metric: h.metric, value: String(h.value), unit: h.unit, updated_at: e.at, created_at: e.at, source: "manual", entry_id: e.id });
  }
  return out;
}
