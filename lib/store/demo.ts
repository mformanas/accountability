// The demo's store: made-up sample data for one made-up person, kept in this tab's session storage only.
// Built the first time the demo opens: workouts from 400 days ago up to today (Dec 29: at least a year, his call), at a believable
// pace (rest days, skipped days and a few breaks), with weights creeping up over the months, plus runs and
// rides, pool swims, calendar ticks and weigh-ins. Same data every time for the same day (a fixed seed).
import { addDays, fromISO, todayISO, toISO } from "../dates";
import { readLog } from "../quickLog";
import { handRows } from "../handLogs";
import { DEMO_DATA_KEY, DEMO_USER, DEMO_WORKOUT_ID, demoSessionStorage, isEmptyDemo, isNewDemo, NEW_DATA_KEY } from "../demo";
import { WEIGHT_ROW_ID } from "../weight";
import { type SetEntry, type WorkoutItem, type WorkoutLog, withSets } from "../workouts";
import { browserStore, emptyData, type MemoryData } from "./memory";
import { countsByDefault, DEFAULT_CATEGORIES, isStepsCategory, STEPS_CATEGORY, type Store } from "./types";
import { HOME_MEAL } from "../activity";

/** Dec 31 (his call): "Instead of cooking, change it to home meal and then have option breakfast, lunch, dinner." The demo
 *  calls the goal Home meal; his real data keeps its Cooking rows until he says to switch. */
const DEMO_CATEGORIES = DEFAULT_CATEGORIES.map((n) => (/^cooking$/i.test(n) ? HOME_MEAL : n));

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
  { id: "pull-up", from: 0, to: 0, reps: [5, 10] },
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
  { id: "dead-hang", from: 0, to: 0, reps: [30, 60], timed: true },
];

type Plan = { name: string; moves: Move[]; pick: number };
const STRENGTH: Record<string, Plan> = {
  push: { name: "Push day", moves: PUSH, pick: 5 },
  pull: { name: "Pull day", moves: PULL, pick: 5 },
  legs: { name: "Leg day", moves: LEGS, pick: 5 },
  core: { name: "Core", moves: CORE, pick: 4 },
};

// A usual week, Sunday first. Jan 1 (second look): it follows the demo's own strength plan in Set goals (legs Monday
// and Thursday, push Tuesday, pull Friday), so a planned day and the workout logged that day agree.
const WEEK = ["core", "legs", "push", "run", "legs", "pull", "long"];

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

/** The sample data, from 400 days ago up to today. */
export function buildDemoData(today = todayISO()): MemoryData {
  const r = rng(2026);
  // Swims and midweek rides draw from their own numbers, so the rest of the sample stays as it was.
  const r2 = rng(11);
  // Step counts draw from their own numbers too.
  const r3 = rng(33);
  const data = emptyData();
  const uid = DEMO_USER.id;
  const start = addDays(today, -400);
  const span = Math.max(1, (fromISO(today).getTime() - fromISO(start).getTime()) / 86_400_000);
  const made = at(start, 8, 0);

  data.users.set(uid, { ...DEMO_USER, createdAt: made });
  const catId = (name: string) => (/^workout$/i.test(name) ? DEMO_WORKOUT_ID : `demo-${name.toLowerCase().replace(/\W+/g, "-")}`);
  DEMO_CATEGORIES.forEach((name, i) =>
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
        // Jan 1: one draw, so a "Treadmill run" is always an indoor run.
        const indoor = r() < 0.15;
        addLog(date, indoor ? "Treadmill run" : "Run", [runItem(miles, progress, r, indoor)], 0, 7, false);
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
      if (/home meal/i.test(name)) {
        // Home meal carries which meals were at home (breakfast 1, lunch 2, dinner 4), so the year shows real marks.
        if (done) data.checkIns.push({ userId: uid, date, categoryId: catId(name), done: true, value: 1 + Math.floor(r3() * 7), updatedAt: at(date, 21, 0) });
        return;
      }
      if (done) data.checkIns.push({ userId: uid, date, categoryId: catId(name), done: true, updatedAt: at(date, 21, 0) });
    };
    if (worked) tick("Workout", true);
    for (const name of DEMO_CATEGORIES) {
      if (/^workout$/i.test(name)) continue;
      const chance = /protein/i.test(name) ? 0.75 : isStepsCategory(name) ? (worked ? 0.8 : 0.45) : 0.4;
      tick(name, !resting ? r() < chance : r() < chance / 3);
    }

    // Weigh-ins about three mornings a week, drifting down a few pounds over the year.
    weightLb += -0.025 + (r() - 0.5) * 0.25 + (resting ? 0.08 : 0);
    if (!resting && r() < 0.42) data.weights.push({ userId: uid, date, lb: Math.round(weightLb * 10) / 10, updatedAt: at(date, 7, 30) });
  }

  // Today, so Goal progress shows wins and a slip: a morning workout of the day's planned split (push-ups past the goal)
  // and a big step count. Jan 1 (second look): the split follows the plan, so the dashboard and Log a goal agree.
  const todayPlan = STRENGTH[WEEK[fromISO(today).getDay()]] ?? STRENGTH.push;
  const pushups = withSets({ exerciseId: "pushup" } as WorkoutItem, [{ reps: 25 }, { reps: 22 }, { reps: 18 }]);
  const loopToday = data.logs.find((l) => l.date === today && l.name === todayPlan.name);
  if (loopToday) {
    if (!loopToday.items.some((i) => i.exerciseId === "pushup")) loopToday.items.push(pushups);
  } else {
    const items = todayPlan.moves.slice(0, 4).map((m) => strengthItem(m, 1, 1, r));
    items.push(pushups);
    addLog(today, todayPlan.name, items, 42, 6, true);
  }
  const stepsToday = data.checkIns.find((c) => c.date === today && c.categoryId === catId(STEPS_CATEGORY));
  if (stepsToday) Object.assign(stepsToday, { value: 9240, done: true });
  else data.checkIns.push({ userId: uid, date: today, categoryId: catId(STEPS_CATEGORY), done: true, value: 9240, updatedAt: at(today, 12, 0) });
  // A weigh-in this morning, a little lower than the last one.
  if (!data.weights.some((w) => w.date === today)) {
    const last = [...data.weights].reverse()[0];
    data.weights.push({ userId: uid, date: today, lb: Math.round(((last?.lb ?? 176) - 0.6) * 10) / 10, updatedAt: at(today, 7, 15) });
  }
  if (!data.checkIns.some((c) => c.date === today && c.categoryId === DEMO_WORKOUT_ID)) data.checkIns.push({ userId: uid, date: today, categoryId: DEMO_WORKOUT_ID, done: true, updatedAt: at(today, 7, 0) });

  // Favorites: the three strength days, as last done.
  for (const plan of [STRENGTH.push, STRENGTH.pull, STRENGTH.legs]) {
    const last = [...data.logs].reverse().find((l) => l.name === plan.name);
    if (last) data.favorites.push({ id: `demo-fav-${plan.name.split(" ")[0].toLowerCase()}`, userId: uid, name: plan.name, source: "custom", quickId: null, items: last.items, createdAt: made });
  }
  // Dec 31 (his calls): sources, efforts and notes, so the detail page lists show "Manual", "Apple Health" and
  // "Manual + Apple Health", sets show an effort out of 10, and some workouts carry a quick note. Set after the rest is
  // made, so the sample numbers stay as they were.
  const daysAgo = (d: string) => Math.round((fromISO(today).getTime() - fromISO(d).getTime()) / 86_400_000);
  for (const c of data.checkIns) {
    if (c.categoryId !== catId(STEPS_CATEGORY) || !c.value) continue;
    const k = daysAgo(c.date) % 5;
    // Most days come from Apple Health; every fifth was typed only, and another typed then synced.
    if (k === 1) continue;
    c.src = k === 3 ? "both" : "health";
  }
  let cardio = 0;
  let lifts = 0;
  const STRENGTH_NAMES = new Set(Object.values(STRENGTH).map((p) => p.name));
  for (const l of data.logs) {
    if (l.date === today) continue;
    const sport = l.items.some((i) => ["run", "run-indoor", "cycle", "cycle-indoor", "swim-pool", "swim-open-water"].includes(i.exerciseId));
    if (sport) {
      cardio++;
      if (cardio % 4 === 0) l.id = `health-demo-${l.id}`;
      else if (cardio % 4 === 2) l.healthLinks = [`demo-watch-${l.id}`];
    } else if (STRENGTH_NAMES.has(l.name)) {
      lifts++;
      if (lifts % 3 === 1) l.healthLinks = [`demo-watch-${l.id}`];
    }
  }
  const recent = (pick: (l: WorkoutLog) => boolean) => [...data.logs].reverse().find((l) => l.date !== today && pick(l));
  const lastRun = recent((l) => !l.id.startsWith("health-") && l.items.some((i) => i.exerciseId === "run"));
  if (lastRun) lastRun.note = "Easy pace along the water. Left calf a bit tight near the end.";
  const lastLegs = recent((l) => l.name === STRENGTH.legs.name);
  if (lastLegs) lastLegs.note = "Felt strong on squats. Cut the last lunge set short.";
  const todayPush = data.logs.find((l) => l.date === today && l.name === todayPlan.name);
  if (todayPush) {
    todayPush.note = "Good energy today. The last set felt heavy.";
    const efforts = [6, 7, 8, 9];
    todayPush.items = todayPush.items.map((i, k) => (k > 1 ? i : withSets(i, (i.setList ?? []).map((st, n) => ({ ...st, effort: efforts[Math.min(n + k, 3)] })))));
  }

  // Goals and a race plan, so Goals, the calendar and Goal progress have something to show.
  const settings: Record<string, unknown> = {
    goals: { steps: 8000, legsWeek: 2, pushWeek: 1, pullWeek: 1, pushups: 50, pullups: 20, squats: 50, hangMin: 3, kcal: 2300, protein: 140, carbs: 250, fat: 70 },
    racePlan: demoRacePlan(today),
  };
  for (const [key, value] of Object.entries(settings)) data.settings.push({ userId: uid, key, value: JSON.stringify(value) });
  return data;
}

/** A half Ironman about four months out, with its plan started at the beginning of last week. */
function demoRacePlan(today: string) {
  const d = fromISO(today);
  const monday = addDays(today, -((d.getDay() + 6) % 7) - 7);
  return {
    shared: { start: monday, days: 5, level: "some", longDay: 5 },
    races: [
      { id: "demo-race-1", kind: "half-ironman", name: "Spring Half Ironman", date: addDays(today, 120), goal: "finish", priority: "A", start: monday, days: 5, level: "some", longDay: 5 },
      { id: "demo-race-2", kind: "10k", name: "City 10K", date: addDays(today, 45), goal: "time", priority: "B" },
    ],
    edits: {},
    split: { legs: [0, 3], push: [1], pull: [4], cardio: [] },
    askedRace: true,
    swimUnit: "m",
    // A weight goal: from 182 lb at the start of the year to 168 lb about four months out.
    weight: { current: 182, target: 168, date: addDays(today, 120), heightIn: 68, age: 34, sex: "male", activity: "moderate" },
    // His own Every day goals: water reads Apple Health, cooking counts the days ticked on the home checklist.
    custom: [
      { id: "demo-water", name: "Water", target: 3, unit: "L" },
      { id: "demo-cooking", name: HOME_MEAL, unit: "" },
    ],
  };
}

/** A whole number from a string, for per-day seeds. */
const seedOf = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

/**
 * What Health Sync would have sent for the demo person: every daily metric the real app keeps (activity, heart,
 * body, nutrition, mindfulness) and each night's sleep. Made on the fly from the same seed, never stored.
 */
async function demoHealthRows(from: string, to: string) {
  const uid = DEMO_USER.id;
  const today = todayISO();
  const end = to > today ? today : to;
  const start = addDays(today, -400) > from ? addDays(today, -400) : from;
  const [checks, weights, logs] = await Promise.all([inner.listCheckIns(uid, start, end), inner.listWeights(uid, addDays(start, -30), end), inner.listWorkoutLogs(uid, Number.POSITIVE_INFINITY)]);
  const stepsOn = new Map(checks.filter((c) => c.categoryId === "demo-7k-steps" || /steps/.test(c.categoryId)).map((c) => [c.date, c.value ?? 0]));
  const daily: Record<string, string>[] = [];
  const sleep: Record<string, string>[] = [];
  let lb = weights[0]?.lb ?? 180;
  const wi = new Map(weights.map((w) => [w.date, w.lb]));
  for (let date = start; date <= end; date = addDays(date, 1)) {
    const r = rng(seedOf(date));
    const isToday = date === today;
    // Today is part done: about two thirds of a day so far.
    const part = isToday ? 0.65 : 1;
    const dayLogs = logs.filter((l) => l.date === date);
    const dist = { run: 0, ride: 0, swim: 0 };
    let active = 0;
    let exMin = 0;
    for (const l of dayLogs)
      for (const i of l.items) {
        const m = i.unit === "mi" ? (i.distance ?? 0) * 1609.344 : i.unit === "m" ? i.distance ?? 0 : i.unit === "yd" ? (i.distance ?? 0) * 0.9144 : 0;
        if (/^run/.test(i.exerciseId)) dist.run += m;
        else if (/^cycle/.test(i.exerciseId)) dist.ride += m;
        else if (/swim/.test(i.exerciseId)) dist.swim += m;
        active += i.calories ?? (i.minutes ?? 6) * 7;
        exMin += i.minutes ?? 6;
      }
    if (wi.has(date)) lb = wi.get(date)!;
    const kg = lb / 2.20462;
    const steps = Math.round(stepsOn.get(date) ?? (4000 + r() * 4000) * part);
    const fit = Math.min(1, (fromISO(date).getTime() - fromISO(addDays(today, -400)).getTime()) / (400 * 86_400_000));
    const rows: [string, number, string][] = [
      ["steps", steps, "count"],
      ["walk_run_distance", Math.round(steps * 0.76 + dist.run), "m"],
      ["cycling_distance", Math.round(dist.ride), "m"],
      ["swimming_distance", Math.round(dist.swim), "m"],
      ["swimming_strokes", Math.round(dist.swim * 0.9), "count"],
      ["flights_climbed", Math.round((4 + r() * 14) * part), "count"],
      ["active_energy", Math.round((steps * 0.04 + active) * (0.9 + r() * 0.2)), "kcal"],
      ["resting_energy", Math.round(1720 * part + r() * 40), "kcal"],
      ["exercise_minutes", Math.round(exMin + steps / 600), "min"],
      ["stand_minutes", Math.round((180 + r() * 120) * part), "min"],
      ["walking_speed", Math.round((1.3 + r() * 0.15) * 100) / 100, "m/s"],
      ["walking_step_length", Math.round((0.74 + r() * 0.04) * 100) / 100, "m"],
      ["heart_rate", Math.round(72 + r() * 10), "count/min"],
      ["heart_rate_min", Math.round(50 - fit * 3 + r() * 5), "count/min"],
      ["heart_rate_max", Math.round(dayLogs.length ? 165 + r() * 20 : 110 + r() * 25), "count/min"],
      ["resting_heart_rate", Math.round(62 - fit * 5 + r() * 4), "count/min"],
      ["walking_heart_rate", Math.round(98 - fit * 4 + r() * 8), "count/min"],
      ["hrv", Math.round(42 + fit * 8 + r() * 18), "ms"],
      ["vo2_max", Math.round((41 + fit * 3.5 + r() * 0.6) * 10) / 10, "ml/(kg*min)"],
      ["blood_oxygen", Math.round(95 + r() * 4), "%"],
      ["respiratory_rate", Math.round((13.5 + r() * 2.5) * 10) / 10, "count/min"],
      ["weight", Math.round(kg * 100) / 100, "kg"],
      ["body_fat", Math.round((21 - fit * 2.5 + r() * 0.6) * 10) / 10, "%"],
      ["bmi", Math.round((kg / (1.727 * 1.727)) * 10) / 10, "count"],
      ["lean_mass", Math.round(kg * (0.79 + fit * 0.025) * 100) / 100, "kg"],
      ["dietary_energy", Math.round((1900 + r() * 480) * part), "kcal"],
      ["protein", Math.round((105 + r() * 50) * part), "g"],
      ["carbs", Math.round((185 + r() * 80) * part), "g"],
      ["fat", Math.round((50 + r() * 26) * part), "g"],
      ["fiber", Math.round((20 + r() * 14) * part), "g"],
      ["sugar", Math.round((35 + r() * 30) * part), "g"],
      ["water", Math.round((1800 + r() * 1200) * part), "mL"],
      ["caffeine", Math.round(80 + r() * 160), "mg"],
      ["mindful_minutes", r() < 0.35 ? Math.round(5 + r() * 15) : 0, "min"],
    ];
    // Dec 31 (his call): Apple Watch stand hours, for the Stand ring. Derived from stand minutes, no new random draws.
    const standMin = Number(rows.find((x) => x[0] === "stand_minutes")?.[1] ?? 0);
    rows.push(["stand_hours", Math.min(16, Math.round(standMin / 20)), "count"]);
    // Today: protein and water reached, calories under, carbs over their limit (to show the warning).
    if (isToday) {
      const fixed: Record<string, number> = { dietary_energy: 1980, protein: 146, carbs: 268, fat: 52, water: 3200 };
      for (const row of rows) if (row[0] in fixed) row[1] = fixed[row[0]];
    }
    // Today's day totals are stamped no later than now, so Log a goal never shows a time still to come.
    const stamp = isToday ? new Date(Math.min(Date.now(), Date.parse(`${date}T21:00:00.000Z`))).toISOString() : `${date}T21:00:00.000Z`;
    for (const [metric, value, unit] of rows) {
      if (!value && metric !== "steps") continue;
      daily.push({ date, metric, value: String(value), unit, updated_at: stamp, created_at: stamp });
    }
    {
      const inBed = Math.round(400 + r() * 90);
      const awake = Math.round(10 + r() * 25);
      const asleep = inBed - awake;
      const deep = Math.round(asleep * (0.13 + r() * 0.05));
      const rem = Math.round(asleep * (0.2 + r() * 0.05));
      const bed = new Date(`${addDays(date, -1)}T23:${String(Math.floor(r() * 50)).padStart(2, "0")}:00`);
      const wake = new Date(bed.getTime() + inBed * 60_000);
      sleep.push({
        night: addDays(date, -1), start: bed.toISOString(), end: wake.toISOString(), in_bed_min: String(inBed), asleep_min: String(asleep),
        core_min: String(asleep - deep - rem), deep_min: String(deep), rem_min: String(rem), awake_min: String(awake), source: "Apple Watch",
        updated_at: stamp, created_at: stamp,
      });
    }
  }
  return { daily, workouts: [], sleep };
}

/**
 * The demo store. Whatever user id the app asks with, it answers for the demo person, so nothing can reach
 * anyone's real rows. Changes made in the demo (a tick, a logged workout) stay in this tab until the demo ends.
 */
const inner = browserStore({ storage: demoSessionStorage, key: DEMO_DATA_KEY, start: () => (isEmptyDemo() ? buildEmptyDemoData() : buildDemoData()) });

/** Someone new on the test site: nobody until they type a name, kept apart from the sample data. */
const newcomer = browserStore({ storage: demoSessionStorage, key: NEW_DATA_KEY });

export const demoStore: Store = new Proxy(inner, {
  get(sample, prop) {
    const fresh = isNewDemo();
    const target = fresh ? newcomer : sample;
    const v = Reflect.get(target, prop, target);
    if (typeof v !== "function") return v;
    // listFinishers takes no user id; every other method's first argument is the user id.
    if (prop === "listFinishers") return v.bind(target);
    // Apple Health rows are made up on the fly for the sample demo; the empty demo has none.
    if (prop === "listHealthRows")
      return (_userId: string, from: string, to: string) =>
        (fresh || isEmptyDemo() ? Promise.resolve({ daily: [], workouts: [], sleep: [] }) : demoHealthRows(from, to)).then((r) => ({ ...r, daily: [...r.daily, ...handRows(readLog(), r.daily, from, to)] }));
    return (_userId: string, ...rest: unknown[]) => (v as (...a: unknown[]) => unknown).call(target, DEMO_USER.id, ...rest);
  },
});
