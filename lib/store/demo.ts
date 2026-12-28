// The demo's store: made-up sample data for one made-up person, kept in this tab's session storage only.
// Built the first time the demo opens: workouts from January 1 of this year up to today, at a believable
// pace (rest days, skipped days and a few breaks), with weights creeping up over the months, plus runs and
// rides, pool swims, calendar ticks and weigh-ins. Same data every time for the same day (a fixed seed).
import { addDays, fromISO, todayISO, toISO } from "../dates";
import { DEMO_DATA_KEY, DEMO_USER, DEMO_WORKOUT_ID, demoSessionStorage, isEmptyDemo } from "../demo";
import { WEIGHT_ROW_ID } from "../weight";
import { type SetEntry, type WorkoutItem, type WorkoutLog, withSets } from "../workouts";
import { browserStore, emptyData, type MemoryData } from "./memory";
import { countsByDefault, DEFAULT_CATEGORIES, isStepsCategory, STEPS_CATEGORY, type Store } from "./types";

/** Small seeded random numbers, so the demo looks the same on every open. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Move = { id: string; from: number; to: number; reps: [number, number]; sets?: number; step?: number; timed?: boolean };

// Strength days. Weights go from `from` to `to` lb across the year; 0 means bodyweight.
const PUSH: Move[] = [
  { id: "dumbbell-bench-press", from: 30, to: 45, reps: [8, 10] },
  { id: "incline-dumbbell-press", from: 25, to: 35, reps: [8, 10] },
  { id: "shoulder-press", from: 20, to: 30, reps: [8, 10] },
  { id: "lateral-raise", from: 10, to: 15, reps: [12, 15], step: 2.5 },
  { id: "triceps-pushdown", from: 30, to: 45, reps: [10, 12] },
  { id: "pushup", from: 0, to: 0, reps: [15, 25] },
];
const PULL: Move[] = [
  { id: "bent-over-row", from: 25, to: 40, reps: [8, 10] },
  { id: "lat-pulldown", from: 80, to: 110, reps: [8, 10] },
  { id: "face-pull", from: 25, to: 35, reps: [12, 15] },
  { id: "biceps-curl", from: 15, to: 25, reps: [10, 12] },
  { id: "hammer-curl", from: 15, to: 25, reps: [10, 12] },
  { id: "reverse-fly", from: 10, to: 15, reps: [12, 15], step: 2.5 },
];
const LEGS: Move[] = [
  { id: "goblet-squat", from: 30, to: 50, reps: [10, 12] },
  { id: "dumbbell-rdl", from: 30, to: 50, reps: [8, 10] },
  { id: "bulgarian-split-squat", from: 15, to: 25, reps: [8, 10] },
  { id: "walking-lunge", from: 20, to: 30, reps: [10, 12] },
  { id: "calf-raise", from: 25, to: 40, reps: [12, 15] },
  { id: "leg-curl", from: 50, to: 70, reps: [10, 12] },
];
const CORE: Move[] = [
  { id: "plank", from: 0, to: 0, reps: [45, 90], timed: true },
  { id: "crunch", from: 0, to: 0, reps: [15, 25] },
  { id: "russian-twist", from: 10, to: 15, reps: [16, 20], step: 2.5 },
  { id: "hanging-knee-raise", from: 0, to: 0, reps: [8, 15] },
  { id: "dead-bug", from: 0, to: 0, reps: [10, 12] },
];

type Plan = { name: string; moves: Move[]; pick: number };
const STRENGTH: Record<string, Plan> = {
  push: { name: "Push day", moves: PUSH, pick: 5 },
  pull: { name: "Pull day", moves: PULL, pick: 5 },
  legs: { name: "Leg day", moves: LEGS, pick: 5 },
  core: { name: "Core", moves: CORE, pick: 4 },
};

// A usual week, Sunday first: rest, push, run, pull, core, legs, long run.
const WEEK = ["rest", "push", "run", "pull", "core", "legs", "long"];

/** Breaks: a trip, a summer holiday, a cold. Month numbers are 1-12. */
const BREAKS: [number, number, number, number][] = [
  [2, 13, 2, 22],
  [6, 29, 7, 8],
  [9, 14, 9, 18],
];

function inBreak(date: string) {
  const d = fromISO(date);
  const md = (d.getMonth() + 1) * 100 + d.getDate();
  return BREAKS.some(([m1, d1, m2, d2]) => md >= m1 * 100 + d1 && md <= m2 * 100 + d2);
}

/** Days since the last break ended, to ease weights back in after one. */
function daysBack(date: string) {
  const y = fromISO(date).getFullYear();
  let best = Infinity;
  for (const [, , m2, d2] of BREAKS) {
    const end = toISO(new Date(y, m2 - 1, d2));
    const gap = Math.round((fromISO(date).getTime() - fromISO(end).getTime()) / 86_400_000);
    if (gap > 0 && gap < best) best = gap;
  }
  return best;
}

const roundTo = (n: number, step: number) => Math.round(n / step) * step;

function strengthItem(m: Move, progress: number, ease: number, r: () => number): WorkoutItem {
  const step = m.step ?? 5;
  const top = m.from ? Math.max(step, roundTo((m.from + (m.to - m.from) * progress) * ease, step)) : 0;
  const [lo, hi] = m.reps;
  const count = m.sets ?? (r() < 0.2 ? 4 : 3);
  const list: SetEntry[] = [];
  if (m.timed) {
    const base = Math.round(lo + (hi - lo) * progress);
    for (let k = 0; k < count; k++) list.push({ seconds: Math.max(20, roundTo(base - k * 5 + (r() - 0.5) * 10, 5)) });
  } else if (!m.from) {
    const base = Math.round(lo + (hi - lo) * progress);
    for (let k = 0; k < count; k++) list.push({ reps: Math.max(5, base - k * 2 + Math.round((r() - 0.5) * 3)) });
  } else {
    // A lighter first set, then working sets at the top weight with reps falling off a little.
    for (let k = 0; k < count; k++) {
      const weight = k === 0 && r() < 0.5 ? Math.max(step, top - step) : top;
      const reps = Math.max(lo - 2, hi - k - Math.round(r() * 2));
      const set: SetEntry = { reps, weight };
      if (k === count - 1 && r() < 0.35) set.effort = 7 + Math.floor(r() * 3);
      list.push(set);
    }
  }
  return withSets({ exerciseId: m.id }, list);
}

function pickMoves(plan: Plan, r: () => number) {
  const moves = [...plan.moves];
  // Keep the first two (the main lifts), drop a random one or two of the rest.
  while (moves.length > plan.pick) moves.splice(2 + Math.floor(r() * (moves.length - 2)), 1);
  return moves;
}

/** Demo time in heart rate zones, spread around the average heart rate (no random draws, so the rest of the demo stays the same). */
function demoZones(item: WorkoutItem): WorkoutItem {
  if (!item.hrAvg || !item.minutes) return item;
  const mids = [110, 135, 158, 172, 186];
  const w = mids.map((m, i) => Math.exp(-(((m - item.hrAvg!) / 11) ** 2)) + (i === 0 ? 0.08 : 0));
  const sum = w.reduce((n, x) => n + x, 0);
  return { ...item, hrZones: w.map((x) => Math.round(((item.minutes! * 60) * x) / sum)) };
}

function runItem(miles: number, progress: number, r: () => number, indoor = false): WorkoutItem {
  const pace = 10 - 1.1 * progress + (r() - 0.5) * 0.5; // minutes a mile
  const minutes = Math.round(miles * pace);
  return demoZones({
    exerciseId: indoor ? "run-indoor" : "run",
    distance: Math.round(miles * 100) / 100,
    unit: "mi",
    minutes,
    elevation: indoor ? undefined : Math.round(miles * (20 + r() * 40)),
    hrAvg: Math.round(148 + r() * 12 - progress * 4),
    hrMax: Math.round(170 + r() * 14),
    cadence: Math.round(164 + progress * 6 + r() * 4),
    calories: Math.round(miles * (98 + r() * 12)),
  });
}

function rideItem(r: () => number, progress = 0.5, indoor = false): WorkoutItem {
  // Rides get longer and a little quicker over the year.
  const miles = Math.round((10 + progress * 10 + r() * 10) * 10) / 10;
  return demoZones({
    exerciseId: indoor ? "cycle-indoor" : "cycle",
    distance: miles,
    unit: "mi",
    minutes: Math.round((miles / (13.5 + progress * 2.5 + r() * 2)) * 60),
    elevation: Math.round(miles * (30 + r() * 50)),
    hrAvg: Math.round(130 + r() * 15),
    hrMax: Math.round(158 + r() * 15),
    powerAvg: Math.round(150 + r() * 40),
    cadence: Math.round(82 + r() * 10),
    calories: Math.round(miles * 38),
  });
}

function swimItem(progress: number, r: () => number): WorkoutItem {
  // Pool swims grow from about 1,000 to 2,000 yd, pace from about 2:20 to 1:58 per 100 yd.
  const yards = roundTo(1000 + progress * 1000 + (r() - 0.5) * 400, 50);
  const per100 = 2.33 - 0.36 * progress + (r() - 0.5) * 0.12;
  return demoZones({
    exerciseId: "swim-pool",
    distance: yards,
    unit: "yd",
    minutes: Math.round((yards / 100) * per100 * 10) / 10,
    hrAvg: Math.round(132 + r() * 12),
    strokeRate: Math.round(26 + r() * 6),
    calories: Math.round(yards * 0.17),
  });
}

function walkItem(r: () => number): WorkoutItem {
  const miles = Math.round((2 + r() * 2) * 10) / 10;
  return { exerciseId: "walk", distance: miles, unit: "mi", minutes: Math.round(miles * 18), hrAvg: Math.round(98 + r() * 12) };
}

const at = (date: string, hour: number, minute: number) => {
  const d = fromISO(date);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};

/**
 * The empty demo: a brand-new person with nothing to track yet, so the home page opens on the onboarding
 * (pick what to track). Steps and Weight sit there as removed items so the app doesn't add
 * them by itself; picking them in the onboarding brings them in.
 */
export function buildEmptyDemoData(today = todayISO()): MemoryData {
  const data = emptyData();
  const uid = DEMO_USER.id;
  const made = at(today, 8, 0);
  data.users.set(uid, { ...DEMO_USER, createdAt: made });
  data.categories.push({ id: "demo-steps-unpicked", userId: uid, name: STEPS_CATEGORY, sortOrder: 0, archived: true, counts: true, createdAt: made });
  data.categories.push({ id: WEIGHT_ROW_ID, userId: uid, name: "Weight", sortOrder: 1, archived: true, counts: false, createdAt: made });
  return data;
}

/** The sample data, from January 1 of this year up to today. */
export function buildDemoData(today = todayISO()): MemoryData {
  const r = rng(2026);
  // Swims and midweek rides draw from their own numbers, so the rest of the sample stays as it was.
  const r2 = rng(11);
  // Step counts draw from their own numbers too.
  const r3 = rng(33);
  const data = emptyData();
  const uid = DEMO_USER.id;
  const year = fromISO(today).getFullYear();
  const start = toISO(new Date(year, 0, 1));
  const span = Math.max(1, (fromISO(today).getTime() - fromISO(start).getTime()) / 86_400_000);
  const made = at(start, 8, 0);

  data.users.set(uid, { ...DEMO_USER, createdAt: made });
  const catId = (name: string) => (/^workout$/i.test(name) ? DEMO_WORKOUT_ID : `demo-${name.toLowerCase().replace(/\W+/g, "-")}`);
  DEFAULT_CATEGORIES.forEach((name, i) =>
    data.categories.push({ id: catId(name), userId: uid, name, sortOrder: i, archived: false, counts: countsByDefault(name), createdAt: made }),
  );
  data.categories.push({ id: WEIGHT_ROW_ID, userId: uid, name: "Weight", sortOrder: DEFAULT_CATEGORIES.length, archived: false, counts: false, createdAt: made });

  let n = 0;
  const addLog = (date: string, name: string, items: WorkoutItem[], minutes: number, hour: number, withStart: boolean) => {
    // Nothing logged later than right now (today's workout lands earlier today).
    const createdAt = new Date(Math.min(Date.parse(at(date, hour, Math.floor(r() * 50))), Date.now() - 20 * 60_000)).toISOString();
    const log: WorkoutLog & { userId: string } = { id: `demo-${++n}`, userId: uid, date, name, mode: "manual", items, createdAt };
    // Cardio logs keep their time on the exercise itself.
    if (minutes) log.minutes = minutes;
    if (withStart && minutes) log.startedAt = new Date(Date.parse(createdAt) - minutes * 60_000).toISOString();
    data.logs.push(log);
  };

  let weightLb = 182;
  for (let date = start, i = 0; date <= today; date = addDays(date, 1), i++) {
    const progress = Math.min(1, i / span);
    const resting = inBreak(date);
    const back = daysBack(date);
    const ease = back < 10 ? 0.9 : 1;
    const dow = fromISO(date).getDay();
    // January starts slowly: about half the planned days.
    const skip = r() < (i < 21 ? 0.45 : WEEK[dow] === "core" ? 0.45 : 0.18);
    let worked = false;

    if (!resting && !skip) {
      const kind = WEEK[dow];
      if (STRENGTH[kind]) {
        const plan = STRENGTH[kind];
        const items = pickMoves(plan, r).map((m) => strengthItem(m, progress, ease, r));
        const minutes = items.length * (kind === "core" ? 4 : 8) + Math.round(r() * 10);
        addLog(date, plan.name, items, minutes, r() < 0.7 ? 18 : 7, true);
        worked = true;
      } else if (kind === "run") {
        const miles = 3 + progress * 1.5 + r() * 1.5;
        addLog(date, r() < 0.15 ? "Treadmill run" : "Run", [runItem(miles, progress, r, r() < 0.15)], 0, 7, false);
        worked = true;
      } else if (kind === "long") {
        if (r() < 0.25) addLog(date, "Ride", [rideItem(r, progress)], 0, 9, false);
        else {
          // The long run grows from 5 to about 11 miles over the year.
          const miles = 5 + progress * 6 + (r() - 0.5) * 1.5;
          addLog(date, "Long run", [runItem(miles, progress, r)], 0, 8, false);
        }
        worked = true;
      } else if (r() < 0.3) {
        addLog(date, "Walk", [walkItem(r)], 0, 17, false);
        worked = true;
      }
    }
    // Pool swims on Sunday mornings and Wednesday rides after work, from February on.
    if (!resting && i >= 31) {
      if (dow === 0 && r2() < 0.7) {
        addLog(date, "Pool swim", [swimItem(progress, r2)], 0, 9, false);
        worked = true;
      }
      if (dow === 3 && r2() < 0.6) {
        const indoor = r2() < 0.25;
        addLog(date, indoor ? "Indoor ride" : "Evening ride", [rideItem(r2, progress, indoor)], 0, 18, false);
        worked = true;
      }
    }

    const tick = (name: string, done: boolean) => {
      if (isStepsCategory(name)) {
        // Steps carry the day's count: over 7,000 on a ticked day, fewer on the rest.
        const steps = Math.round((done ? 7200 + r3() * 6000 : 2500 + r3() * 4000) / 10) * 10;
        data.checkIns.push({ userId: uid, date, categoryId: catId(name), done, value: steps, updatedAt: at(date, 21, 0) });
        return;
      }
      if (/protein/i.test(name)) {
        // Protein carries grams: 100 g or more on a ticked day (the default minimum), less on the rest.
        const grams = Math.round(done ? 100 + r3() * 50 : 55 + r3() * 40);
        data.checkIns.push({ userId: uid, date, categoryId: catId(name), done, value: grams, updatedAt: at(date, 21, 0) });
        return;
      }
      if (done) data.checkIns.push({ userId: uid, date, categoryId: catId(name), done: true, updatedAt: at(date, 21, 0) });
    };
    if (worked) tick("Workout", true);
    for (const name of DEFAULT_CATEGORIES) {
      if (/^workout$/i.test(name)) continue;
      const chance = /protein/i.test(name) ? 0.75 : isStepsCategory(name) ? (worked ? 0.8 : 0.45) : /career/i.test(name) ? (dow % 6 ? 0.6 : 0.15) : 0.4;
      tick(name, !resting ? r() < chance : r() < chance / 3);
    }

    // Weigh-ins about three mornings a week, drifting down a few pounds over the year.
    weightLb += -0.025 + (r() - 0.5) * 0.25 + (resting ? 0.08 : 0);
    if (!resting && r() < 0.42) data.weights.push({ userId: uid, date, lb: Math.round(weightLb * 10) / 10, updatedAt: at(date, 7, 30) });
  }

  // Favorites: the three strength days, as last done.
  for (const plan of [STRENGTH.push, STRENGTH.pull, STRENGTH.legs]) {
    const last = [...data.logs].reverse().find((l) => l.name === plan.name);
    if (last) data.favorites.push({ id: `demo-fav-${plan.name.split(" ")[0].toLowerCase()}`, userId: uid, name: plan.name, source: "custom", quickId: null, items: last.items, createdAt: made });
  }
  return data;
}

/**
 * The demo store. Whatever user id the app asks with, it answers for the demo person, so nothing can reach
 * anyone's real rows. Changes made in the demo (a tick, a logged workout) stay in this tab until the demo ends.
 */
const inner = browserStore({ storage: demoSessionStorage, key: DEMO_DATA_KEY, start: () => (isEmptyDemo() ? buildEmptyDemoData() : buildDemoData()) });

export const demoStore: Store = new Proxy(inner, {
  get(target, prop, receiver) {
    const v = Reflect.get(target, prop, receiver);
    if (typeof v !== "function") return v;
    // listFinishers takes no user id; every other method's first argument is the user id.
    if (prop === "listFinishers") return v.bind(target);
    return (_userId: string, ...rest: unknown[]) => (v as (...a: unknown[]) => unknown).call(target, DEMO_USER.id, ...rest);
  },
});
