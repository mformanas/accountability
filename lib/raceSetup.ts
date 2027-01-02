// The race screens of the first-time setup (Jan 1, his call): "ask if any race is coming and let user put the race
// details and then suggest a plan for them that they can adjust... if the race covers any of the cardio option, then
// don't ask that again." The plan is the one Set goals makes (lib/racePlan.ts); this only reads it for the screens.
import { addDays, todayISO } from "./dates";
import type { GoalStep } from "./onboarding";
import { buildCalendar, levelFor, mondayOf, newRaceId, RACE_ORDER, RACES, weekTotals, longNow, NOW_MAX, type Level, type Now, type Priority, type RaceEntry, type RaceGoal, type RaceKind, type Session } from "./racePlan";

/** The cardio goals that the coming races train for, so the setup doesn't ask for them. */
export function coveredByRaces(races: RaceEntry[], today = todayISO()): GoalStep[] {
  const coming = races.filter((r) => r.date >= today);
  return coming.some((r) => RACES[r.kind].tri) ? ["run", "ride", "swim"] : coming.length ? ["run"] : [];
}

/** Days a week and level worked out from the longest they do now: fewer days for someone who does little. */
export function suggestFor(kind: RaceKind, now: Now): { days: number; level: Level } {
  const { run = 0, ride = 0, swim = 0 } = now;
  const days = RACES[kind].tri ? (run >= 6 || ride >= 18 || swim >= 600 ? 5 : 4) : run < 4 ? 3 : run < 9 ? 4 : 5;
  return { days, level: levelFor(kind, days, now) };
}

/** A race being set up (Jan 2, his call: the setup asks "all these questions as well"): what Set goals asks, as typed
 *  and picked so far. Level and days are left out while they still show the suggestion. */
export type RaceDraft = { id: string; kind: RaceKind | ""; name: string; date: string; priority: Priority; goal: RaceGoal; start: string; run: string; ride: string; swim: string; level?: Level; days?: number; longDay: number };

export const newDraft = (today = todayISO()): RaceDraft => ({ id: newRaceId(), kind: "", name: "", date: "", priority: "A", goal: "finish", start: today, run: "", ride: "", swim: "", longDay: 6 });

/** A saved race, to change it: everything as it was left. */
export function draftOf(r: RaceEntry, today = todayISO()): RaceDraft {
  const has = r.now ? longNow(r.kind, r.days ?? 4, r.now) : {};
  const str = (n: number | undefined, step: number) => (n === undefined ? "" : String(Math.round(n / step) * step));
  return { id: r.id, kind: r.kind, name: r.name, date: r.date, priority: r.priority, goal: r.goal, start: r.start && r.start > today ? r.start : today, run: str(has.run, 0.5), ride: str(has.ride, 1), swim: str(has.swim, 50), level: r.level, days: r.days, longDay: r.longDay ?? 6 };
}

/** What they typed for now: an empty box is left out, so that sport goes by the level. */
export function nowOf(d: Pick<RaceDraft, "kind" | "run" | "ride" | "swim">): Now {
  const tri = !!d.kind && RACES[d.kind].tri;
  const own = (k: "run" | "ride" | "swim") => (d[k].trim() && (tri || k === "run") ? { [k]: Number(d[k]) } : {});
  return { longest: true, ...own("run"), ...own("ride"), ...own("swim") };
}
/** What's wrong with the longest sessions typed, if anything. */
export function nowProblem(now: Now): string | null {
  const ok = (k: "run" | "ride" | "swim") => now[k] === undefined || (now[k]! >= 0 && now[k]! <= NOW_MAX[k]);
  if (!ok("run")) return `Type your longest run from 0 to ${NOW_MAX.run} miles.`;
  if (!ok("ride")) return `Type your longest ride from 0 to ${NOW_MAX.ride} miles.`;
  return ok("swim") ? null : `Type your longest swim from 0 to ${NOW_MAX.swim.toLocaleString("en-US")} meters.`;
}
export const daysFor = (kind: RaceKind | "", days: number) => Math.max(kind && RACES[kind].tri ? 4 : 3, days);

/** The race a draft comes to. What they picked wins; the rest is suggested from what they do now. The plan starts on the
 *  day they picked, however far off the race is (it holds steady until the build-up begins). Before a later start the
 *  dashboard says when it starts (planAhead in lib/racePlan.ts). */
export function raceFrom(d: RaceDraft & { kind: RaceKind }, today = todayISO()): RaceEntry {
  const now = nowOf(d);
  const s = suggestFor(d.kind, now);
  const level = d.level ?? s.level;
  return { id: d.id, kind: d.kind, name: d.name.trim(), date: d.date, goal: d.goal, priority: d.priority, start: d.start > today && d.start <= d.date ? d.start : today, days: daysFor(d.kind, d.days ?? s.days), level, longDay: d.longDay, now: { level, ...now } };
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
export function lookAt(r: RaceEntry, today = todayISO(), draft?: RaceDraft): RaceLook {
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
    const smaller = !draft ? [] : family(r.kind).slice(0, family(r.kind).indexOf(r.kind)).reverse();
    const instead = smaller.find((k) => !lookAt(raceFrom({ ...draft!, kind: k }, today), today).short);
    short = { usual: race.minWeeks, reaches: miles, needs: race.run[0], instead };
  }
  // A start partway through a week makes that week a short one, so the first whole week is the one to show.
  const part = begins > start;
  const at = weeks.length > 1 && (part || today > start) ? addDays(start, 7) : start;
  const show = at < raceWeek ? at : start;
  const week = Array.from({ length: 7 }, (_, i) => ({ date: addDays(show, i), sessions: plan.day(addDays(show, i)).sessions }));
  return { weeks: weeks.length, start: begins, longest, first: totals[part && totals.length > 1 ? 1 : 0], biggest, week, rest: week.filter((d) => d.sessions.every((x) => x.sport === "rest")).length, short };
}
