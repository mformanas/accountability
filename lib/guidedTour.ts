"use client";

// The ninja's tour of the app (Jan 1, his call): "once the setup is done, the ninja should give a quick tour of the web
// page, settings, detail page, logging options, and goal setup with calendar." Demo only for now. Where it is stays in
// this tab, so a refresh midway carries on. The screens are in components/GuidedTour.tsx.
import { demoSessionStorage, TOUR_KEY } from "./demo";
import { tourHere } from "./setupOn";

const EVENT = "guided-tour";

/** `at`: the step it's on. `bare`: this person has no goals yet, so there's no goal page to show. `nolog`: nothing they
 *  could log either, so Log a goal isn't offered and the tour leaves it out. `goal`: the page of the
 *  goal it opens, like "Steps". `was`: while a page is opening, the step they came from: its count stays up until the
 *  page is there. */
export type TourSpot = { at: number; bare: boolean; goal: string; nolog?: boolean; was?: number };

/** Where the tour is, or null when it isn't on. */
export function tourSpot(): TourSpot | null {
  if (!tourHere()) return null;
  try {
    const v = JSON.parse(demoSessionStorage()?.getItem(TOUR_KEY) ?? "null");
    if (!v || !Number.isInteger(v.at) || v.at < 0) return null;
    return { at: v.at, bare: v.bare === true, nolog: v.nolog === true, goal: typeof v.goal === "string" ? v.goal : "", was: Number.isInteger(v.was) && v.was >= 0 ? v.was : undefined };
  } catch {
    return null;
  }
}

/** `opens`: what the page's first paint says while it's on its way (lib/firstPaint.ts). */
export function keepTour(spot: TourSpot | null, opens?: { to: string; count: string }) {
  try {
    if (!spot) demoSessionStorage()?.removeItem(TOUR_KEY);
    else demoSessionStorage()?.setItem(TOUR_KEY, JSON.stringify({ ...spot, ...opens }));
  } catch {
    // Storage blocked: the tour still runs until the page is refreshed.
  }
}

/** Starts the tour from its first step, from any page of the demo. */
export function startTour() {
  keepTour({ at: 0, bare: false, goal: "" });
  window.dispatchEvent(new Event(EVENT));
}

export function onTourStart(run: () => void) {
  window.addEventListener(EVENT, run);
  return () => window.removeEventListener(EVENT, run);
}
