// Workout library (loaded from /data) and shared workout types.
import exercisesData from "@/data/exercises.json";
import quickData from "@/data/quick-workouts.json";
import { isDemo } from "./demo";

export type Measure = "reps" | "time" | "cardio";

/** Cardio that also logs distance: running and riding log elevation gain too, swimming doesn't. */
export type Sport = "run" | "ride" | "swim";
export type DistanceUnit = "mi" | "km" | "yd" | "m";

export type Exercise = {
  id: string;
  name: string;
  group: string;
  equipment: string;
  measure: Measure;
  sport?: Sport;
  /** Other groups this move also shows under, like "HIIT" for mountain climbers. */
  styles?: string[];
  instructions: string[];
  videoUrl: string | null;
};

/** One set of a strength or timed move. Each set keeps its own reps (or seconds) and weight. */
export type SetEntry = {
  reps?: number;
  seconds?: number;
  /** Pounds. */
  weight?: number;
  /** How hard the set felt, RPE 1 to 10 (10 = nothing left). Optional. */
  effort?: number;
  /** A drop: done straight after the entry before it, lighter and without rest (part of a drop set). */
  drop?: boolean;
};

/** How an exercise's sets were done. No style means straight sets. */
export type SetStyle = "drop" | "pyramid";
export const SET_STYLES: SetStyle[] = ["drop", "pyramid"];

/**
 * One exercise inside a workout. Which numbers apply depends on the exercise's measure.
 *
 * Strength and timed moves keep each set in `setList`. `sets`, `reps`, `seconds` and `weight` are then a
 * summary (the set count and the top set), so older readers still make sense. Older logs have no `setList`:
 * `sets` × the same reps and weight. Read sets with setsOf(), which handles both.
 */
export type WorkoutItem = {
  exerciseId: string;
  /** Each set as done, for strength and timed moves. Drops sit right after the set they came from. */
  setList?: SetEntry[];
  /** Drop set or pyramid, when the person picked one. */
  style?: SetStyle;
  sets?: number;
  reps?: number;
  seconds?: number;
  minutes?: number;
  /** Weight in pounds, for manual logs. */
  weight?: number;
  /** Distance for running, riding and swimming, in `unit`. */
  distance?: number;
  /** Climb for running and riding: feet when the unit is mi, metres when it is km. */
  elevation?: number;
  unit?: DistanceUnit;
  /** Optional cardio data from a watch, bike computer or machine (see CARDIO_FIELDS). Blank unless typed or imported. */
  hrAvg?: number;
  hrMax?: number;
  /** Seconds spent in each heart rate zone, zone 1 first. From Apple Health (share of max heart rate); older workouts from Strava's zones. */
  hrZones?: number[];
  /** Watts. */
  powerAvg?: number;
  powerMax?: number;
  /** Normalized (weighted average) power, watts. */
  powerNorm?: number;
  /** Steps a minute for running and walking, pedal turns (rpm) for riding. */
  cadence?: number;
  calories?: number;
  /** Strokes a minute, for swimming and rowing. */
  strokeRate?: number;
  /** Seconds plus strokes for one length. */
  swolf?: number;
  /*
   * From Apple Health (the Health Sync iPhone app), when the watch recorded them. Shown, not typed.
   */
  /** Active plus resting calories, when it differs from `calories` (active only). */
  caloriesTotal?: number;
  /** Laps marked by the watch; for pool swims, lengths. */
  laps?: number;
  /** Total swim strokes. */
  strokes?: number;
  /** Pool length in metres. */
  poolLength?: number;
  /** Running form: average stride (metres), ground contact time (ms), vertical oscillation (cm). */
  strideLength?: number;
  groundContact?: number;
  verticalOscillation?: number;
  /** Seconds for each whole mile, in order. */
  splits?: number[];
  /** Indoor or outdoor, as the watch recorded it. */
  indoor?: boolean;
  /** Where it was recorded, like "Apple Watch". */
  source?: string;
  /** Apple Health's name for the workout type, like "Tennis". */
  healthType?: string;
  note?: string;
  /** Which dumbbells or band to use, e.g. "Two 15 lb dumbbells". */
  load?: string;
};

export type QuickWorkout = {
  id: string;
  name: string;
  summary: string;
  minutes: number;
  restSeconds: number;
  /** Short warm-up moves done before the first exercise. */
  warmup?: string[];
  items: WorkoutItem[];
};

export type FavoriteWorkout = {
  id: string;
  name: string;
  /** "quick" points at a routine in quick-workouts.json; "custom" stores its own items. */
  source: "quick" | "custom";
  quickId: string | null;
  items: WorkoutItem[];
  createdAt: string;
};

export type WorkoutLog = {
  id: string;
  date: string;
  name: string;
  mode: "quick" | "manual";
  items: WorkoutItem[];
  /** Total time for the whole workout, in minutes, when one was typed or timed. Older logs have none. */
  minutes?: number;
  /** A workout still going: exercises are being logged one by one and it hasn't been finished yet. */
  open?: boolean;
  /** When the workout started (UTC ISO), for its total time. Only workouts logged one exercise at a time have one. */
  startedAt?: string;
  /**
   * Set while a finished workout is reopened to add more exercises (UTC ISO): `minutes` then holds its total from
   * before, and finishing again adds the time since it was reopened.
   */
  reopenedAt?: string;
  /** Exercises logged on their own, outside any workout: one such log per day holds them all. */
  loose?: boolean;
  /** Dec 31 (his call): a quick note left at the end of a strength workout or a run, ride or swim. Demo only for now. */
  note?: string;
  /** Apple Health workouts (their Health ids) linked to this log by hand. Always win over the automatic match. */
  healthLinks?: string[];
  /** Apple Health workouts unlinked from this log by hand: never matched with it again. */
  healthOff?: string[];
  /** The Apple Health workouts joined with this log when the logs were read (see healthLink.ts). Never saved. */
  health?: LinkedHealth[];
  createdAt: string;
};

/** An Apple Health workout joined with a typed log: by time (auto) or by hand. */
export type LinkedHealth = {
  healthId: string;
  /** Health's name for the workout type, like "Traditional strength training". */
  name: string;
  start?: string;
  end?: string;
  /** Its numbers in the app's units: time, calories, heart rate, zones, distance and the rest. */
  item: WorkoutItem;
  auto: boolean;
};

/** The name of the day's log of exercises done outside a workout. */
export const LOOSE_NAME = "Exercises";

export const EXERCISES = exercisesData.exercises as Exercise[];
export const QUICK_WORKOUTS = quickData.workouts as QuickWorkout[];

const byId = new Map(EXERCISES.map((e) => [e.id, e]));

/** Equipment groups for the Manual list, in the order they are shown. */
export const KITS = [
  "Bodyweight",
  "Cardio",
  "Dumbbells",
  "Kettlebell",
  "Barbell",
  "Smith machine",
  "Cable machine",
  "Machines",
  "Resistance band",
  "Fitness ball",
  "Other",
] as const;
export type Kit = (typeof KITS)[number];

/** Which equipment group an exercise belongs to, read from its equipment text. */
export function kitOf(e: Exercise): Kit {
  if (e.group === "Cardio") return "Cardio";
  const q = e.equipment.toLowerCase();
  if (q.includes("kettlebell")) return "Kettlebell";
  if (q.includes("smith")) return "Smith machine";
  if (/barbell|ez bar|trap bar|landmine/.test(q)) return "Barbell";
  if (q.includes("cable")) return "Cable machine";
  if (q.includes("machine")) return "Machines";
  if (q.includes("dumbbell")) return "Dumbbells";
  if (q.includes("band")) return "Resistance band";
  if (q.includes("ball")) return "Fitness ball";
  if (/bodyweight|none|step|pull-up bar/.test(q)) return "Bodyweight";
  return "Other";
}
export const getExercise = (id: string) => byId.get(id);

/** Cardio moves (Focus: Cardio in the Exercises search) and everything else (weights, bodyweight, HIIT, yoga). */
export const isCardio = (e: Exercise) => e.group === "Cardio";
export const STRENGTH_EXERCISES = EXERCISES.filter((e) => !isCardio(e));
export const CARDIO_EXERCISES = EXERCISES.filter(isCardio);

/** Units a sport's distance can be logged in; the first is the default (US units). */
export const UNITS: Record<Sport, DistanceUnit[]> = { run: ["mi", "km"], ride: ["mi", "km"], swim: ["m", "yd"] };
export const UNIT_NAME: Record<DistanceUnit, string> = { mi: "miles", km: "kilometres", yd: "yards", m: "metres" };
export const sportOf = (exerciseId: string) => getExercise(exerciseId)?.sport;
export const hasElevation = (sport?: Sport) => sport === "run" || sport === "ride";
/** The unit an item's distance is in: its own, else the sport's default. */
export const unitOf = (item: WorkoutItem): DistanceUnit | undefined => {
  const sport = sportOf(item.exerciseId);
  if (!sport) return undefined;
  return item.unit && UNITS[sport].includes(item.unit) ? item.unit : UNITS[sport][0];
};
/** Elevation is in feet with miles or yards, metres with km or metres. */
export const elevationUnit = (unit?: DistanceUnit) => (unit === "km" || unit === "m" ? "m" : "ft");

/** Optional cardio numbers. Which ones an exercise offers depends on what it is (cardioFields). */
export type CardioKey = "hrAvg" | "hrMax" | "powerAvg" | "powerMax" | "powerNorm" | "cadence" | "calories" | "strokeRate" | "swolf";
export type CardioField = { key: CardioKey; label: string; unit: string; max: number; decimals: boolean };
const F = (key: CardioKey, label: string, unit: string, max: number, decimals = false): CardioField => ({ key, label, unit, max, decimals });

/**
 * The extra boxes an exercise gets: heart rate and calories for all cardio, then what its sport measures.
 * Running: cadence (steps a minute) and power (from a running power meter or watch). Riding: power, max power,
 * normalized power and cadence (rpm). Swimming: stroke rate and SWOLF. Rowing: power and stroke rate. Walking: cadence.
 */
export function cardioFields(exerciseId: string): CardioField[] {
  const ex = getExercise(exerciseId);
  if (ex?.measure !== "cardio") return [];
  const hr = [F("hrAvg", "Avg heart rate", "bpm", 250), F("hrMax", "Max heart rate", "bpm", 250)];
  const cal = F("calories", "Calories", "kcal", 10000);
  const extra: CardioField[] =
    ex.sport === "run"
      ? [F("cadence", "Avg cadence", "spm", 300, true), F("powerAvg", "Avg power", "W", 3000)]
      : ex.sport === "ride"
        ? [
            F("powerAvg", "Avg power", "W", 3000),
            F("powerMax", "Max power", "W", 3000),
            F("powerNorm", "Normalized power", "W", 3000),
            F("cadence", "Avg cadence", "rpm", 300, true),
          ]
        : ex.sport === "swim"
          ? [F("strokeRate", "Stroke rate", "per min", 150, true), F("swolf", "SWOLF", "", 300)]
          : ex.id === "rowing-machine"
            ? [F("powerAvg", "Avg power", "W", 3000), F("strokeRate", "Stroke rate", "spm", 150, true)]
            : ex.id === "walk"
              ? [F("cadence", "Avg cadence", "spm", 300, true)]
              : [];
  return [...hr, ...extra, cal];
}

/** "12:05" from seconds. */
const mmss = (seconds: number) => {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${rest}` : `${m}:${rest}`;
};

/**
 * Details only a watch records (from Apple Health or Strava) as short pieces:
 * ["Indoor", "Zones 2:10, 12:00, 8:30, 1:00, 0:00", "Splits 9:40, 9:32", "1.12 m stride", "24 laps", "from Apple Watch"].
 */
export function watchExtras(item: WorkoutItem): string[] {
  const out: string[] = [];
  if (item.healthType && item.exerciseId === "other-workout") out.push(item.healthType);
  if (item.indoor === true) out.push("Indoor");
  if (item.caloriesTotal) out.push(`${item.caloriesTotal.toLocaleString("en-US")} kcal total`);
  if (item.hrZones?.length === 5) out.push(`Heart rate zones 1 to 5: ${item.hrZones.map(mmss).join(", ")}`);
  if (item.splits?.length) out.push(`Mile splits ${item.splits.map(mmss).join(", ")}`);
  if (item.strideLength) out.push(`${fmt(item.strideLength)} m stride`);
  if (item.groundContact) out.push(`${fmt(item.groundContact)} ms ground contact`);
  if (item.verticalOscillation) out.push(`${fmt(item.verticalOscillation)} cm vertical oscillation`);
  if (item.laps) out.push(`${item.laps} ${sportOf(item.exerciseId) === "swim" ? (item.laps === 1 ? "length" : "lengths") : item.laps === 1 ? "lap" : "laps"}`);
  if (item.strokes) out.push(`${item.strokes.toLocaleString("en-US")} strokes`);
  if (item.poolLength) out.push(`${fmt(item.poolLength)} m pool`);
  if (item.source) out.push(`from ${item.source}`);
  return out;
}

const clock = (minutes: number) => {
  const total = Math.round(minutes * 60);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
};

/**
 * Pace or speed worked out from minutes and distance: "9:40 /mi" for running, "15.2 mph" for riding,
 * "2:05 /100 yd" for swimming. Undefined when either number is missing or the result is silly.
 */
export function paceText(item: WorkoutItem): string | undefined {
  const sport = sportOf(item.exerciseId);
  const unit = unitOf(item);
  if (!sport || !unit || !item.minutes || !item.distance) return undefined;
  if (sport === "ride") {
    const speed = item.distance / (item.minutes / 60);
    return speed < 200 ? `${speed.toFixed(1)} ${unit === "mi" ? "mph" : "km/h"}` : undefined;
  }
  const per = sport === "swim" ? item.minutes / (item.distance / 100) : item.minutes / item.distance;
  if (per <= 0 || per >= 100) return undefined;
  return sport === "swim" ? `${clock(per)} /100 ${unit}` : `${clock(per)} /${unit}`;
}

/** The cardio data and pace as short pieces: ["9:40 /mi", "HR 148 avg, 172 max", "205 W avg, 610 max", "172 spm", "540 kcal"]. */
export function cardioExtras(item: WorkoutItem): string[] {
  const fields = cardioFields(item.exerciseId);
  if (!fields.length) return [];
  const has = (k: CardioKey) => fields.some((f) => f.key === k) && item[k] !== undefined;
  const out: string[] = [];
  const pace = paceText(item);
  if (pace) out.push(pace);
  if (has("hrAvg") || has("hrMax"))
    out.push(`HR ${[has("hrAvg") ? `${item.hrAvg} avg` : "", has("hrMax") ? `${item.hrMax} max` : ""].filter(Boolean).join(", ")}`);
  // "205 W avg, 610 max, 221 NP": the unit once, on the first number.
  const watts = [
    has("powerAvg") ? [item.powerAvg, "avg"] : null,
    has("powerMax") ? [item.powerMax, "max"] : null,
    has("powerNorm") ? [item.powerNorm, "NP"] : null,
  ].filter((w): w is [number, string] => w !== null);
  if (watts.length) out.push(watts.map(([n, what], k) => (k === 0 ? `${n} W ${what}` : `${n} ${what}`)).join(", "));
  if (has("cadence")) out.push(`${fmt(item.cadence!)} ${fields.find((f) => f.key === "cadence")!.unit}`);
  if (has("strokeRate")) out.push(`${fmt(item.strokeRate!)} strokes/min`);
  if (has("swolf")) out.push(`SWOLF ${item.swolf}`);
  if (has("calories")) out.push(`${item.calories!.toLocaleString("en-US")} kcal`);
  return [...out, ...watchExtras(item)];
}

const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
export const getQuickWorkout = (id: string) => QUICK_WORKOUTS.find((w) => w.id === id);

/** The Workout detail page is used for any category named "Workout". */
export const isWorkoutCategory = (name: string) => name.trim().toLowerCase() === "workout";

/** Strength and timed moves are logged set by set; cardio isn't. */
export const usesSets = (exerciseId: string) => getExercise(exerciseId)?.measure !== "cardio";

const SET_KEYS = ["reps", "seconds", "weight"] as const;
/** Effort is RPE, whole numbers 1 to 10. */
export const MAX_EFFORT = 10;

/**
 * Every set of an exercise. A log from before sets were kept one by one comes back as `sets` copies of
 * its reps (or seconds) and weight; one with numbers but no set count is one set. Cardio has none.
 */
export function setsOf(item: WorkoutItem): SetEntry[] {
  if (!usesSets(item.exerciseId)) return [];
  if (item.setList?.length) return item.setList;
  const one: SetEntry = {};
  for (const k of SET_KEYS) if (item[k]) one[k] = item[k];
  const n = item.sets ?? (Object.keys(one).length ? 1 : 0);
  return Array.from({ length: n }, () => ({ ...one }));
}

/** The heaviest set, and among equal weights the one with the most reps (or seconds). */
export function topSet(list: SetEntry[]): SetEntry | undefined {
  let best: SetEntry | undefined;
  for (const s of list) {
    if (!best) best = s;
    else if ((s.weight ?? 0) !== (best.weight ?? 0)) {
      if ((s.weight ?? 0) > (best.weight ?? 0)) best = s;
    } else if ((s.reps ?? s.seconds ?? 0) > (best.reps ?? best.seconds ?? 0)) best = s;
  }
  return best;
}

/**
 * The item with these sets, plus the summary numbers older readers use: the set count and the top set.
 * Timed moves keep seconds, the rest keep reps.
 */
export function withSets(item: WorkoutItem, list: SetEntry[]): WorkoutItem {
  const timed = getExercise(item.exerciseId)?.measure === "time";
  const clean = list.map((s, k) => {
    const out: SetEntry = {};
    if (timed ? s.seconds : s.reps) out[timed ? "seconds" : "reps"] = timed ? s.seconds : s.reps;
    if (s.weight) out.weight = s.weight;
    if (s.effort) out.effort = s.effort;
    // The first entry can't be a drop: there's nothing before it to drop from.
    if (s.drop && k > 0) out.drop = true;
    return out;
  });
  const top = topSet(clean);
  const working = workingSets(clean).length;
  return {
    ...item,
    setList: clean.length ? clean : undefined,
    sets: working || undefined,
    reps: timed ? undefined : top?.reps,
    seconds: timed ? top?.seconds : undefined,
    weight: top?.weight,
  };
}

/**
 * One set's volume, reps × lb. Dec 31 (his call): "For the workouts that do not have weight in it, put like in the
 * volume, just multiply by 1 instead of 0." On the demo a set with reps and no weight counts as reps × 1. A set held
 * for time with no reps (a dead hang, a plank) still adds nothing. The stored weight is never changed.
 */
export const setVolume = (s: { reps?: number; weight?: number }) => (s.reps ?? 0) * ((s.weight ?? 0) > 0 ? s.weight! : isDemo() ? 1 : 0);

/** Dec 31 (his call): the most a quick workout note holds. */
export const NOTE_MAX = 280;

/** Sets that aren't drops: what "sets" means when counting (a set and its drops count as one). */
export const workingSets = (list: SetEntry[]) => list.filter((s) => !s.drop);

/** Each working set with the drops that follow it: [[set, drop, drop], [set], ...]. */
export function setChains(list: SetEntry[]): SetEntry[][] {
  const out: SetEntry[][] = [];
  for (const s of list) {
    if (s.drop && out.length) out[out.length - 1].push(s);
    else out.push([s]);
  }
  return out;
}

const sameSet = (a: SetEntry, b: SetEntry) =>
  SET_KEYS.every((k) => (a[k] ?? 0) === (b[k] ?? 0)) && !a.drop === !b.drop;
const sameEffort = (list: SetEntry[]) => list.every((s) => (s.effort ?? 0) === (list[0]?.effort ?? 0));

/** "25 lb × 10" for one set, "10" without a weight, "30 sec" for timed moves, then " @ RPE 8" when effort was logged. */
function describeSet(s: SetEntry) {
  const amount = s.seconds ? `${s.seconds} sec` : s.reps ? `${s.reps}` : "";
  const base = s.weight ? (amount ? `${s.weight} lb × ${amount}` : `${s.weight} lb`) : amount || "–";
  return s.effort ? `${base} @ RPE ${s.effort}` : base;
}

/**
 * Short text like "3 × 12", "2 × 30 sec", "20 min, 15 lb" or "30 min, 3.1 mi, 150 ft elevation gain".
 * Sets that differ read one by one: "25 lb × 10, 30 lb × 8", or "12, 10, 8 reps, 25 lb" when only reps change.
 */
export function describeItem(item: WorkoutItem): string {
  const list = setsOf(item);
  // A drop set reads as chains, "25 lb × 10 → 20 lb × 8 → 15 lb × 8"; a pyramid lists each set.
  if (list.some((s) => s.drop) || (item.style === "pyramid" && list.length > 1)) {
    const text = setChains(list)
      .map((chain) => chain.map(describeSet).join(" → "))
      .join(", ");
    const label = list.some((s) => s.drop) ? (item.style === "pyramid" ? "Pyramid with drops" : "Drop set") : "Pyramid";
    return `${label}: ${text}`;
  }
  const mixedEffort = !sameEffort(list);
  if (list.length > 1 && (mixedEffort || !list.every((s) => sameSet(s, list[0])))) {
    if (mixedEffort) return list.map(describeSet).join(", ");
    const weights = new Set(list.map((s) => s.weight ?? 0));
    if (weights.size === 1) {
      const w = list[0].weight;
      const timed = list.some((s) => s.seconds);
      const amounts = list.map((s) => (timed ? s.seconds : s.reps) ?? "–").join(", ");
      const e = list[0].effort;
      return [`${amounts} ${timed ? "sec" : "reps"}`, w ? `${w} lb` : "", e ? `RPE ${e}` : ""].filter(Boolean).join(", ");
    }
    return list.map(describeSet).join(", ");
  }
  const parts: string[] = [];
  const effort = list[0]?.effort;
  const sets = item.sets ? `${item.sets} × ` : "";
  if (item.reps) parts.push(`${sets}${item.reps}`);
  else if (item.seconds) parts.push(`${sets}${item.seconds} sec`);
  else if (item.sets) parts.push(`${item.sets} sets`);
  if (item.minutes) parts.push(`${item.minutes} min`);
  if (item.weight) parts.push(`${item.weight} lb`);
  if (effort) parts.push(`RPE ${effort}`);
  const unit = unitOf(item);
  if (unit && item.distance) parts.push(`${fmt(item.distance)} ${unit}`);
  if (unit && item.elevation && hasElevation(sportOf(item.exerciseId)))
    parts.push(`${fmt(item.elevation)} ${elevationUnit(unit)} elevation gain`);
  return parts.join(", ");
}

const NUM_LIMITS: Record<string, number> = {
  sets: 50,
  reps: 1000,
  seconds: 3600,
  minutes: 600,
  weight: 2000,
  distance: 200000,
  elevation: 60000,
};

/**
 * Validates and cleans workout items from a request body. Returns null if invalid.
 * Cardio data (heart rate, power and so on) is optional: a blank or out-of-range box is left off rather than
 * refusing the log. Pass `{ cardioData: false }` for favorites, which keep plans, not one day's readings.
 */
export function parseItems(input: unknown, opts: { cardioData?: boolean } = {}): WorkoutItem[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > 50) return null;
  const out: WorkoutItem[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") return null;
    const r = raw as Record<string, unknown>;
    if (typeof r.exerciseId !== "string" || !byId.has(r.exerciseId)) return null;
    const item: WorkoutItem = { exerciseId: r.exerciseId };
    for (const [k, max] of Object.entries(NUM_LIMITS)) {
      const v = r[k];
      if (v === undefined || v === null || v === "") continue;
      const n = Number(v);
      if (!Number.isFinite(n) || n < 0 || n > max) return null;
      // Distance keeps two decimals, so 3.11 miles stays 3.11.
      const places = k === "distance" ? 100 : 10;
      if (n > 0) (item as Record<string, unknown>)[k] = Math.round(n * places) / places;
    }
    const sport = getExercise(item.exerciseId)?.sport;
    if (!sport) {
      delete item.distance;
      delete item.elevation;
    } else {
      if (!hasElevation(sport)) delete item.elevation;
      if (item.distance || item.elevation)
        item.unit = UNITS[sport].includes(r.unit as DistanceUnit) ? (r.unit as DistanceUnit) : UNITS[sport][0];
    }
    // Each set's own numbers. Old-style items (sets × reps) become a set list too, so every new log has one.
    if (usesSets(item.exerciseId)) {
      let list: SetEntry[] | null = null;
      if (Array.isArray(r.setList)) {
        if (r.setList.length > NUM_LIMITS.sets) return null;
        list = [];
        for (const rawSet of r.setList) {
          if (!rawSet || typeof rawSet !== "object") return null;
          const set: SetEntry = {};
          for (const k of SET_KEYS) {
            const v = (rawSet as Record<string, unknown>)[k];
            if (v === undefined || v === null || v === "") continue;
            const n = Number(v);
            if (!Number.isFinite(n) || n < 0 || n > NUM_LIMITS[k]) return null;
            if (n > 0) set[k] = Math.round(n * 10) / 10;
          }
          // Effort is optional: blank or out of range is simply left off rather than refusing the log.
          const e = Number((rawSet as Record<string, unknown>).effort);
          if (Number.isFinite(e) && e >= 1 && e <= MAX_EFFORT) set.effort = Math.round(e);
          if ((rawSet as Record<string, unknown>).drop === true) set.drop = true;
          list.push(set);
        }
      }
      Object.assign(item, withSets(item, list && list.length ? list : setsOf(item)));
      for (const k of ["setList", "sets", "reps", "seconds", "weight"] as const) if (item[k] === undefined) delete item[k];
      if (SET_STYLES.includes(r.style as SetStyle)) item.style = r.style as SetStyle;
    }
    if (opts.cardioData !== false)
      for (const f of cardioFields(item.exerciseId)) {
        const v = r[f.key];
        if (v === undefined || v === null || v === "") continue;
        const n = Number(v);
        if (!Number.isFinite(n) || n <= 0 || n > f.max) continue;
        item[f.key] = f.decimals ? Math.round(n * 10) / 10 : Math.round(n);
      }
    if (typeof r.note === "string" && r.note.trim()) item.note = r.note.trim().slice(0, 80);
    if (typeof r.load === "string" && r.load.trim()) item.load = r.load.trim().slice(0, 60);
    out.push(item);
  }
  return out;
}

export function cleanName(input: unknown, fallback = ""): string | null {
  const name = typeof input === "string" ? input.trim().replace(/\s+/g, " ") : fallback;
  if (!name || name.length > 60) return null;
  return name;
}

/** A workout left unnamed is called Cardio when every move in it is cardio, else Workout. */
export const defaultLogName = (items: WorkoutItem[]) =>
  items.length > 0 &&
  items.every((i) => {
    const e = getExercise(i.exerciseId);
    return !!e && isCardio(e);
  })
    ? "Cardio"
    : "Workout";

/**
 * Dec 29 (his call): runs, rides and swims count under Running, Biking and Swimming only, never as Workouts.
 * Each log keeps its other items; a log that was only a run, ride or swim drops out.
 */
export function withoutSports(logs: WorkoutLog[]): WorkoutLog[] {
  const out: WorkoutLog[] = [];
  for (const l of logs) {
    const items = l.items.filter((i) => !getExercise(i.exerciseId)?.sport);
    if (items.length === l.items.length) out.push(l);
    else if (items.length) out.push({ ...l, items });
  }
  return out;
}
