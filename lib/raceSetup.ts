// The race screens of the first-time setup (Jan 1, his call): "ask if any race is coming and let user put the race
// details and then suggest a plan for them that they can adjust... if the race covers any of the cardio option, then
// don't ask that again." The plan is the one Set goals makes (lib/racePlan.ts); this only reads it for the screens.
import { addDays, todayISO } from "./dates";
import type { GoalStep } from "./onboarding";
import { buildCalendar, levelFor, mondayOf, newRaceId, RACE_ORDER, RACES, weekTotals, type DoingNow, type RaceEntry, type RaceKind, type Session } from "./racePlan";

/** The cardio goals that the coming races train for, so the setup doesn't ask for them. */
export function coveredByRaces(races: RaceEntry[], today = todayISO()): GoalStep[] {
  const coming = races.filter((r) => r.date >= today);
  return coming.some((r) => RACES[r.kind].tri) ? ["run", "ride", "swim"] : coming.length ? ["run"] : [];
}

export type RaceAnswers = { kind: RaceKind; name: string; date: string; now: Omit<DoingNow, "level">; start?: string };

/** A race with a plan that starts from what they do now: fewer days a week for someone who runs little. It starts on
 *  the day they picked, today unless they said otherwise, however far off the race is (the plan holds steady until the
 *  build-up begins). Before a later start the dashboard says when it starts (planAhead in lib/racePlan.ts). */
export function raceFrom(a: RaceAnswers, was?: RaceEntry, today = todayISO()): RaceEntry {
  const days = RACES[a.kind].tri ? (a.now.run >= 8 || a.now.ride >= 25 || a.now.swim >= 1000 ? 5 : 4) : a.now.run < 10 ? 3 : a.now.run < 25 ? 4 : 5;
  const level = levelFor(a.kind, days, a.now);
  return { id: was?.id ?? newRaceId(), kind: a.kind, name: a.name.trim(), date: a.date, goal: "finish", priority: "A", start: a.start && a.start > today && a.start <= a.date ? a.start : today, days, level, longDay: was?.longDay ?? 6, now: { level, ...a.now } };
}

export type RaceLook = {
  /** Weeks from the plan's start through race week. */
  weeks: number;
  /** The day it starts. */
  start: string;
  /** The longest run before the race. */
  longest: { miles: number; date: string } | null;
  first: { run: number; ride: number; swim: number };
  biggest: { run: number; ride: number; swim: number };
  /** The first full week, Monday to Sunday. */
  week: { date: string; sessions: Session[] }[];
  rest: number;
  /** Set when there is no time to build up to the distance safely. */
  short: { usual: number; reaches: number; needs: number; instead?: RaceKind } | null;
};

const family = (k: RaceKind) => RACE_ORDER.filter((x) => RACES[x].tri === RACES[k].tri);

/** What the plan comes to, for the suggestion. */
export function lookAt(r: RaceEntry, today = todayISO(), alone = false): RaceLook {
  const plan = buildCalendar({ shared: { start: r.start ?? today, days: r.days ?? 4, level: r.level ?? "new", longDay: r.longDay ?? 6 }, races: [r], edits: {} });
  const begins = r.start ?? today;
  const start = mondayOf(begins);
  const raceWeek = mondayOf(r.date);
  const weeks: string[] = [];
  for (let m = start; m <= raceWeek; m = addDays(m, 7)) weeks.push(m);
  const training = weeks.length > 1 ? weeks.slice(0, -1) : weeks;
  const totals = training.map((m) => weekTotals(plan, m));
  const biggest = totals.reduce((a, b) => (b.run + b.ride + b.swim / 1000 > a.run + a.ride + a.swim / 1000 ? b : a), totals[0]);
  let longest: RaceLook["longest"] = null;
  let ride = 0;
  for (let d = today > start ? today : start; d < r.date; d = addDays(d, 1))
    for (const x of plan.day(d).sessions) {
      if (x.sport === "run" && x.distance && x.distance > (longest?.miles ?? 0)) longest = { miles: x.distance, date: d };
      if (x.sport === "bike" && x.distance) ride = Math.max(ride, x.distance);
    }
  const race = RACES[r.kind];
  const miles = longest?.miles ?? 0;
  let short: RaceLook["short"] = null;
  if (weeks.length < race.minWeeks || miles < race.run[0] * 0.8 || (race.ride && ride < race.ride[0] * 0.8)) {
    // The longest race of the same sort that there is time to train for.
    const smaller = alone || !r.now ? [] : family(r.kind).slice(0, family(r.kind).indexOf(r.kind)).reverse();
    const instead = smaller.find((k) => !lookAt(raceFrom({ kind: k, name: "", date: r.date, now: r.now!, start: r.start }, undefined, today), today, true).short);
    short = { usual: race.minWeeks, reaches: miles, needs: race.run[0], instead };
  }
  // A start partway through a week makes that week a short one, so the first whole week is the one to show.
  const part = begins > start;
  const at = weeks.length > 1 && (part || today > start) ? addDays(start, 7) : start;
  const show = at < raceWeek ? at : start;
  const week = Array.from({ length: 7 }, (_, i) => ({ date: addDays(show, i), sessions: plan.day(addDays(show, i)).sessions }));
  return { weeks: weeks.length, start: begins, longest, first: totals[part && totals.length > 1 ? 1 : 0], biggest, week, rest: week.filter((d) => d.sessions.every((x) => x.sport === "rest")).length, short };
}
