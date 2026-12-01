// Workout library (loaded from /data) and shared workout types.
import exercisesData from "@/data/exercises.json";
import quickData from "@/data/quick-workouts.json";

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
  instructions: string[];
  videoUrl: string | null;
};

/** One exercise inside a workout. Which numbers apply depends on the exercise's measure. */
export type WorkoutItem = {
  exerciseId: string;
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
  createdAt: string;
};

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

/** Units a sport's distance can be logged in; the first is the default (US units). */
export const UNITS: Record<Sport, DistanceUnit[]> = { run: ["mi", "km"], ride: ["mi", "km"], swim: ["yd", "m"] };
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

const fmt = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
export const getQuickWorkout = (id: string) => QUICK_WORKOUTS.find((w) => w.id === id);

/** The Workout detail page is used for any category named "Workout". */
export const isWorkoutCategory = (name: string) => name.trim().toLowerCase() === "workout";

/** Short text like "3 × 12", "2 × 30 sec", "20 min, 15 lb" or "30 min, 3.1 mi, 150 ft elevation gain". */
export function describeItem(item: WorkoutItem): string {
  const parts: string[] = [];
  const sets = item.sets ? `${item.sets} × ` : "";
  if (item.reps) parts.push(`${sets}${item.reps}`);
  else if (item.seconds) parts.push(`${sets}${item.seconds} sec`);
  else if (item.sets) parts.push(`${item.sets} sets`);
  if (item.minutes) parts.push(`${item.minutes} min`);
  if (item.weight) parts.push(`${item.weight} lb`);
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

/** Validates and cleans workout items from a request body. Returns null if invalid. */
export function parseItems(input: unknown): WorkoutItem[] | null {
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
