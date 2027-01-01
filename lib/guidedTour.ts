"use client";

// The ninja's tour of the app (Jan 1, his call): "once the setup is done, the ninja should give a quick tour of the web
// page, settings, detail page, logging options, and goal setup with calendar." Demo only for now. Where it is stays in
// this tab, so a refresh midway carries on. The screens are in components/GuidedTour.tsx.
import { demoSessionStorage, isDemo, TOUR_KEY } from "./demo";

const EVENT = "guided-tour";

/** The stop the tour is at, or null when it isn't on. */
export function tourAt(): number | null {
  if (!isDemo()) return null;
  try {
    const v = demoSessionStorage()?.getItem(TOUR_KEY);
    return v === null || v === undefined || !/^\d$/.test(v) ? null : Number(v);
  } catch {
    return null;
  }
}

export function keepTourAt(at: number | null) {
  try {
    if (at === null) demoSessionStorage()?.removeItem(TOUR_KEY);
    else demoSessionStorage()?.setItem(TOUR_KEY, String(at));
  } catch {
    // Storage blocked: the tour still runs until the page is refreshed.
  }
}

/** Starts the tour from its first stop, from any page of the demo. */
export function startTour() {
  keepTourAt(0);
  window.dispatchEvent(new Event(EVENT));
}

export function onTourStart(run: () => void) {
  window.addEventListener(EVENT, run);
  return () => window.removeEventListener(EVENT, run);
}
