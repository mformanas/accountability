// Apple Health workouts into the workout log.
//
// The Health Sync iPhone app writes every Apple Health workout, with all its details, to the health_workouts
// tab (one row per workout, see apps-script/Code.gs). This turns them into ordinary workout logs, so they show
// on the Workout pages, in Stats > Logged workouts, and in the home page's totals, the same as a Strava import.
//
// Per Health workout:
//   - Its log id is "health-<Health id>". If that id is in workout_logs already (even removed in the app), it's
//     skipped, so nothing is added twice and a removed one stays removed.
//   - If a workout already in the log on that day looks like the same one (typed in the app or synced from
//     Strava: same kind, about the same time or distance; for strength, yoga and HIIT, any entry of that kind),
//     nothing is added and the existing entry isn't changed. The Health row stays in health_workouts.
//   - Otherwise a log is added (mode "health", name ending "· Apple Health") and that day's Workout is ticked.
// Every Health type gets an entry: running, walking, riding, swimming, rowing, elliptical, stairs and jump rope
// map to those exercises; strength, HIIT and yoga-type sessions to their session exercises; anything else
// (tennis, golf, skiing…) to Other workout, with the Health type in the log's name.

import { getExercise, type WorkoutItem } from "./workouts";

/** health_workouts columns, in order (see SCHEMA in store/sheets.ts). */
export const HEALTH_WORKOUT_COLUMNS = [
  "user_id", "workout_id", "date", "start", "end", "type", "indoor", "duration_min", "distance_m",
  "active_kcal", "total_kcal", "avg_hr", "max_hr", "elevation_m", "avg_power_w", "max_power_w",
  "avg_cadence", "avg_speed_mps", "laps", "strokes", "pool_length_m", "source", "details_json",
  "updated_at", "created_at",
] as const;

type Col = (typeof HEALTH_WORKOUT_COLUMNS)[number];
const col = (row: string[], name: Col) => String(row[HEALTH_WORKOUT_COLUMNS.indexOf(name)] ?? "").trim();

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};
const round = (n: number, places = 0) => Math.round(n * 10 ** places) / 10 ** places;

const SESSION: Record<string, string> = {
  traditional_strength_training: "strength-session",
  functional_strength_training: "strength-session",
  core_training: "strength-session",
  hiit: "hiit-session",
  cross_training: "hiit-session",
  mixed_cardio: "hiit-session",
  kickboxing: "hiit-session",
  boxing: "hiit-session",
  martial_arts: "hiit-session",
  cardio_dance: "hiit-session",
  social_dance: "hiit-session",
  yoga: "yoga-session",
  pilates: "yoga-session",
  flexibility: "yoga-session",
  mind_and_body: "yoga-session",
  cooldown: "yoga-session",
  preparation_and_recovery: "yoga-session",
};

type Details = {
  stats?: Record<string, { sum?: number; avg?: number; min?: number; max?: number; unit?: string }>;
  metadata?: Record<string, unknown>;
  hr_zones_seconds?: number[];
  splits_mile_seconds?: number[];
};

function readDetails(s: string): Details {
  try {
    const v = JSON.parse(s);
    return v && typeof v === "object" ? (v as Details) : {};
  } catch {
    return {};
  }
}

/** The app's exercise for a Health workout type. */
export function exerciseForHealth(type: string, indoor: boolean, details: Details, poolLength?: number): string {
  switch (type) {
    case "running":
      return indoor ? "run-indoor" : "run";
    case "walking":
    case "hiking":
      return "walk";
    case "cycling":
      return indoor ? "cycle-indoor" : "cycle";
    case "swimming": {
      // Health: 1 = pool, 2 = open water.
      const where = Number(details.metadata?.SwimmingLocationType);
      return where === 2 && !poolLength ? "swim-open-water" : "swim-pool";
    }
    case "rowing":
      return "rowing-machine";
    case "elliptical":
      return "elliptical";
    case "stair_climbing":
    case "stairs":
      return "stair-climber";
    case "jump_rope":
      return "jump-rope";
    default:
      return SESSION[type] ?? "other-workout";
  }
}

/** "traditional_strength_training" -> "Traditional strength training", "hiit" -> "HIIT". */
export function healthTypeName(type: string) {
  if (type === "hiit") return "HIIT";
  if (type.startsWith("workout_")) return "Workout";
  const t = type.replace(/_/g, " ").trim();
  return t ? t[0].toUpperCase() + t.slice(1) : "Workout";
}

const FAMILY: Record<string, string> = {
  run: "run", "run-indoor": "run", cycle: "ride", "cycle-indoor": "ride",
  "swim-pool": "swim", "swim-open-water": "swim", walk: "walk", "rowing-machine": "row",
  elliptical: "elliptical", "stair-climber": "stairs", "jump-rope": "jump-rope",
};

/** The cardio item for a Health workout row, in the app's units (miles and feet; yards for swimming). */
export function itemForHealth(row: string[]): { item: WorkoutItem; type: string } {
  const type = col(row, "type");
  const indoor = col(row, "indoor") === "true";
  const details = readDetails(col(row, "details_json"));
  const poolLength = num(col(row, "pool_length_m"));
  const exerciseId = exerciseForHealth(type, indoor, details, poolLength);
  const fam = FAMILY[exerciseId];
  const item: WorkoutItem = { exerciseId };

  const minutes = num(col(row, "duration_min"));
  if (minutes) item.minutes = Math.min(600, round(minutes, 1));
  const metres = num(col(row, "distance_m"));
  if (metres && (fam === "run" || fam === "ride")) {
    item.distance = round(metres / 1609.344, 2);
    item.unit = "mi";
    const climb = num(col(row, "elevation_m"));
    if (climb && !indoor) item.elevation = round(climb * 3.28084);
  } else if (metres && fam === "swim") {
    item.distance = round(metres / 0.9144);
    item.unit = "yd";
  }
  const hrAvg = num(col(row, "avg_hr"));
  const hrMax = num(col(row, "max_hr"));
  if (hrAvg && hrAvg <= 250) item.hrAvg = round(hrAvg);
  if (hrMax && hrMax <= 250) item.hrMax = round(hrMax);
  const zones = details.hr_zones_seconds;
  if (Array.isArray(zones) && zones.length === 5 && zones.every((z) => Number.isFinite(Number(z)) && Number(z) >= 0))
    item.hrZones = zones.map((z) => Math.round(Number(z)));
  const watts = num(col(row, "avg_power_w"));
  const wattsMax = num(col(row, "max_power_w"));
  if (watts && (fam === "run" || fam === "ride" || fam === "row")) item.powerAvg = round(watts);
  if (wattsMax && (fam === "run" || fam === "ride" || fam === "row")) item.powerMax = round(wattsMax);
  const cad = num(col(row, "avg_cadence"));
  if (cad && (fam === "run" || fam === "walk" || fam === "ride")) item.cadence = round(cad);
  const kcal = num(col(row, "active_kcal"));
  if (kcal && kcal <= 10000) item.calories = round(kcal);
  const total = num(col(row, "total_kcal"));
  if (total && total <= 15000 && total !== kcal) item.caloriesTotal = round(total);

  // Swimming: laps (lengths), strokes, pool length, stroke rate and SWOLF.
  const laps = num(col(row, "laps"));
  const strokes = num(col(row, "strokes"));
  if (fam === "swim") {
    if (laps) item.laps = Math.round(laps);
    if (strokes) item.strokes = Math.round(strokes);
    if (poolLength) item.poolLength = round(poolLength, 1);
    if (strokes && minutes) item.strokeRate = round(strokes / minutes, 1);
    if (laps && strokes && minutes) item.swolf = Math.round((minutes * 60) / laps + strokes / laps);
  } else if (laps) {
    item.laps = Math.round(laps);
  }

  // Running form, when the watch measured it.
  const stats = details.stats ?? {};
  const stride = num(stats.RunningStrideLength?.avg);
  const contact = num(stats.RunningGroundContactTime?.avg);
  const bounce = num(stats.RunningVerticalOscillation?.avg);
  if (stride) item.strideLength = round(stride, 2);
  if (contact) item.groundContact = round(contact);
  if (bounce) item.verticalOscillation = round(bounce, 1);

  const splits = details.splits_mile_seconds;
  if (Array.isArray(splits) && splits.length && splits.every((s) => num(s)))
    item.splits = splits.map((s) => Math.round(Number(s)));

  if (col(row, "indoor")) item.indoor = indoor;
  const source = col(row, "source");
  if (source) item.source = source;
  item.healthType = healthTypeName(type);
  return { item, type };
}

const isRemoved = (mode: string) => mode.toUpperCase().startsWith("REMOVED ");

/** Items in a log's items_json cell (a plain list, or {"items": [...] }). */
function itemsOf(s: string): WorkoutItem[] {
  try {
    const v = JSON.parse(s);
    if (Array.isArray(v)) return v;
    if (v && typeof v === "object" && Array.isArray(v.items)) return v.items;
  } catch {}
  return [];
}

/** Does an entry already in the log look like this Health workout? */
function sameWorkout(existing: WorkoutItem, health: WorkoutItem) {
  const ex = getExercise(existing.exerciseId);
  // Strength: any strength move logged that day (a move missing from the library counts as one).
  if (health.exerciseId === "strength-session")
    return existing.exerciseId === "strength-session" || (ex ? ex.measure !== "cardio" && ex.group !== "Yoga" && ex.group !== "HIIT" : true);
  if (health.exerciseId === "yoga-session") return existing.exerciseId === "yoga-session" || ex?.group === "Yoga";
  if (health.exerciseId === "hiit-session") return existing.exerciseId === "hiit-session" || ex?.group === "HIIT";
  if (health.exerciseId === "other-workout") {
    if (existing.exerciseId !== "other-workout") return false;
    return !existing.healthType || existing.healthType === health.healthType;
  }
  if (!FAMILY[existing.exerciseId] || FAMILY[existing.exerciseId] !== FAMILY[health.exerciseId]) return false;
  const em = num(existing.minutes);
  const hm = num(health.minutes);
  if (em && hm && Math.abs(em - hm) <= Math.max(5, hm * 0.25)) return true;
  const ed = num(existing.distance);
  const hd = num(health.distance);
  if (ed && hd && existing.unit === health.unit && Math.abs(ed - hd) <= hd * 0.1) return true;
  return !em && !ed;
}

export type Write = { action: "upsert"; tab: "workout_logs" | "checkins"; keyColumns: number[]; values: string[] };
export type HealthImportResult = { added: string[]; already: string[]; writes: Write[] };

const logName = (type: string) => `${healthTypeName(type)} · Apple Health`;

/**
 * Works out the writes, without making them. Rows are the Sheet's rows as cell arrays in its column order.
 */
export function planHealthImport(opts: {
  healthRows: string[][];
  logRows: string[][];
  categoryRows: string[][];
  userId: string;
  now?: string;
}): HealthImportResult {
  const { userId } = opts;
  const now = opts.now ?? new Date().toISOString();
  const mine = opts.logRows.filter((c) => String(c[1]).toLowerCase() === userId);
  const ids = new Set(mine.map((c) => String(c[0])));
  const workoutCat = opts.categoryRows.find(
    (c) =>
      String(c[1]).toLowerCase() === userId &&
      String(c[2]).trim().toLowerCase() === "workout" &&
      !["TRUE", "WATCH", "UNWATCH"].includes(String(c[4] ?? "").trim().toUpperCase()),
  );
  // Entries already in the log, by day; each can stand for one Health workout only.
  const byDay = new Map<string, { key: string; item: WorkoutItem }[]>();
  for (const c of mine) {
    if (isRemoved(String(c[4]))) continue;
    itemsOf(String(c[5])).forEach((item, i) => {
      const list = byDay.get(String(c[2])) ?? [];
      list.push({ key: `${c[0]}:${i}`, item });
      byDay.set(String(c[2]), list);
    });
  }
  const claimed = new Set<string>();
  const ticked = new Set<string>();
  const result: HealthImportResult = { added: [], already: [], writes: [] };

  const rows = opts.healthRows
    .filter((r) => String(r[0]).toLowerCase() === userId && col(r, "workout_id") && /^\d{4}-\d{2}-\d{2}$/.test(col(r, "date")))
    .sort((a, b) => col(a, "start").localeCompare(col(b, "start")));

  for (const r of rows) {
    const id = `health-${col(r, "workout_id")}`;
    const date = col(r, "date");
    if (ids.has(id)) continue;
    const { item, type } = itemForHealth(r);
    const label = `${healthTypeName(type)} (${date})`;
    const match = (byDay.get(date) ?? []).find((e) => !claimed.has(e.key) && sameWorkout(e.item, item));
    if (match) {
      claimed.add(match.key);
      result.already.push(label);
      continue;
    }
    const minutes = item.minutes ? Math.max(1, Math.round(item.minutes)) : undefined;
    const cell = JSON.stringify(minutes ? { items: [item], minutes } : [item]);
    result.writes.push({ action: "upsert", tab: "workout_logs", keyColumns: [0, 1], values: [id, userId, date, logName(type), "health", cell, now, now] });
    ids.add(id);
    const list = byDay.get(date) ?? [];
    list.push({ key: `${id}:0`, item });
    claimed.add(`${id}:0`);
    byDay.set(date, list);
    result.added.push(label);
    if (workoutCat && !ticked.has(date)) {
      ticked.add(date);
      result.writes.push({ action: "upsert", tab: "checkins", keyColumns: [0, 1, 2], values: [userId, date, String(workoutCat[0]), "TRUE", now, now] });
    }
  }
  return result;
}
