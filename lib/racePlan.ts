"use client";

// Race training plans (Dec 29). He picks what he's training for (5K up to a half Ironman), the race date, when the
// plan starts, how many days a week he can train, his level, his goal and his long day. The plan below is worked
// out from those inputs every time one changes. It follows the usual shape of endurance plans (easy base, a build
// with harder sessions, a short peak, then a taper into race day, with an easier week every fourth week) and is our
// own formula, not a copy of any published plan. Days he edits by hand are kept by date and win over the formula.
// Dec 29, later: several races at once. Each race is A (main: its own full build, then recovery), B (tune-up: a few
// easier days before, race, easy days after, inside the main plan) or C (training race: swaps in for that day). Races
// after the last A race are planned toward the latest of them. Strength days (leg, push, pull) repeat each week on the
// weekdays he picks on Set goals, and are flagged where they land on a hard run or ride or next to a race.
// Saved per person in the settings tab under "racePlan" (JSON).
import { bumpData } from "./changes";
import { getStore } from "./store";
import { keepAndSend, keptSetting } from "./unsent";
import { requireUser } from "./session";
import { addDays, fromISO, todayISO, toISO } from "./dates";
import { cleanWeight, type WeightGoal } from "./weightGoal";
import { cleanOptions, isOptionsGoal, type GoalOption } from "./goalOptions";

export type RaceKind = "5k" | "10k" | "half" | "marathon" | "sprint" | "olympic" | "half-ironman";
export type Level = "new" | "some" | "experienced";
export type RaceGoal = "finish" | "time";
export type Sport = "run" | "bike" | "swim" | "brick" | "strength" | "cardio" | "rest" | "race";
export type Phase = "Base" | "Build" | "Peak" | "Taper" | "Race week" | "Recovery";
export type Priority = "A" | "B" | "C";

export type Session = {
  sport: Sport;
  title: string;
  /** Miles for run, bike and brick; meters for swim (Dec 29, his call). */
  distance?: number;
  minutes?: number;
  note?: string;
  /** On a race session: which race, for its swim, bike and run distances. */
  race?: RaceKind;
  /** Shown only, never saved: why this strength day sits badly. */
  clash?: string;
};

export type RaceSettings = {
  kind: RaceKind;
  name: string;
  date: string;
  start: string;
  days: number;
  level: Level;
  goal: RaceGoal;
  /** 5 = Saturday, 6 = Sunday (Monday is 0). */
  /** Weekday of the long session, Monday 0 to Sunday 6. */
  longDay: number;
  now?: DoingNow;
};

/** Each race keeps its own plan settings (Dec 29, his call); a race saved before that uses the shared ones. */
export type RaceEntry = { id: string; kind: RaceKind; name: string; date: string; goal: RaceGoal; priority: Priority; start?: string; days?: number; level?: Level; longDay?: number; now?: DoingNow };
/** The longest they run, bike and swim in one go now (miles, miles, meters), asked in the first-time setup and on Set
 *  goals. The race's plan starts no higher than this, whatever level they pick; one left out goes by the level.
 *  Races set up before Jan 2, 2027 hold a usual week's totals instead (no `longest`), which count only for the level
 *  they were worked out for. */
export type DoingNow = { level: Level; run?: number; ride?: number; swim?: number; longest?: true };
export type Now = Omit<DoingNow, "level">;
export type Shared = { start: string; days: number; level: Level; longDay: number };
/** "Every week" drags of plan sessions: that sport's sessions on weekday `from` go to weekday `to` (Monday 0). */
export type DayMove = { sport: Sport; from: number; to: number };
export type RacePlanStore = { shared: Shared; races: RaceEntry[]; edits: Record<string, Session[]>; moves?: DayMove[] };
/** What is saved: the races, his weekly days, his edits, and whether he has answered "training for a race?". */
/** His own daily goals (Dec 29), like "Water 3 L". */
/** One of his own Every day goals. kind (Jan 1, his call): "track" counts a number toward a daily target, "check" is a
 *  yes or no for the day ("I did this today"). Goals saved before it have none; goalKind reads it from the target. */
export type CustomGoal = { id: string; name: string; target?: number; unit: string; kind?: GoalKind; since?: string;
  /** An options goal's choices (lib/goalOptions.ts). */
  options?: GoalOption[];
  /** Jan 1 (his call): "I should be able to add more goals under strength as well." These show under Strength, not Daily goals. */
  section?: GoalSection;
  /** Jan 2 (his call): an options goal is done once any option is logged (the default, as Home meal), or only when all are. */
  count?: "all";
  /** The day it was made inactive. From then on it is on no page but Set goals; what was logged stays. */
  off?: string };
/** The daily moves the app offers, and the day each was made inactive (Jan 1, his call). One with no day is active. */
export type MoveKey = "pushups" | "pullups" | "squats" | "hangMin";
const MOVE_KEYS: MoveKey[] = ["pushups", "pullups", "squats", "hangMin"];
/** Whether something made inactive on `off` is inactive on this day. */
export const isOff = (off: string | undefined, day: string) => !!off && day >= off;
export const isStrengthGoal = (c: CustomGoal) => c.section === "strength";
/**
 * Jan 2 (his call): "doesn't matter where I'm adding a new goal in daily, uh, cardio, nutrition, or strength. Every
 * section should have a way to add a new goal." The dashboard section an own goal shows in; none is Daily goals, as
 * every goal saved before then is.
 */
export type GoalSection = "strength" | "cardio" | "nutrition";
export const sectionOf = (c: CustomGoal): GoalSection | "daily" => c.section ?? "daily";
/** Jan 1 (his call): a number to track, a yes or no, or options of their own like Home meal. */
export type GoalKind = "track" | "check" | "options";
export const goalKind = (c: CustomGoal): GoalKind => c.kind ?? (isOptionsGoal(c) ? "options" : c.target ? "track" : "check");
export type SavedPlan = RacePlanStore & { split: SplitDays | null; askedRace?: boolean; weight?: WeightGoal; custom?: CustomGoal[]; movesOff?: Partial<Record<MoveKey, string>>; swimUnit?: "m" };
/** Weekdays (Monday 0) for each strength day. cardio is kept only so older saved plans still read; it no longer shows (Jan 2). */
export type SplitDays = { legs: number[]; push: number[]; pull: number[]; cardio: number[] };

type Race = {
  label: string;
  tri: boolean;
  /** Peak long run (mi) for new / some / experienced. */
  run: [number, number, number];
  ride?: [number, number, number];
  swim?: [number, number, number];
  minWeeks: number;
  recWeeks: number;
  taper: number;
  /** Weeks of easy training after the race before the next build. */
  recovery: number;
  /** Race-day distances: run and bike in miles, swim in meters. */
  split: { run: number; ride?: number; swim?: number };
  raceLine: string;
};

export const RACES: Record<RaceKind, Race> = {
  "5k": { label: "5K", tri: false, run: [4, 5, 6], minWeeks: 4, recWeeks: 8, taper: 1, recovery: 1, split: { run: 3.1 }, raceLine: "Race: 5K (3.1 mi)" },
  "10k": { label: "10K", tri: false, run: [7, 8, 10], minWeeks: 6, recWeeks: 10, taper: 1, recovery: 1, split: { run: 6.2 }, raceLine: "Race: 10K (6.2 mi)" },
  half: { label: "Half marathon", tri: false, run: [10, 12, 13], minWeeks: 8, recWeeks: 12, taper: 2, recovery: 2, split: { run: 13.1 }, raceLine: "Race: half marathon (13.1 mi)" },
  marathon: { label: "Marathon", tri: false, run: [18, 20, 20], minWeeks: 12, recWeeks: 16, taper: 3, recovery: 3, split: { run: 26.2 }, raceLine: "Race: marathon (26.2 mi)" },
  sprint: { label: "Sprint triathlon", tri: true, run: [3, 4, 5], ride: [15, 20, 25], swim: [750, 900, 1100], minWeeks: 6, recWeeks: 10, taper: 1, recovery: 1, split: { run: 3.1, ride: 12.4, swim: 750 }, raceLine: "Race: sprint triathlon (750 m swim, 12.4 mi bike, 3.1 mi run)" },
  olympic: { label: "Olympic triathlon", tri: true, run: [6, 7, 8], ride: [25, 35, 40], swim: [1400, 1650, 2000], minWeeks: 8, recWeeks: 12, taper: 2, recovery: 1, split: { run: 6.2, ride: 24.8, swim: 1500 }, raceLine: "Race: Olympic triathlon (1,500 m swim, 24.8 mi bike, 6.2 mi run)" },
  "half-ironman": { label: "Half Ironman", tri: true, run: [10, 12, 13], ride: [45, 56, 62], swim: [1800, 2300, 2750], minWeeks: 12, recWeeks: 16, taper: 2, recovery: 2, split: { run: 13.1, ride: 56, swim: 1900 }, raceLine: "Race: half Ironman (1,900 m swim, 56 mi bike, 13.1 mi run)" },
};

export const RACE_ORDER: RaceKind[] = ["5k", "10k", "half", "marathon", "sprint", "olympic", "half-ironman"];

export const LEVELS: { key: Level; label: string }[] = [
  { key: "new", label: "New to this distance" },
  { key: "some", label: "Done it before" },
  { key: "experienced", label: "Experienced" },
];

export const SPORT_LABEL: Record<Sport, string> = {
  run: "Run",
  bike: "Bike",
  swim: "Swim",
  brick: "Brick run",
  strength: "Strength",
  cardio: "Cardio",
  rest: "Rest",
  race: "Race",
};

export const unitOf = (s: Sport) => (s === "swim" ? "m" : s === "run" || s === "bike" || s === "brick" || s === "race" ? "mi" : "");

export const minDays = (k: RaceKind) => (RACES[k].tri ? 4 : 3);

/** A Sunday about 12 weeks out. */
/** A race's own plan settings, falling back to the shared ones; triathlons need at least 4 days a week. */
export function raceSettingsOf(r: RaceEntry, shared: Shared): Shared {
  const days = Math.min(6, Math.max(RACES[r.kind].tri ? 4 : 3, r.days ?? shared.days));
  return { start: r.start ?? shared.start, days, level: r.level ?? shared.level, longDay: r.longDay ?? shared.longDay };
}

/** Plan start that fits the race: the usual build length back from race day, but not before this week. */
export function suggestedStart(kind: RaceKind, date: string, today = todayISO()) {
  const back = addDays(mondayOf(date), -7 * (RACES[kind].recWeeks - 1));
  const now = mondayOf(today);
  return back < now ? now : back;
}

export function defaultRaceDate(today = todayISO()) {
  const twelve = addDays(today, 7 * 12);
  return addDays(twelve, (13 - weekdayOf(twelve)) % 7);
}

export const newRaceId = () => Math.random().toString(36).slice(2, 10);

export function defaultStore(today = todayISO()): RacePlanStore {
  return { shared: { start: today, days: 4, level: "some", longDay: 6 }, races: [], edits: {} };
}

export const PRIORITY_LABEL: Record<Priority, string> = { A: "A: main race", B: "B: tune-up", C: "C: training race" };

const LEVEL_I: Record<Level, number> = { new: 0, some: 1, experienced: 2 };
/** Where the plan starts, as a share of the peak long session. */
const START_SHARE: Record<Level, number> = { new: 0.4, some: 0.55, experienced: 0.65 };
/** The most a long session grows a week, so short plans stay safe. */
const STEP = { run: 1, ride: 5, swim: 200 };

const r05 = (n: number) => Math.max(0.5, Math.round(n * 2) / 2);
const r1 = (n: number) => Math.max(1, Math.round(n));
const r100 = (n: number) => Math.max(100, Math.round(n / 100) * 100);

/** Monday of the week holding this date. */
export function mondayOf(iso: string) {
  const d = fromISO(iso);
  return addDays(iso, -((d.getDay() + 6) % 7));
}
export const weekdayOf = (iso: string) => (fromISO(iso).getDay() + 6) % 7;

export type PlanDay = {
  date: string;
  sessions: Session[];
  /** What the formulas give this day, before his edits. */
  generated: Session[];
  phase: Phase | null;
  edited: boolean;
  /** Races on this day. */
  races: RaceEntry[];
};
export type PhaseSpan = { phase: Phase; from: string; to: string; race: string };
export type RaceRole = { race: RaceEntry; role: "main" | "tune-up" | "training"; weeks: number; promoted: boolean };
export type Plan = {
  day: (date: string) => PlanDay;
  first: string | null;
  last: string | null;
  phases: PhaseSpan[];
  roles: RaceRole[];
  warnings: string[];
  /** Workout days that sit badly: the date, which workout day, and why. */
  clashes: { date: string; title: string; why: string }[];
};

/** The long run's share of a week's miles, by days a week. */
const longShare = (days: number) => (days <= 3 ? 0.4 : days === 4 ? 0.35 : days === 5 ? 0.3 : 0.27);
/** The longest sessions they do now; worked out from a week's totals for a race that holds those. */
export function longNow(kind: RaceKind, days: number, now: Now): { run?: number; ride?: number; swim?: number } {
  if (now.longest) return now;
  const { run = 0, ride = 0, swim = 0 } = now;
  if (!RACES[kind].tri) return { run: run * longShare(days), ride: 0, swim: 0 };
  return { run: run / (days >= 6 ? 1.85 : 1.45), ride: ride / 1.45, swim: swim / (days >= 5 ? 1.8 : 1) };
}
/** The level whose first week is closest to what they do now without passing it; "new" when none fits. */
export function levelFor(kind: RaceKind, days: number, now: Now): Level {
  const r = RACES[kind];
  const has = longNow(kind, days, now);
  const fits = (l: Level) => {
    const i = LEVEL_I[l];
    return (has.run ?? 0) >= r.run[i] * START_SHARE[l] && (!r.ride || (has.ride ?? 0) >= r.ride[i] * START_SHARE[l]) && (!r.swim || (has.swim ?? 0) >= r.swim[i] * START_SHARE[l]);
  };
  return (["experienced", "some"] as Level[]).find(fits) ?? "new";
}

type WeekShape = { phase: Phase; share: number; ramp: number };
type Block = { days: Map<string, { sessions: Session[]; phase: Phase }>; phases: { phase: Phase; from: string; to: string }[]; weeks: number; warning: string | null };

const article = (label: string) => (/^[aeiou]/i.test(label) ? "an" : "a");
const lower = (label: string) => (/^(Half marathon|Marathon|Sprint triathlon)$/.test(label) ? label.toLowerCase() : label);
const baseTitle = (r: RaceEntry) => r.name.trim() || RACES[r.kind].label;
export const raceTitle = baseTitle;
const weeksBetween = (fromMon: string, toMon: string) => Math.round((fromISO(toMon).getTime() - fromISO(fromMon).getTime()) / (7 * 864e5));

/**
 * One race's build. Weeks run Monday to Sunday and count back from race week.
 * Taper: the race's usual taper weeks (one fewer when time is short). Before it, a ramp of up to the
 * recommended weeks less the taper grows the long sessions from the start level to the peak; any weeks before the
 * ramp hold the start level. Every fourth ramp week is easier (75%). The ramp's last fifth is Peak, the 35% before it
 * Build, the rest Base. The start comes from this race's own level, whatever other races are planned (Jan 2, his call:
 * "if I have entered new to this distance, the plan should be according to that").
 */
function buildBlock(s: RaceSettings): Block {
  const race = RACES[s.kind];
  const raceMon = mondayOf(s.date);
  const startMon = mondayOf(s.start <= s.date ? s.start : s.date);
  const weeks = Math.max(1, weeksBetween(startMon, raceMon) + 1);
  const taper = weeks <= 2 ? 1 : weeks >= race.recWeeks ? race.taper : Math.max(1, race.taper - 1);
  const before = weeks - taper;

  const lv = LEVEL_I[s.level];
  const share = START_SHARE[s.level];
  // Someone who said what they do now starts there, up to 85% of the longest the plan gets to.
  const now = s.now && (s.now.longest || s.now.level === s.level) ? longNow(s.kind, s.days, s.now) : null;
  const from = (top: number, has: number | undefined, least: number) => (has === undefined ? top * share : Math.min(top * 0.85, Math.max(least, has)));
  const start = {
    run: Math.max(2, from(race.run[lv], now?.run, 2)),
    ride: race.ride ? from(race.ride[lv], now?.ride, 5) : 0,
    swim: race.swim ? from(race.swim[lv], now?.swim, 200) : 0,
  };
  // From what they do now, the build-up gets the weeks it needs when there's time, and the first week is where they are.
  const needs = now ? 1 + Math.ceil(Math.max((race.run[lv] - start.run) / STEP.run, ((race.ride?.[lv] ?? 0) - start.ride) / STEP.ride, ((race.swim?.[lv] ?? 0) - start.swim) / STEP.swim)) : 0;
  const rampWeeks = Math.min(before, Math.max(1, race.recWeeks - race.taper, needs));
  const holdWeeks = before - rampWeeks;
  const peakWeeks = Math.min(3, Math.max(rampWeeks > 2 ? 1 : 0, Math.round(rampWeeks * 0.2)));
  const buildWeeks = Math.min(6, Math.round(rampWeeks * 0.35));
  const steps = now ? rampWeeks - 1 : rampWeeks;
  const peak = {
    run: Math.min(race.run[lv], (now ? start.run : race.run[lv] * share) + STEP.run * steps),
    ride: race.ride ? Math.min(race.ride[lv], start.ride + STEP.ride * steps) : 0,
    swim: race.swim ? Math.min(race.swim[lv], start.swim + STEP.swim * steps) : 0,
  };

  const shapes: WeekShape[] = [];
  for (let w = 0; w < weeks; w++) {
    if (w < holdWeeks) shapes.push({ phase: "Base", share: 1, ramp: 0 });
    else if (w < before) {
      const i = w - holdWeeks;
      const t = rampWeeks <= 1 ? 1 : i / (rampWeeks - 1);
      const easy = i % 4 === 3 && i !== rampWeeks - 1;
      const phase: Phase = i >= rampWeeks - peakWeeks ? "Peak" : i >= rampWeeks - peakWeeks - buildWeeks ? "Build" : "Base";
      shapes.push({ phase, share: easy ? 0.75 : 1, ramp: t });
    } else {
      const left = weeks - w; // taper weeks left including race week
      const mult = left === 1 ? 0.4 : left === 2 ? (taper === 3 ? 0.6 : 0.65) : 0.75;
      shapes.push({ phase: left === 1 ? "Race week" : "Taper", share: mult, ramp: 1 });
    }
  }

  const days: Block["days"] = new Map();
  const phases: Block["phases"] = [];
  for (let w = 0; w < weeks; w++) {
    const mon = addDays(startMon, w * 7);
    const sh = shapes[w];
    const lerp = (a: number, b: number) => (a + (b - a) * sh.ramp) * sh.share;
    const vol = { run: lerp(start.run, peak.run), ride: lerp(start.ride, peak.ride), swim: lerp(start.swim, peak.swim) };
    const week = race.tri ? triWeek(s, sh.phase, vol) : runWeek(s, sh.phase, vol);
    if (now && s.now!.run === 0 && (sh.phase === "Base" || weeks < race.minWeeks)) week.forEach((day, d) => (week[d] = day.map(runWalk)));
    if (sh.phase === "Race week") raceWeek(week, weekdayOf(s.date), race, s.kind);
    const last = phases[phases.length - 1];
    if (last && last.phase === sh.phase) last.to = addDays(mon, 6);
    else phases.push({ phase: sh.phase, from: mon, to: addDays(mon, 6) });
    for (let d = 0; d < 7; d++) days.set(addDays(mon, d), { sessions: week[d], phase: sh.phase });
  }

  let warning: string | null = null;
  if (weeks < race.minWeeks)
    warning = `${weeks} ${weeks === 1 ? "week" : "weeks"} is short for ${article(race.label)} ${lower(race.label)}; plans usually take at least ${race.minWeeks}. The long sessions are capped so they grow safely, so they may not reach full length.`;
  else if (weeks < race.recWeeks) warning = `${weeks} weeks works, though ${race.recWeeks} gives more room, so the base is shorter.`;
  return { days, phases, weeks, warning };
}

/** The first weeks for someone who doesn't run yet: nothing quick, and walking is part of it. */
const runWalk = (x: Session): Session => (x.sport === "run" ? { ...x, title: x.title === "Easy run + strides" ? "Easy run" : x.title, note: "Easy. Mix running and walking as you need." } : x);

/** Easy weeks after a main race: the same week shape at 60% of the start level, nothing hard, no long sessions. */
function recoveryWeek(s: RaceSettings): Session[][] {
  const race = RACES[s.kind];
  const lv = LEVEL_I[s.level];
  const v = { run: Math.max(2, race.run[lv] * 0.35), ride: race.ride ? race.ride[lv] * 0.35 : 0, swim: race.swim ? race.swim[lv] * 0.35 : 0 };
  const easy = { ...s, goal: "finish" as RaceGoal, days: Math.min(s.days, race.tri ? 4 : 3) };
  return (race.tri ? triWeek(easy, "Base", v) : runWeek(easy, "Base", v)).map((day) =>
    day.map((x) =>
      x.title === "Long run" ? { ...x, title: "Easy run", note: "Recovery week: easy, short." } : x.title === "Long ride" ? { ...x, title: "Easy ride", note: "Recovery week: easy spin." } : { ...x, note: x.sport === "rest" ? x.note : "Recovery week: keep it easy." },
    ),
  );
}

const HARD = /^(long run|long ride|tempo run|intervals|hill repeats|race-pace run|bike intervals|brick run)$/i;
const halve = (list: Session[]): Session[] =>
  list.map((x) =>
    x.sport === "rest" || x.sport === "race"
      ? x
      : {
          ...x,
          title: x.sport === "bike" ? "Easy ride" : x.sport === "swim" ? "Easy swim" : "Easy run",
          distance: x.distance ? (x.sport === "swim" ? r100(x.distance / 2) : r05(x.distance / 2)) : x.distance,
          note: "Easy, around a race.",
        },
  );

function raceSession(r: RaceEntry, note: string): Session {
  const line = RACES[r.kind].raceLine.replace(/^Race: (.)/, (_, c: string) => c.toUpperCase());
  return { sport: "race", title: r.name.trim() ? `${r.name.trim()}: ${line}` : line, race: r.kind, note };
}

/** One week of a race's plan, Monday first. A day is null before the plan's start day. */
type PlanWeek = { phase: Phase; days: (Session[] | null)[] };
type RacePlan = { race: RaceEntry; settings: RaceSettings; weeks: Map<string, PlanWeek> };

const QUALITY = /tempo|interval|hill|race.pace|strides/i;
const isLong = (x: Session) => /^long (run|ride)$/i.test(x.title);
/** A week's sessions of one sport, the long one first, then the one with a purpose, then by distance. */
const ranked = (w: PlanWeek, sport: Sport) =>
  w.days
    .flatMap((list, d) => (list ?? []).filter((x) => x.sport === sport).map((x) => ({ d, x })))
    .sort((a, b) => Number(isLong(b.x)) - Number(isLong(a.x)) || Number(QUALITY.test(b.x.title)) - Number(QUALITY.test(a.x.title)) || (b.x.distance ?? 0) - (a.x.distance ?? 0));
const REST: Session = { sport: "rest", title: "Rest" };
const active = (list: Session[] | null | undefined) => !!list?.some((x) => x.sport !== "rest");

/**
 * Two plans in one week (Jan 2, his calls: "the final plan should be total of everything", "they should always
 * share", "same with biking and swimming"). A sport that both train is shared, never added up: their long sessions
 * become one, then their next ones, and so on, each as long as the longer of the two. What only one of them has is
 * added on a day without that sport, within the training days a week of the busier plan, and left out when there is
 * no such day. `a` sets the days; the race that comes first decides what a shared harder session is.
 */
function share(a: PlanWeek, b: PlanWeek, most: number, aFirst: boolean): PlanWeek {
  const days = a.days.map((x) => (x ? [...x] : x));
  const out: PlanWeek = { phase: aFirst ? a.phase : b.phase, days };
  const put = (d: number, x: Session) => (days[d] = [...(days[d] ?? []).filter((y) => y.sport !== "rest"), x]);
  for (const sport of ["run", "bike", "swim"] as Sport[]) {
    const mine = ranked(a, sport);
    ranked(b, sport).forEach(({ d, x }, i) => {
      const m = mine[i];
      if (m) {
        const [near, far] = aFirst ? [m.x, x] : [x, m.x];
        const longer = (x.distance ?? 0) > (m.x.distance ?? 0) ? x : (x.distance ?? 0) < (m.x.distance ?? 0) ? m.x : near;
        const kind = isLong(m.x) || isLong(x) ? (isLong(m.x) ? (longer === x && isLong(x) ? x : m.x) : x) : QUALITY.test(near.title) ? near : QUALITY.test(far.title) ? far : longer;
        days[m.d] = days[m.d]!.map((y) => (y === m.x ? { ...kind, distance: longer.distance } : y));
        return;
      }
      const open = (k: number) => days[k] !== undefined && !(days[k] ?? []).some((y) => y.sport === sport || isLong(y)) && (days[k] !== null || b.days[k] !== null);
      const busy = days.filter(active).length;
      const spot = [d, ...[0, 1, 2, 3, 4, 5, 6].filter((k) => k !== d).sort((k, l) => (days[k]?.filter((y) => y.sport !== "rest").length ?? 0) - (days[l]?.filter((y) => y.sport !== "rest").length ?? 0))].find((k) => open(k) && (active(days[k]) || busy < most));
      if (spot !== undefined) put(spot, isLong(x) ? { ...x, title: sport === "bike" ? "Easy ride" : "Easy run" } : x);
    });
  }
  // A short run off the bike: one, as long as the longer of the two, on the long ride's day.
  const brick = [a, b].flatMap((w) => w.days.flatMap((l) => (l ?? []).filter((x) => x.sport === "brick"))).sort((x, y) => (y.distance ?? 0) - (x.distance ?? 0))[0];
  const ride = days.findIndex((l) => l?.some((x) => x.sport === "bike" && isLong(x)));
  if (brick && ride >= 0) days[ride] = [...days[ride]!.filter((x) => x.sport !== "brick"), brick];
  b.days.forEach((l, d) => l && !days[d] && (days[d] = [REST]));
  return out;
}

const LEADS: Phase[] = ["Race week", "Taper", "Recovery"];
/** A week of the calendar from every race's plan that trains in it. Around a race (its taper, race week and the easy
 *  weeks after), that race alone decides its own sports, so a longer plan never puts back what should be easy. */
function shareWeek(mon: string, plans: RacePlan[]): PlanWeek {
  const here = plans.filter((p) => p.weeks.has(mon)).map((p) => ({ p, w: p.weeks.get(mon)! }));
  if (here.length === 1) return here[0].w;
  const leads = here.filter((x) => LEADS.includes(x.w.phase)).sort((x, y) => LEADS.indexOf(x.w.phase) - LEADS.indexOf(y.w.phase));
  const rest = here.filter((x) => !leads.includes(x));
  // The rest share: the plan with the most sports, then the most days, sets the week.
  const sports = (k: RaceKind) => (RACES[k].tri ? 3 : 1);
  rest.sort((x, y) => sports(y.p.race.kind) - sports(x.p.race.kind) || y.p.settings.days - x.p.settings.days);
  let all = null as { w: PlanWeek; date: string } | null;
  const most = Math.max(...here.map((x) => x.p.settings.days));
  for (const { p, w } of rest) {
    const date = p.race.date;
    all = all ? { w: share(all.w, w, most, all.date <= date), date: all.date <= date ? all.date : date } : { w, date };
  }
  if (!leads.length) return all!.w;

  const taken = new Set<Sport>();
  const days: (Session[] | null)[] = Array.from({ length: 7 }, () => null);
  const add = (w: PlanWeek, ok: (d: number) => boolean, as: (x: Session) => Session = (x) => x) =>
    w.days.forEach((list, d) => {
      if (!list) return;
      const keep = list.filter((x) => x.sport === "race" || (x.sport !== "rest" && !taken.has(x.sport) && ok(d))).map(as);
      const had = (days[d] ?? []).filter((x) => x.sport !== "rest");
      days[d] = had.length || keep.length ? [...had, ...keep] : days[d] ?? list.filter((x) => x.sport === "rest").concat(list.some((x) => x.sport === "rest") ? [] : [REST]);
    });
  let clear: (d: number) => boolean = () => true;
  for (const { p, w } of leads) {
    add(w, clear);
    for (const x of RACES[p.race.kind].tri ? (["run", "bike", "swim", "brick"] as Sport[]) : (["run", "brick"] as Sport[])) taken.add(x);
    // Nothing else from two days before the race to the end of its week.
    if (w.phase === "Race week") {
      const was = clear;
      const race = weekdayOf(p.race.date);
      clear = (d) => was(d) && d < race - 2;
    }
  }
  // After a half marathon or longer, the first week is easy in the other sports too.
  const tired = leads.some(({ p, w }) => w.phase === "Recovery" && RACES[p.race.kind].recovery > 1 && mondayOf(p.race.date) === addDays(mon, -7));
  if (all) add(all.w, clear, tired ? (x) => halve([x])[0] : undefined);
  return { phase: leads[0].w.phase, days };
}

/**
 * The whole calendar: every main race gets its own plan, from its own start and level, and weeks with more than one
 * are shared. B and C races are laid over that, his weekly strength days are added, and his edited days replace
 * whatever is there.
 */
export function buildCalendar(store: RacePlanStore, split: SplitDays | null = null): Plan {
  const { shared, edits } = store;
  const warnings: string[] = [];
  const roles: RaceRole[] = [];
  const phases: PhaseSpan[] = [];
  const base = new Map<string, { sessions: Session[]; phase: Phase }>();
  const raceDays = new Map<string, RaceEntry[]>();

  const all = [...store.races].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  // Two races with the same name get their dates in messages, so they can be told apart.
  const dup = (r: RaceEntry) => all.filter((x) => baseTitle(x) === baseTitle(r)).length > 1;
  const raceTitle = (r: RaceEntry) => (dup(r) ? `${baseTitle(r)} on ${fromISO(r.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : baseTitle(r));
  for (const r of all) raceDays.set(r.date, [...(raceDays.get(r.date) ?? []), r]);
  const startOf = (r: RaceEntry) => raceSettingsOf(r, shared).start;
  const early = all.filter((r) => r.date < startOf(r));
  if (early.length) warnings.push(`${early.map(raceTitle).join(", ")} ${early.length === 1 ? "is" : "are"} before the plan starts, so only the race day shows.`);
  const races = all.filter((r) => r.date >= startOf(r));

  // Main races: every A race, plus the latest race after the last A race (or the latest race when none is A).
  const mains: RaceEntry[] = [];
  const promoted = new Set<string>();
  for (const r of races) if (r.priority === "A") mains.push(r);
  const lastA = mains.length ? mains[mains.length - 1].date : "";
  const after = races.filter((r) => r.priority !== "A" && r.date > lastA);
  if (after.length) {
    const target = after[after.length - 1];
    mains.push(target);
    promoted.add(target.id);
  }
  // Two main races on one day: the first keeps its build, the rest are laid over it.
  const mainList: RaceEntry[] = [];
  for (const r of mains) {
    if (mainList.some((m) => m.date === r.date)) warnings.push(`${raceTitle(r)} is on the same day as another main race.`);
    else mainList.push(r);
  }

  // Each main race builds its own plan, from its own start and level, whatever the other races are; then weeks that
  // more than one of them trains in are put together (Jan 2, his calls; shareWeek below).
  const plans: RacePlan[] = [];
  for (const m of mainList) {
    const own = raceSettingsOf(m, shared);
    const s: RaceSettings = { ...own, kind: m.kind, name: m.name, date: m.date, goal: m.goal, start: mondayOf(own.start), ...(m.now ? { now: m.now } : {}) };
    const b = buildBlock(s);
    const weeks = new Map<string, PlanWeek>();
    for (const [d, v] of b.days) {
      const mon = mondayOf(d);
      if (!weeks.has(mon)) weeks.set(mon, { phase: v.phase, days: [] });
      // Weeks are planned whole, Monday to Sunday, but nothing is planned before the day the plan starts.
      weeks.get(mon)!.days[weekdayOf(d)] = d >= own.start ? v.sessions : null;
    }
    for (const p of b.phases) phases.push({ ...p, from: p.from < own.start && p.to >= own.start ? own.start : p.from, race: raceTitle(m) });
    if (b.warning) warnings.push(`${raceTitle(m)}: ${b.warning}`);
    roles.push({ race: m, role: "main", weeks: b.weeks, promoted: promoted.has(m.id) });

    // Easy weeks after the race, up to the week of the next one.
    const recStart = addDays(mondayOf(m.date), 7);
    const next = mainList[mainList.indexOf(m) + 1];
    const recWeek = recoveryWeek(s);
    let recWeeks = 0;
    for (; recWeeks < RACES[m.kind].recovery; recWeeks++) {
      const mon = addDays(recStart, recWeeks * 7);
      if (next && mon >= mondayOf(next.date)) break;
      weeks.set(mon, { phase: "Recovery", days: recWeek });
    }
    if (recWeeks) phases.push({ phase: "Recovery", from: recStart, to: addDays(recStart, recWeeks * 7 - 1), race: raceTitle(m) });
    if (next && mondayOf(next.date) < addDays(recStart, RACES[m.kind].recovery * 7) && mondayOf(next.date) >= recStart)
      warnings.push(`${raceTitle(next)} comes before your recovery from ${raceTitle(m)} is over, so take it easy.`);
    plans.push({ race: m, settings: s, weeks });
  }
  for (const mon of new Set(plans.flatMap((p) => [...p.weeks.keys()]))) {
    const week = shareWeek(mon, plans);
    week.days.forEach((sessions, d) => sessions && base.set(addDays(mon, d), { sessions, phase: week.phase }));
  }

  // His "every week" drags: move that sport's sessions to the other weekday, in every planned week, except
  // where either day is a race day.
  for (const mv of store.moves ?? []) {
    if (mv.from === mv.to) continue;
    const mondays = new Set([...base.keys()].map(mondayOf));
    for (const mon of mondays) {
      const a = addDays(mon, mv.from);
      const b2 = addDays(mon, mv.to);
      const src = base.get(a);
      const dst = base.get(b2);
      if (!src || !dst || raceDays.has(a) || raceDays.has(b2)) continue;
      const moving = src.sessions.filter((x) => x.sport === mv.sport);
      if (!moving.length) continue;
      const left = src.sessions.filter((x) => x.sport !== mv.sport);
      base.set(a, { ...src, sessions: left.length ? left : [{ sport: "rest", title: "Rest" }] });
      base.set(b2, { ...dst, sessions: [...dst.sessions.filter((x) => x.sport !== "rest"), ...moving] });
    }
  }

  // Tune-up (B) and training (C) races, laid over the main plan.
  const mainIds = new Set(mainList.map((m) => m.id));
  for (const r of races) {
    if (mainIds.has(r.id)) continue;
    const role = r.priority === "C" ? "training" : "tune-up";
    roles.push({ race: r, role, weeks: 0, promoted: false });
    const clashMain = mainList.find((m) => m.date === r.date);
    if (clashMain && r.priority === "A") continue;
    if (clashMain) {
      warnings.push(`${raceTitle(r)} is on the same day as ${raceTitle(clashMain)}.`);
      continue;
    }
    const at = (d: string) => base.get(d) ?? { sessions: [{ sport: "rest", title: "Rest" } as Session], phase: "Base" as Phase };
    const put = (d: string, sessions: Session[]) => base.set(d, { sessions, phase: at(d).phase });
    if (role === "tune-up") {
      put(addDays(r.date, -3), halve(at(addDays(r.date, -3)).sessions));
      put(addDays(r.date, -2), [{ sport: "rest", title: "Rest" }]);
      put(addDays(r.date, -1), [{ sport: RACES[r.kind].tri ? "bike" : "run", title: "Shakeout", minutes: 15, note: "Very easy, a few short pickups." }]);
      put(r.date, [raceSession(r, "Tune-up race: a good effort, not an all-out one.")]);
      put(addDays(r.date, 1), [{ sport: "rest", title: "Recover", note: "Walk, stretch, rest." }]);
      put(addDays(r.date, 2), halve(at(addDays(r.date, 2)).sessions));
    } else {
      put(r.date, [raceSession(r, "Training race: run it at training effort, like a long session.")]);
      put(addDays(r.date, 1), [{ sport: "rest", title: "Recover", note: "Easy day after the race." }]);
    }
    const soon = mainList.find((m) => m.date > r.date && weeksBetween(r.date, m.date) < 2 && fromISO(m.date).getTime() - fromISO(r.date).getTime() < 14 * 864e5);
    if (soon && r.priority === "B")
      warnings.push(`${raceTitle(r)} is less than two weeks before ${raceTitle(soon)}. Think about running it easy, or making it a C race.`);
  }

  const days = [...base.keys()].sort();
  const first = days[0] ?? null;
  const last = days[days.length - 1] ?? null;

  const isRaceDay = (d: string) => raceDays.has(d);
  const strengthFor = (date: string, sessions: Session[]): Session[] => {
    if (!split || isRaceDay(date)) return [];
    const wd = weekdayOf(date);
    const out: Session[] = [];
    const hardDay = sessions.some((x) => HARD.test(x.title));
    const next = raceDays.get(addDays(date, 1));
    const raceNear = next ? `the day before ${raceTitle(next[0])}` : null;
    const add = (title: string, legs: boolean) => {
      const hard = sessions.find((x) => HARD.test(x.title));
      const dist = hard?.distance ? ` (${hard.distance.toLocaleString("en-US")} ${unitOf(hard.sport)})` : "";
      const clash = raceNear ? `On ${raceNear}` : legs && hardDay && hard ? `Same day as your ${hard.title.toLowerCase()}${dist}` : undefined;
      out.push({ sport: "strength", title, clash });
    };
    if (split.legs.includes(wd)) add("Leg day", true);
    if (split.push.includes(wd)) add("Push day", false);
    if (split.pull.includes(wd)) add("Pull day", false);
    return out;
  };

  const day = (date: string): PlanDay => {
    const b = base.get(date);
    const raceHere = raceDays.get(date) ?? [];
    let gen = b ? b.sessions : raceHere.length ? [raceSession(raceHere[0], "Race day.")] : [];
    gen = [...gen.filter((x) => x.sport !== "rest" || !split), ...strengthFor(date, gen)];
    if (b && !gen.length) gen = [{ sport: "rest", title: "Rest" }];
    const edit = edits[date];
    return { date, generated: gen, sessions: edit ?? gen, phase: b?.phase ?? null, edited: !!edit, races: raceHere };
  };

  const clashes: Plan["clashes"] = [];
  if (first && last && split)
    for (let d = first; d <= last; d = addDays(d, 1))
      for (const x of day(d).sessions) if (x.clash) clashes.push({ date: d, title: x.title, why: x.clash });

  return { day, first, last, phases, roles, warnings, clashes };
}

/** Planned run and bike miles and swim meters for the week starting on this Monday (race days count their splits). */
/** Planned run and bike miles and swim meters from one day to another (inclusive); race days count their splits. */
/** While the race plan hasn't begun on `day`: when it does, for the dashboard. `first`: it has started, but its first
 *  training is still to come. Null once there has been any, or with no race ahead. */
export function planAhead(store: SavedPlan, plan: Plan, day: string): { date: string; first: boolean } | null {
  const starts = store.races.filter((r) => r.date >= day).map((r) => raceSettingsOf(r, store.shared).start);
  if (!starts.length) return null;
  const start = starts.sort()[0];
  if (start > day) return { date: start, first: false };
  for (let d = start, n = 0; n < 14; d = addDays(d, 1), n++) if (plan.day(d).generated.some((x) => x.sport !== "rest" && x.sport !== "strength")) return d > day ? { date: d, first: true } : null;
  return null;
}

export function plannedBetween(plan: Plan, from: string, to: string) {
  const t = { run: 0, ride: 0, swim: 0 };
  for (let d = from; d <= to; d = addDays(d, 1))
    for (const x of plan.day(d).sessions) {
      if (x.sport === "race" && x.race) {
        const sp = RACES[x.race].split;
        t.run += sp.run;
        t.ride += sp.ride ?? 0;
        t.swim += sp.swim ?? 0;
      } else if (x.distance) {
        if (x.sport === "run" || x.sport === "brick") t.run += x.distance;
        else if (x.sport === "bike") t.ride += x.distance;
        else if (x.sport === "swim") t.swim += x.distance;
      }
    }
  return { run: Math.round(t.run * 10) / 10, ride: Math.round(t.ride * 10) / 10, swim: Math.round(t.swim / 50) * 50 };
}

export function weekTotals(plan: Plan, monday: string) {
  const t = { run: 0, ride: 0, swim: 0, planned: false, strength: 0, cardio: 0 };
  for (let i = 0; i < 7; i++) {
    const day = plan.day(addDays(monday, i));
    if (day.phase || day.edited) t.planned = t.planned || !!day.phase;
    for (const x of day.sessions) {
      if (x.sport === "strength") t.strength++;
      else if (x.sport === "cardio") t.cardio++;
      if (x.sport === "race" && x.race) {
        const sp = RACES[x.race].split;
        t.run += sp.run;
        t.ride += sp.ride ?? 0;
        t.swim += sp.swim ?? 0;
      } else if (x.distance) {
        if (x.sport === "run" || x.sport === "brick") t.run += x.distance;
        else if (x.sport === "bike") t.ride += x.distance;
        else if (x.sport === "swim") t.swim += x.distance;
      }
    }
  }
  return { ...t, run: Math.round(t.run * 10) / 10, ride: Math.round(t.ride * 10) / 10, swim: Math.round(t.swim / 50) * 50 };
}

type Vol = { run: number; ride: number; swim: number };

/** Weekday slots after Monday's rest, in the order they are added as days go up. */
/** Weekdays after the long day: the next day rests; the key session comes two days after the long one. */
function runSlots(longDay: number) {
  return [2, 4, 6, 3, 5].map((k) => (longDay + k) % 7);
}

function quality(s: RaceSettings, phase: Phase, miles: number, second: boolean): Session {
  const d = r05(Math.max(2, miles));
  if (phase === "Race week") phase = "Taper";
  const short = s.kind === "5k" || s.kind === "10k";
  if (s.goal === "finish" || phase === "Base")
    return { sport: "run", title: second ? "Easy run" : "Easy run + strides", distance: d, note: second ? undefined : "Finish with 6 × 20 s quick, relaxed strides." };
  if (phase === "Taper") return { sport: "run", title: "Easy + race pace", distance: d, note: "Easy, with 4 × 1 min at race pace." };
  if (phase === "Build") {
    if (second) return { sport: "run", title: "Hill repeats", distance: d, note: "6 × 60 s uphill, hard but controlled; jog down." };
    return { sport: "run", title: "Tempo run", distance: d, note: `1 mi easy, ${r05(Math.max(1, d - 2))} mi comfortably hard, 1 mi easy.` };
  }
  if (second) return { sport: "run", title: short ? "Tempo run" : "Race-pace run", distance: d, note: short ? "Steady, comfortably hard middle miles." : `${r05(Math.max(1, d - 2))} mi at goal race pace.` };
  return short
    ? { sport: "run", title: "Intervals", distance: d, note: "Warm up, then 6 × 800 m at 5K pace with 400 m jogs." }
    : { sport: "run", title: "Intervals", distance: d, note: "Warm up, then 5 × 1 km at 10K pace with 2 min jogs." };
}

function runWeek(s: RaceSettings, phase: Phase, v: Vol): Session[][] {
  const week: Session[][] = Array.from({ length: 7 }, () => [{ sport: "rest", title: "Rest" } as Session]);
  const days = Math.min(6, Math.max(3, s.days));
  const share = longShare(days);
  const long = v.run;
  const weekly = long / share;
  // Midweek runs: the key session is about half the long run (2 to 9 mi); easy runs share what's left of the
  // week, from 2 mi up to 60% of the long run, and never over 10 mi.
  const q = Math.min(9, Math.max(2, long * 0.5));
  const slots = runSlots(s.longDay).slice(0, days - 1);
  const twoQ = s.goal === "time" && days >= 5 && (phase === "Build" || phase === "Peak");
  const easyCount = slots.length - 1 - (twoQ ? 1 : 0);
  const easy = easyCount > 0 ? Math.min(10, long * 0.6, (weekly - long - q * (twoQ ? 2 : 1)) / easyCount) : 0;
  week[s.longDay] = [
    {
      sport: "run",
      title: "Long run",
      distance: r05(long),
      note: s.goal === "time" && phase === "Peak" && (s.kind === "half" || s.kind === "marathon") ? "Run the last few miles at goal race pace." : "Easy, conversational pace.",
    },
  ];
  slots.forEach((day, i) => {
    if (i === 0) week[day] = [quality(s, phase, q, false)];
    else if (i === 1 && twoQ) week[day] = [quality(s, phase, q, true)];
    else week[day] = [{ sport: "run", title: "Easy run", distance: r05(Math.max(2, easy)) }];
  });
  return week;
}

function triWeek(s: RaceSettings, phase: Phase, v: Vol): Session[][] {
  const week: Session[][] = Array.from({ length: 7 }, () => [{ sport: "rest", title: "Rest" } as Session]);
  const days = Math.min(6, Math.max(4, s.days));
  // Long ride on his long day and long run next to it (the day before when the long day is Sunday, so the two
  // stay on a weekend); the rest is laid out from the first free day after the pair, which rests.
  const runDay = s.longDay === 6 ? 5 : (s.longDay + 1) % 7;
  const pairEnd = s.longDay === 6 ? 6 : runDay;
  const free = [1, 2, 3, 4, 5].map((k) => (pairEnd + k) % 7);
  const hard = s.goal === "time" && (phase === "Build" || phase === "Peak");
  const swimNote =
    phase === "Base" ? "Technique drills, then easy laps." : phase === "Taper" || phase === "Race week" ? "Easy, with a few race-pace 100s." : hard ? "Main set 8 × 100 at steady effort, short rests." : "Steady laps with short rests.";
  const bikeQ: Session = {
    sport: "bike",
    title: hard ? "Bike intervals" : "Steady ride",
    distance: r1(v.ride * 0.45),
    note: hard ? (phase === "Peak" ? "2 × 20 min at race effort, 5 min easy between." : "3 × 10 min hard, 5 min easy between.") : "Steady, all-day effort.",
  };
  const swim = (k: number): Session => ({ sport: "swim", title: "Swim", distance: r100(v.swim * k), note: swimNote });
  const midRun = (title: string, k: number, note?: string): Session => ({ sport: "run", title, distance: r05(Math.max(2, v.run * k)), note });
  const brick = (phase === "Build" || phase === "Peak") && s.goal !== "finish" ? true : phase === "Peak";

  week[s.longDay] = [
    { sport: "bike", title: "Long ride", distance: r1(v.ride), note: "Easy to steady; practice race-day food and drink." },
    ...(brick ? [{ sport: "brick", title: "Brick run", distance: r05(Math.max(1, v.run * 0.25)), note: "Run straight off the bike, easy." } as Session] : []),
  ];
  week[runDay] = [{ sport: "run", title: "Long run", distance: r05(v.run), note: "Easy, conversational pace." }];
  week[free[1]] = [swim(1), midRun(hard ? "Tempo run" : "Easy run", 0.45, hard ? "Middle third comfortably hard." : undefined)];
  if (days === 4) week[free[3]] = [bikeQ];
  else {
    week[free[2]] = [bikeQ];
    week[free[4]] = [swim(0.8)];
    if (days >= 6) week[free[3]] = [midRun("Easy run", 0.4)];
  }
  return week;
}

/** Race week: easy sessions shrink, two days before is rest, the day before a short shakeout, then the race. */
function raceWeek(week: Session[][], raceDay: number, race: Race, kind: RaceKind) {
  for (let d = 0; d < 7; d++) {
    if (d === raceDay) week[d] = [{ sport: "race", title: race.raceLine.replace(/^Race: (.)/, (_, c: string) => c.toUpperCase()), race: kind, note: "Race day. Warm up easy and start steady." }];
    else if (d > raceDay) week[d] = [{ sport: "rest", title: "Recover", note: "Walk, stretch, rest." }];
    else if (d === raceDay - 1) week[d] = [{ sport: race.tri ? "bike" : "run", title: race.tri ? "Shakeout ride + jog" : "Shakeout run", minutes: 15, note: "Very easy, a few short pickups." }];
    else if (d === raceDay - 2) week[d] = [{ sport: "rest", title: "Rest" }];
    else week[d] = week[d].map((x) => (x.title === "Long run" || x.title === "Long ride" ? { ...x, title: x.sport === "bike" ? "Easy ride" : "Easy run" } : x));
  }
}

// ---------------------------------------------------------------------------------------------------------
// Saving.

const KEY = "racePlan";

function cleanSession(v: unknown): Session | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const sport = (["run", "bike", "swim", "brick", "strength", "cardio", "rest", "race"] as Sport[]).find((x) => x === o.sport);
  if (!sport) return null;
  const out: Session = { sport, title: typeof o.title === "string" ? o.title.slice(0, 80) : SPORT_LABEL[sport] };
  if (typeof o.distance === "number" && o.distance > 0 && o.distance < 100000) out.distance = o.distance;
  if (typeof o.minutes === "number" && o.minutes > 0 && o.minutes < 2000) out.minutes = o.minutes;
  if (typeof o.note === "string" && o.note.trim()) out.note = o.note.slice(0, 300);
  if (sport === "race" && RACE_ORDER.includes(o.race as RaceKind)) out.race = o.race as RaceKind;
  return out;
}

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

const cleanDays = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))].sort() : []);
const LEVEL_KEYS: Level[] = ["new", "some", "experienced"];

/** The most that can be typed for one session now. */
export const NOW_MAX = { run: 100, ride: 300, swim: 20000 };
const amount = (v: unknown, max: number) => (typeof v === "number" && v > 0 ? Math.min(max, v) : 0);
function cleanNow(v: unknown): DoingNow | undefined {
  const o = v as Record<string, unknown> | null | undefined;
  const level = o && typeof o === "object" ? LEVEL_KEYS.find((x) => x === o.level) : undefined;
  if (!o || !level) return undefined;
  if (o.longest !== true) return { level, run: amount(o.run, 200), ride: amount(o.ride, 1000), swim: amount(o.swim, 50000) };
  const own = (k: "run" | "ride" | "swim") => (typeof o[k] === "number" && (o[k] as number) >= 0 ? { [k]: Math.min(NOW_MAX[k], o[k] as number) } : {});
  return { level, longest: true, ...own("run"), ...own("ride"), ...own("swim") };
}

function cleanRace(v: unknown): RaceEntry | null {
  if (!v || typeof v !== "object") return null;
  const r = v as Record<string, unknown>;
  if (!RACE_ORDER.includes(r.kind as RaceKind) || !isDate(r.date)) return null;
  return {
    id: typeof r.id === "string" && r.id ? r.id.slice(0, 20) : newRaceId(),
    kind: r.kind as RaceKind,
    name: typeof r.name === "string" ? r.name.slice(0, 60) : "",
    date: r.date,
    goal: r.goal === "time" ? "time" : "finish",
    priority: r.priority === "B" || r.priority === "C" ? r.priority : "A",
    ...(isDate(r.start) ? { start: r.start } : {}),
    ...(Number.isInteger(r.days) && (r.days as number) >= 3 && (r.days as number) <= 6 ? { days: r.days as number } : {}),
    ...(LEVEL_KEYS.includes(r.level as Level) ? { level: r.level as Level } : {}),
    ...(Number.isInteger(r.longDay) && (r.longDay as number) >= 0 && (r.longDay as number) <= 6 ? { longDay: r.longDay as number } : {}),
    ...(cleanNow(r.now) ? { now: cleanNow(r.now) } : {}),
  };
}

const ydToM = (yd: number) => Math.max(50, Math.round((yd * 0.9144) / 50) * 50);

/** Reads what was saved, including the first version (one race under "settings"). */
export function cleanStore(raw: unknown): SavedPlan {
  let o: unknown = raw;
  try {
    if (typeof raw === "string") o = JSON.parse(raw);
  } catch {
    o = null;
  }
  const out: SavedPlan = { ...defaultStore(), split: null };
  if (!o || typeof o !== "object") return out;
  const rec = o as Record<string, unknown>;
  const sh = (rec.shared ?? rec.settings) as Record<string, unknown> | null;
  if (sh && typeof sh === "object")
    out.shared = {
      start: isDate(sh.start) ? sh.start : todayISO(),
      days: Math.min(6, Math.max(3, Number(sh.days) || 4)),
      level: LEVEL_KEYS.find((x) => x === sh.level) ?? "some",
      longDay: Number.isInteger(sh.longDay) && (sh.longDay as number) >= 0 && (sh.longDay as number) <= 6 ? (sh.longDay as number) : 6,
    };
  const list = Array.isArray(rec.races) ? rec.races : rec.settings ? [{ ...(rec.settings as object), priority: "A" }] : [];
  out.races = list.map(cleanRace).filter((x): x is RaceEntry => !!x).slice(0, 12);
  if (out.races.some((r) => RACES[r.kind].tri)) out.shared.days = Math.max(4, out.shared.days);
  const sp = rec.split as Record<string, unknown> | undefined;
  if (sp && typeof sp === "object") out.split = { legs: cleanDays(sp.legs), push: cleanDays(sp.push), pull: cleanDays(sp.pull), cardio: cleanDays(sp.cardio) };
  if (rec.askedRace === true) out.askedRace = true;
  if (rec.weight) out.weight = cleanWeight(rec.weight);
  if (Array.isArray(rec.custom))
    out.custom = rec.custom
      .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
      .map((c) => ({
        id: typeof c.id === "string" && c.id ? c.id.slice(0, 20) : newRaceId(),
        name: typeof c.name === "string" ? c.name.slice(0, 40) : "",
        target: typeof c.target === "number" && c.target > 0 && c.target < 1e6 ? c.target : undefined,
        unit: typeof c.unit === "string" ? c.unit.slice(0, 16) : "",
        ...(c.kind === "track" || c.kind === "check" || c.kind === "options" ? { kind: c.kind as GoalKind } : {}),
        ...(cleanOptions(c.options) ? { options: cleanOptions(c.options) } : {}),
        ...(typeof c.since === "string" && /^\d{4}-\d{2}-\d{2}$/.test(c.since) ? { since: c.since } : {}),
        ...(c.section === "strength" || c.section === "cardio" || c.section === "nutrition" ? { section: c.section as GoalSection } : {}),
        ...(c.count === "all" ? { count: "all" as const } : {}),
        ...(isDate(c.off) ? { off: c.off } : {}),
      }))
      .slice(0, 20);
  const off = rec.movesOff as Record<string, unknown> | undefined;
  if (off && typeof off === "object") {
    const kept = MOVE_KEYS.filter((k) => isDate(off[k])).map((k) => [k, off[k]]);
    if (kept.length) out.movesOff = Object.fromEntries(kept);
  }
  if (Array.isArray(rec.moves))
    out.moves = rec.moves
      .filter((m): m is DayMove => !!m && typeof m === "object" && ["run", "bike", "swim", "brick"].includes((m as DayMove).sport) && [0, 1, 2, 3, 4, 5, 6].includes((m as DayMove).from) && [0, 1, 2, 3, 4, 5, 6].includes((m as DayMove).to))
      .slice(0, 20);
  const ed = rec.edits;
  if (ed && typeof ed === "object")
    for (const [date, list2] of Object.entries(ed as Record<string, unknown>))
      if (isDate(date) && Array.isArray(list2)) out.edits[date] = list2.map(cleanSession).filter((x): x is Session => !!x).slice(0, 6);
  // Swims saved in yards before Dec 29 are turned into meters once.
  if (rec.swimUnit !== "m")
    for (const [date, list2] of Object.entries(out.edits))
      out.edits[date] = list2.map((x) => ({
        ...x,
        ...(x.sport === "swim" && x.distance ? { distance: ydToM(x.distance) } : {}),
        title: x.title.replace(/([\d,]+) yd swim/g, (_, n: string) => `${ydToM(Number(n.replace(/,/g, ""))).toLocaleString("en-US")} m swim`).replace("1.2 mi swim", "1,900 m swim"),
      }));
  out.swimUnit = "m";
  return out;
}

export async function loadRacePlan(): Promise<SavedPlan> {
  // A change not yet saved (kept on this device, lib/unsent.ts) wins over what the Sheet last had.
  return cleanStore(keptSetting(KEY) ?? (await getStore().getSetting(requireUser().id, KEY)));
}

/** Kept on this device at once, so leaving the page mid-save loses nothing (Jan 2). */
export async function saveRacePlan(p: SavedPlan): Promise<void> {
  await keepAndSend(KEY, JSON.stringify(cleanStore(p)));
  bumpData();
}

/** "Long run · 8 mi", "Swim · 1,100 m", "Shakeout run · 15 min". */
export function sessionLine(x: Session) {
  const bits: string[] = [];
  if (x.distance) bits.push(`${x.distance.toLocaleString("en-US")} ${unitOf(x.sport)}`.trim());
  if (x.minutes) bits.push(`${x.minutes} min`);
  return bits.length ? `${x.title} · ${bits.join(", ")}` : x.title;
}

export const isoToday = todayISO;
export { toISO };
