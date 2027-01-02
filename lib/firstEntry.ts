"use client";

// Jan 1 (his words): "the webapp should be able to access all the data avaialble." All on every chart starts at his
// first entry of any kind, with no fixed cut-off, and everything older than a fixed number of days is read too.
import { weighIns } from "./weighIns";
import { useEffect, useState } from "react";
import { api } from "./api";
import { todayISO } from "./dates";
import { isDemo } from "./demo";
import { workoutApi } from "./workoutApi";

/** Earlier than anything the app can hold: reads from here read everything. */
export const EARLIEST = "2000-01-01";

let kept: { demo: boolean; today: string; p: Promise<string> } | null = null;

/** The date of his first entry (a check-in, a workout, a weigh-in or anything Apple Health sent). Found once and kept
 * until the browser is refreshed, as his Dec 27 rule asks. Today when there is nothing yet. */
export function firstEntry(): Promise<string> {
  const demo = isDemo();
  const today = todayISO();
  if (kept && kept.demo === demo && kept.today === today) return kept.p;
  const dates = (rows: { date?: string }[]) => rows.map((r) => r.date ?? "");
  const p = Promise.all([
    api.checkIns(EARLIEST, today).then(dates, () => []),
    // The oldest Health date comes from the script, so finding it doesn't load years of Health rows.
    api.healthFirstDate().then((d) => (d ? [d] : []), () => []),
    workoutApi.history().then(dates, () => []),
    weighIns(EARLIEST, today).then(dates, () => []),
  ]).then((lists) => lists.flat().reduce((m, d) => (/^\d{4}-\d{2}-\d{2}$/.test(d) && d < m ? d : m), today));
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
