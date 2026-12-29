"use client";

// Race training plans (Dec 29). He picks what he's training for (5K up to a half Ironman), the race date, when the
// plan starts, how many days a week he can train, his level, his goal and his long day. The plan below is worked
// out from those inputs every time one changes. It follows the usual shape of endurance plans (easy base, a build
// with harder sessions, a short peak, then a taper into race day, with an easier week every fourth week) and is our
// own formula, not a copy of any published plan. Days he edits by hand are kept by date and win over the formula.
// Saved per person in the settings tab under "racePlan" (JSON).
import { getStore } from "./store";
import { requireUser } from "./session";
import { addDays, fromISO, todayISO, toISO } from "./dates";

export type RaceKind = "5k" | "10k" | "half" | "marathon" | "sprint" | "olympic" | "half-ironman";
export type Level = "new" | "some" | "experienced";
export type RaceGoal = "finish" | "time";
export type Sport = "run" | "bike" | "swim" | "brick" | "strength" | "rest" | "race";
export type Phase = "Base" | "Build" | "Peak" | "Taper" | "Race week";

export type Session = {
  sport: Sport;
  title: string;
  /** Miles for run, bike and brick; yards for swim. */
  distance?: number;
  minutes?: number;
  note?: string;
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
  longDay: 5 | 6;
};

export type RacePlanStore = { settings: RaceSettings | null; edits: Record<string, Session[]> };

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
  raceLine: string;
};

export const RACES: Record<RaceKind, Race> = {
  "5k": { label: "5K", tri: false, run: [4, 5, 6], minWeeks: 4, recWeeks: 8, taper: 1, raceLine: "Race: 5K (3.1 mi)" },
  "10k": { label: "10K", tri: false, run: [7, 8, 10], minWeeks: 6, recWeeks: 10, taper: 1, raceLine: "Race: 10K (6.2 mi)" },
  half: { label: "Half marathon", tri: false, run: [10, 12, 13], minWeeks: 8, recWeeks: 12, taper: 2, raceLine: "Race: half marathon (13.1 mi)" },
  marathon: { label: "Marathon", tri: false, run: [18, 20, 20], minWeeks: 12, recWeeks: 16, taper: 3, raceLine: "Race: marathon (26.2 mi)" },
  sprint: { label: "Sprint triathlon", tri: true, run: [3, 4, 5], ride: [15, 20, 25], swim: [800, 1000, 1200], minWeeks: 6, recWeeks: 10, taper: 1, raceLine: "Race: sprint triathlon (820 yd swim, 12.4 mi bike, 3.1 mi run)" },
  olympic: { label: "Olympic triathlon", tri: true, run: [6, 7, 8], ride: [25, 35, 40], swim: [1500, 1800, 2200], minWeeks: 8, recWeeks: 12, taper: 2, raceLine: "Race: Olympic triathlon (1,640 yd swim, 24.8 mi bike, 6.2 mi run)" },
  "half-ironman": { label: "Half Ironman", tri: true, run: [10, 12, 13], ride: [45, 56, 62], swim: [2000, 2500, 3000], minWeeks: 12, recWeeks: 16, taper: 2, raceLine: "Race: half Ironman (1.2 mi swim, 56 mi bike, 13.1 mi run)" },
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
  rest: "Rest",
  race: "Race",
};

export const unitOf = (s: Sport) => (s === "swim" ? "yd" : s === "run" || s === "bike" || s === "brick" || s === "race" ? "mi" : "");

export const minDays = (k: RaceKind) => (RACES[k].tri ? 4 : 3);

export function defaultSettings(today = todayISO()): RaceSettings {
  // A Sunday about 12 weeks out.
  const twelve = addDays(today, 7 * 12);
  return { kind: "half", name: "", date: addDays(twelve, (7 - weekdayOf(twelve) + 6) % 7), start: today, days: 4, level: "some", goal: "finish", longDay: 6 };
}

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
const weekdayOf = (iso: string) => (fromISO(iso).getDay() + 6) % 7;

export type PlanDay = { date: string; sessions: Session[]; phase: Phase; edited: boolean; generated: Session[] };
export type Plan = {
  days: Map<string, PlanDay>;
  first: string;
  last: string;
  weeks: number;
  phases: { phase: Phase; from: string; to: string }[];
  warning: string | null;
};

type WeekShape = { phase: Phase; share: number; ramp: number };

/**
 * Builds the plan. Weeks run Monday to Sunday and count back from race week.
 * Taper: the race's usual taper weeks (one fewer when time is short). Before it, a ramp of up to the
 * recommended weeks less the taper grows the long sessions from the start level to the peak; any weeks before the
 * ramp hold the start level. Every fourth ramp week is easier (75%). The ramp's last fifth is Peak, the 35% before it
 * Build, the rest Base.
 */
export function buildPlan(s: RaceSettings, edits: Record<string, Session[]> = {}): Plan {
  const race = RACES[s.kind];
  const raceMon = mondayOf(s.date);
  const startMon = mondayOf(s.start <= s.date ? s.start : s.date);
  const weeks = Math.max(1, Math.round((fromISO(raceMon).getTime() - fromISO(startMon).getTime()) / (7 * 864e5)) + 1);
  const taper = weeks <= 2 ? 1 : weeks >= race.recWeeks ? race.taper : Math.max(1, race.taper - 1);
  const before = weeks - taper;
  const rampWeeks = Math.min(before, Math.max(1, race.recWeeks - race.taper));
  const holdWeeks = before - rampWeeks;
  const peakWeeks = Math.min(3, Math.max(rampWeeks > 2 ? 1 : 0, Math.round(rampWeeks * 0.2)));
  const buildWeeks = Math.min(6, Math.round(rampWeeks * 0.35));

  const lv = LEVEL_I[s.level];
  const peak = {
    run: Math.min(race.run[lv], race.run[lv] * START_SHARE[s.level] + STEP.run * rampWeeks),
    ride: race.ride ? Math.min(race.ride[lv], race.ride[lv] * START_SHARE[s.level] + STEP.ride * rampWeeks) : 0,
    swim: race.swim ? Math.min(race.swim[lv], race.swim[lv] * START_SHARE[s.level] + STEP.swim * rampWeeks) : 0,
  };
  const start = {
    run: Math.max(2, race.run[lv] * START_SHARE[s.level]),
    ride: race.ride ? race.ride[lv] * START_SHARE[s.level] : 0,
    swim: race.swim ? race.swim[lv] * START_SHARE[s.level] : 0,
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

  const days = new Map<string, PlanDay>();
  const phases: Plan["phases"] = [];
  for (let w = 0; w < weeks; w++) {
    const mon = addDays(startMon, w * 7);
    const sh = shapes[w];
    const lerp = (a: number, b: number) => (a + (b - a) * sh.ramp) * sh.share;
    const vol = { run: lerp(start.run, peak.run), ride: lerp(start.ride, peak.ride), swim: lerp(start.swim, peak.swim) };
    const week = race.tri ? triWeek(s, sh.phase, vol) : runWeek(s, sh.phase, vol);
    if (sh.phase === "Race week") raceWeek(week, weekdayOf(s.date), race);
    const last = phases[phases.length - 1];
    if (last && last.phase === sh.phase) last.to = addDays(mon, 6);
    else phases.push({ phase: sh.phase, from: mon, to: addDays(mon, 6) });
    for (let d = 0; d < 7; d++) {
      const date = addDays(mon, d);
      const generated = week[d];
      const edit = edits[date];
      days.set(date, { date, generated, sessions: edit ?? generated, phase: sh.phase, edited: !!edit });
    }
  }
  // Edited days outside the plan still show.
  for (const [date, sessions] of Object.entries(edits))
    if (!days.has(date)) days.set(date, { date, generated: [], sessions, phase: "Base", edited: true });

  let warning: string | null = null;
  if (s.date < todayISO()) warning = "This race date has passed. Pick a new date to plan ahead.";
  else if (weeks < race.minWeeks)
    warning = `${weeks} ${weeks === 1 ? "week" : "weeks"} is short for ${/^[aeiou]/i.test(race.label) ? "an" : "a"} ${race.label.toLowerCase().replace("olympic", "Olympic").replace("ironman", "Ironman")}; plans usually take at least ${race.minWeeks}. The long sessions are capped so they grow safely, so they may not reach full length.`;
  else if (weeks < race.recWeeks) warning = `${weeks} weeks works, though ${race.recWeeks} gives more room. The base is shorter and the taper may be cut by a week.`;

  return { days, first: startMon, last: addDays(raceMon, 6), weeks, phases, warning };
}

type Vol = { run: number; ride: number; swim: number };

/** Weekday slots after Monday's rest, in the order they are added as days go up. */
function runSlots(longDay: 5 | 6) {
  return longDay === 6 ? [1, 3, 5, 2, 4] : [1, 3, 6, 2, 4];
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
  const share = days === 3 ? 0.4 : days === 4 ? 0.35 : days === 5 ? 0.3 : 0.27;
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
  const runDay = s.longDay === 5 ? 6 : 5;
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
  week[1] = [swim(1), midRun(hard ? "Tempo run" : "Easy run", 0.45, hard ? "Middle third comfortably hard." : undefined)];
  if (days === 4) week[3] = [bikeQ];
  else {
    week[2] = [bikeQ];
    week[4] = [swim(0.8)];
    if (days >= 6) week[3] = [midRun("Easy run", 0.4)];
  }
  return week;
}

/** Race week: easy sessions shrink, two days before is rest, the day before a short shakeout, then the race. */
function raceWeek(week: Session[][], raceDay: number, race: Race) {
  for (let d = 0; d < 7; d++) {
    if (d === raceDay) week[d] = [{ sport: "race", title: race.raceLine.replace(/^Race: (.)/, (_, c: string) => c.toUpperCase()), note: "Race day. Warm up easy and start steady." }];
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
  const sport = (["run", "bike", "swim", "brick", "strength", "rest", "race"] as Sport[]).find((x) => x === o.sport);
  if (!sport) return null;
  const out: Session = { sport, title: typeof o.title === "string" ? o.title.slice(0, 80) : SPORT_LABEL[sport] };
  if (typeof o.distance === "number" && o.distance > 0 && o.distance < 100000) out.distance = o.distance;
  if (typeof o.minutes === "number" && o.minutes > 0 && o.minutes < 2000) out.minutes = o.minutes;
  if (typeof o.note === "string" && o.note.trim()) out.note = o.note.slice(0, 300);
  return out;
}

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

export function cleanStore(raw: unknown): RacePlanStore {
  let o: unknown = raw;
  try {
    if (typeof raw === "string") o = JSON.parse(raw);
  } catch {
    o = null;
  }
  const out: RacePlanStore = { settings: null, edits: {} };
  if (!o || typeof o !== "object") return out;
  const st = (o as Record<string, unknown>).settings as Record<string, unknown> | null;
  if (st && typeof st === "object" && RACE_ORDER.includes(st.kind as RaceKind) && isDate(st.date)) {
    const kind = st.kind as RaceKind;
    out.settings = {
      kind,
      name: typeof st.name === "string" ? st.name.slice(0, 60) : "",
      date: st.date,
      start: isDate(st.start) ? st.start : todayISO(),
      days: Math.min(6, Math.max(minDays(kind), Number(st.days) || 4)),
      level: (["new", "some", "experienced"] as Level[]).find((x) => x === st.level) ?? "some",
      goal: st.goal === "time" ? "time" : "finish",
      longDay: st.longDay === 5 ? 5 : 6,
    };
  }
  const ed = (o as Record<string, unknown>).edits;
  if (ed && typeof ed === "object")
    for (const [date, list] of Object.entries(ed as Record<string, unknown>))
      if (isDate(date) && Array.isArray(list)) out.edits[date] = list.map(cleanSession).filter((x): x is Session => !!x).slice(0, 6);
  return out;
}

export async function loadRacePlan(): Promise<RacePlanStore> {
  return cleanStore(await getStore().getSetting(requireUser().id, KEY));
}

export async function saveRacePlan(p: RacePlanStore): Promise<void> {
  await getStore().setSetting(requireUser().id, KEY, JSON.stringify(cleanStore(p)));
}

/** "Long run · 8 mi", "Swim · 1,200 yd", "Shakeout run · 15 min". */
export function sessionLine(x: Session) {
  const bits: string[] = [];
  if (x.distance) bits.push(`${x.distance.toLocaleString("en-US")} ${unitOf(x.sport)}`.trim());
  if (x.minutes) bits.push(`${x.minutes} min`);
  return bits.length ? `${x.title} · ${bits.join(", ")}` : x.title;
}

export const isoToday = todayISO;
export { toISO };
