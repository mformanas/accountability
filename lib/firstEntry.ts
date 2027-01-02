"use client";

// Jan 1 (his words): "the webapp should be able to access all the data avaialble." All on every chart starts at his
// first entry of any kind, with no fixed cut-off. Jan 2 (his call, once the full Apple Health history came): finding
// that date reads no Apple Health rows, so it doesn't load years of them; only All, or an older period, does.
import { useEffect, useState } from "react";
import { api } from "./api";
import { todayISO } from "./dates";
import { isDemo } from "./demo";

let kept: { demo: boolean; today: string; p: Promise<string> } | null = null;

/** The date of his first entry (a check-in, a workout, a weigh-in, water, a meal or anything Apple Health sent). Found once and kept
 * until the browser is refreshed, as his Dec 27 rule asks. Today when there is nothing yet. */
export function firstEntry(): Promise<string> {
  const demo = isDemo();
  const today = todayISO();
  if (kept && kept.demo === demo && kept.today === today) return kept.p;
  const p = Promise.all([
    // What he logged in the app itself (check-ins, weigh-ins, workouts, water and meals), read without Apple Health.
    api.typedFirstDate().catch(() => null),
    // The oldest Health date comes from the script, so finding it doesn't load years of Health rows.
    api.healthFirstDate().catch(() => null),
  ]).then((ds) => ds.reduce<string>((m, d) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && d < m ? d : m), today));
  p.catch(() => (kept = null));
  kept = { demo, today, p };
  return p;
}

/** firstEntry() for a component: null while it is being found. */
export function useFirstEntry(): string | null {
  const [first, setFirst] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    firstEntry().then((d) => live && setFirst(d), () => live && setFirst(todayISO()));
    return () => {
      live = false;
    };
  }, []);
  return first;
}
