// Strava workouts into the Sheet as cardio logs.
//
// Claude reads Manas's activities with Strava's own connector (on the evening routine, or when he
// says "sync Strava"), then pastes them on the Strava page (/strava/), which calls importStrava().
// The page runs in the browser, so it reaches the Sheet's script the same way the rest of the app does.
//
// Activities come as Strava's connector gives them: list_activities (id, name, sport_type, start_local,
// is_trainer, and a summary with distance, moving_time, elapsed_time, elevation_gain, total_calories),
// with get_activity_performance's numbers added under "performance" (average_heartrate, max_heartrate,
// average_watts, has_device_watts, average_cadence, calories). Strava's API names (start_date_local,
// trainer, total_elevation_gain, max_watts, weighted_average_watts, kilojoules) work too. SI units:
// metres and seconds. The connector's running and walking cadence is already steps a minute.
// Missing fields stay blank.
//
// Time in heart rate zones: "heart_rate_zone_seconds", a list of 5 numbers (seconds in zone 1 to 5, cut by
// the athlete's Strava zones), on the activity or inside "performance". The connector doesn't give it ready
// made, so Claude works it out from the activity's heart_rate and time streams.
//
// Per activity:
//   - Its log id is "strava-<activity id>". If that id is in the Sheet already (even removed in the app),
//     it's skipped, so a second run adds nothing and a removed Strava workout stays removed.
//   - If a workout typed in the app on the same day is the same kind with about the same time or
//     distance, nothing new is added: Strava's numbers go into that entry's blank boxes only.
//   - Otherwise a new log is added (mode "strava", name ending "· Strava") and that day's Workout is
//     ticked, the same as logging in the app.
//   - Activities with no matching cardio exercise in the app (weights, yoga and so on) are skipped and listed.

import type { WorkoutItem } from "./workouts";

export type StravaActivity = Record<string, unknown>;

/** One flat record from either shape: the connector's (summary and performance nested) or the API's. */
export function flatten(a: StravaActivity): StravaActivity {
  const nested = (k: string) => (a[k] && typeof a[k] === "object" && !Array.isArray(a[k]) ? (a[k] as StravaActivity) : {});
  const f: StravaActivity = { ...a, ...nested("summary"), ...nested("performance") };
  f.start_date_local ??= f.start_local;
  f.trainer ??= f.is_trainer;
  f.total_elevation_gain ??= f.elevation_gain;
  f.calories ??= f.total_calories;
  f.average_cadence ??= f.avg_cadence;
  // Strava estimates power on rides without a power meter; only a measured figure is kept.
  if (f.has_device_watts === false) delete f.average_watts;
  return f;
}

const RUN = ["Run", "TrailRun", "VirtualRun"];
const RIDE = ["Ride", "MountainBikeRide", "GravelRide", "EBikeRide", "EMountainBikeRide", "VirtualRide", "Velomobile", "Handcycle"];
const WALK = ["Walk", "Hike"];
const SWIM = ["Swim"];
const ROW = ["Rowing", "VirtualRow"];
const ELLIPTICAL = ["Elliptical"];
const STAIRS = ["StairStepper"];

/** The app's exercise for a Strava activity, or null when the app has none. */
export function exerciseFor(a: StravaActivity): string | null {
  const t = String(a.sport_type ?? a.type ?? "").replace(/\s+/g, "");
  const indoor = a.trainer === true || t.startsWith("Virtual");
  if (RUN.includes(t)) return indoor ? "run-indoor" : "run";
  if (RIDE.includes(t)) return indoor ? "cycle-indoor" : "cycle";
  if (WALK.includes(t)) return "walk";
  if (SWIM.includes(t)) return Array.isArray(a.start_latlng) && a.start_latlng.length === 2 ? "swim-open-water" : "swim-pool";
  if (ROW.includes(t)) return "rowing-machine";
  if (ELLIPTICAL.includes(t)) return "elliptical";
  if (STAIRS.includes(t)) return "stair-climber";
  return null;
}

/** Exercises that count as the same workout when matching one typed in the app. */
const FAMILY: Record<string, string> = {
  run: "run", "run-indoor": "run", cycle: "ride", "cycle-indoor": "ride",
  "swim-pool": "swim", "swim-open-water": "swim", walk: "walk", "rowing-machine": "row",
  elliptical: "elliptical", "stair-climber": "stairs",
};

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};
const round = (n: number, places = 0) => Math.round(n * 10 ** places) / 10 ** places;

/** The cardio item for an activity, in the app's own units (miles and feet; yards for swimming). */
export function itemFor(a: StravaActivity, exerciseId: string): WorkoutItem {
  const item: WorkoutItem = { exerciseId };
  const fam = FAMILY[exerciseId];
  const seconds = num(a.moving_time) ?? num(a.elapsed_time);
  if (seconds) item.minutes = Math.min(600, round(seconds / 60, 1));
  const metres = num(a.distance);
  if (metres && (fam === "run" || fam === "ride")) {
    item.distance = round(metres / 1609.344, 2);
    item.unit = "mi";
    const climb = num(a.total_elevation_gain);
    if (climb && exerciseId !== "run-indoor" && exerciseId !== "cycle-indoor") item.elevation = round(climb * 3.28084);
  } else if (metres && fam === "swim") {
    item.distance = round(metres / 0.9144);
    item.unit = "yd";
  }
  const hrAvg = num(a.average_heartrate);
  const hrMax = num(a.max_heartrate);
  if (hrAvg && hrAvg <= 250) item.hrAvg = round(hrAvg);
  if (hrMax && hrMax <= 250) item.hrMax = round(hrMax);
  const zones = zoneSeconds(a.heart_rate_zone_seconds);
  if (zones) item.hrZones = zones;
  const watts = num(a.average_watts);
  if (watts && (fam === "run" || fam === "ride" || fam === "row")) item.powerAvg = round(watts);
  if (fam === "ride") {
    const max = num(a.max_watts);
    const np = num(a.weighted_average_watts);
    if (max) item.powerMax = round(max);
    if (np) item.powerNorm = round(np);
  }
  const cad = num(a.average_cadence);
  if (cad) {
    if (fam === "run" || fam === "walk" || fam === "ride") item.cadence = round(cad);
    else if (fam === "row") item.strokeRate = round(cad);
  }
  // A ride's kilojoules (work done) is close to the kcal burned, at about 25% efficiency.
  const calories = num(a.calories) ?? num(a.kilojoules);
  if (calories && calories <= 10000) item.calories = round(calories);
  return item;
}

/** Seconds in each of 5 heart rate zones, or undefined unless it's 5 sensible numbers. */
function zoneSeconds(v: unknown): number[] | undefined {
  if (!Array.isArray(v) || v.length !== 5) return undefined;
  const secs = v.map((x) => (x === null || x === "" ? NaN : Number(x)));
  if (secs.some((x) => !Number.isFinite(x) || x < 0)) return undefined;
  const total = secs.reduce((n, x) => n + x, 0);
  if (total <= 0 || total > 86400) return undefined;
  return secs.map((x) => Math.round(x));
}

const dayOf = (a: StravaActivity) => String(a.start_date_local ?? a.start_date ?? "").slice(0, 10);
const logName = (s: unknown) => {
  const suffix = " · Strava";
  const base = String(s ?? "").trim().replace(/\s+/g, " ") || "Strava workout";
  return (base.length + suffix.length > 60 ? base.slice(0, 60 - suffix.length).trim() : base) + suffix;
};

const isRemoved = (mode: string) => mode.toUpperCase().startsWith("REMOVED ");

/** A log's items_json cell. `rest` keeps the other parts of a newer cell (open, startedAt) as they were. */
function readLogCell(s: string): { items: WorkoutItem[]; minutes?: number; rest?: Record<string, unknown> } {
  try {
    const v = JSON.parse(s);
    if (Array.isArray(v)) return { items: v };
    if (v && typeof v === "object" && Array.isArray(v.items)) {
      const { items, minutes, ...rest } = v;
      return { items, minutes, rest };
    }
  } catch {}
  return { items: [] };
}
const logCell = (items: WorkoutItem[], minutes?: number, rest: Record<string, unknown> = {}) =>
  JSON.stringify(minutes || Object.keys(rest).length ? { items, ...(minutes ? { minutes } : {}), ...rest } : items);

/** About the same workout: same kind, and time within 25% (at least 5 min) or distance within 10%. */
function sameWorkout(typed: WorkoutItem, synced: WorkoutItem) {
  if (FAMILY[typed.exerciseId] !== FAMILY[synced.exerciseId]) return false;
  const tm = num(typed.minutes);
  const sm = num(synced.minutes);
  if (tm && sm && Math.abs(tm - sm) <= Math.max(5, sm * 0.25)) return true;
  const td = num(typed.distance);
  const sd = num(synced.distance);
  if (td && sd && typed.unit === synced.unit && Math.abs(td - sd) <= sd * 0.1) return true;
  // Nothing typed to compare (no time or distance): one entry of the same kind that day is the same workout.
  return !tm && !td;
}

const FILL_KEYS = ["minutes", "distance", "elevation", "hrAvg", "hrMax", "powerAvg", "powerMax", "powerNorm", "cadence", "calories", "strokeRate", "hrZones"] as const;

export type Write = { action: "upsert"; tab: "workout_logs" | "checkins"; keyColumns: number[]; values: string[] };
export type ImportResult = { added: string[]; filled: string[]; already: string[]; skipped: string[]; writes: Write[] };

/**
 * Works out the writes, without making them. logRows and categoryRows are the Sheet's rows as cell
 * arrays, in its column order (see SCHEMA in store/sheets.ts).
 */
export function planStravaImport(opts: {
  activities: StravaActivity[];
  logRows: string[][];
  categoryRows: string[][];
  userId: string;
  now?: string;
}): ImportResult {
  const { activities, userId } = opts;
  const now = opts.now ?? new Date().toISOString();
  const mine = opts.logRows.filter((c) => String(c[1]).toLowerCase() === userId);
  const ids = new Set(mine.map((c) => String(c[0])));
  const workoutCat = opts.categoryRows.find(
    (c) =>
      String(c[1]).toLowerCase() === userId &&
      String(c[2]).trim().toLowerCase() === "workout" &&
      !["TRUE", "WATCH", "UNWATCH"].includes(String(c[4] ?? "").trim().toUpperCase()),
  );
  const result: ImportResult = { added: [], filled: [], already: [], skipped: [], writes: [] };
  const ticked = new Set<string>();
  // Typed logs as they'll be after this run's fills, so two activities don't fill the same entry.
  const typedRows = new Map(
    mine.filter((c) => !isRemoved(String(c[4])) && !String(c[0]).startsWith("strava-")).map((c) => [String(c[0]), c.map(String)]),
  );
  const claimed = new Set<string>();

  for (const raw of activities) {
    const a = flatten(raw);
    const date = dayOf(a);
    const label = `${String(a.name ?? "Activity")} (${date || "no date"})`;
    if (!a.id || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      result.skipped.push(`${label}: no id or date`);
      continue;
    }
    const id = `strava-${String(a.id)}`;
    if (ids.has(id)) {
      // Already synced. The one thing added later is time in heart rate zones, when that entry has none yet
      // (an entry removed in the app stays as it is).
      const zones = zoneSeconds(a.heart_rate_zone_seconds);
      const cells = mine.find((c) => String(c[0]) === id)?.map(String);
      const parsed = cells && !isRemoved(cells[4]) ? readLogCell(cells[5]) : null;
      if (zones && cells && parsed && parsed.items.length === 1 && !parsed.items[0].hrZones) {
        parsed.items[0] = { ...parsed.items[0], hrZones: zones };
        cells[5] = logCell(parsed.items, parsed.minutes, parsed.rest);
        cells[7] = now;
        result.writes.push({ action: "upsert", tab: "workout_logs", keyColumns: [0, 1], values: cells });
        result.filled.push(`${label}: added heart rate zones`);
      } else result.already.push(label);
      continue;
    }
    const exerciseId = exerciseFor(a);
    if (!exerciseId) {
      result.skipped.push(`${label}: ${String(a.sport_type ?? a.type ?? "unknown type")} has no matching exercise`);
      continue;
    }
    const item = itemFor(a, exerciseId);

    let match: { rowId: string; cells: string[]; parsed: ReturnType<typeof readLogCell>; idx: number } | null = null;
    for (const [rowId, cells] of typedRows) {
      if (cells[2] !== date) continue;
      const parsed = readLogCell(cells[5]);
      const idx = parsed.items.findIndex((it, i) => !claimed.has(`${rowId}:${i}`) && sameWorkout(it, item));
      if (idx >= 0) {
        match = { rowId, cells, parsed, idx };
        break;
      }
    }
    if (match) {
      const { rowId, cells, parsed, idx } = match;
      claimed.add(`${rowId}:${idx}`);
      const typed: WorkoutItem = { ...parsed.items[idx] };
      const added: string[] = [];
      for (const k of FILL_KEYS) {
        if (typed[k] !== undefined || item[k] === undefined) continue;
        // A typed distance in other units stays as typed; Strava's isn't mixed in.
        if ((k === "distance" || k === "elevation") && typed.unit && typed.unit !== item.unit) continue;
        (typed as Record<string, unknown>)[k] = item[k];
        if (k === "distance") typed.unit = item.unit;
        added.push(k);
      }
      if (added.length) {
        parsed.items[idx] = typed;
        cells[5] = logCell(parsed.items, parsed.minutes, parsed.rest);
        cells[7] = now;
        result.writes.push({ action: "upsert", tab: "workout_logs", keyColumns: [0, 1], values: [...cells] });
        result.filled.push(`${label}: added ${added.join(", ")} to "${cells[3]}"`);
      } else {
        result.already.push(`${label}: already typed as "${cells[3]}"`);
      }
      continue;
    }

    const minutes = item.minutes ? Math.max(1, Math.round(item.minutes)) : undefined;
    const row = [id, userId, date, logName(a.name), "strava", logCell([item], minutes), now, now];
    result.writes.push({ action: "upsert", tab: "workout_logs", keyColumns: [0, 1], values: row });
    ids.add(id);
    result.added.push(label);
    if (workoutCat && !ticked.has(date)) {
      ticked.add(date);
      result.writes.push({
        action: "upsert",
        tab: "checkins",
        keyColumns: [0, 1, 2],
        values: [userId, date, String(workoutCat[0]), "TRUE", now, now],
      });
    }
  }
  if (!workoutCat && result.added.length) result.skipped.push("No Workout item found, so no days were ticked");
  return result;
}

/** Reads the activities from pasted text: a list, or an object with an "activities" list. */
export function readActivities(text: string): StravaActivity[] {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    throw new Error("That isn't valid JSON.");
  }
  const list = Array.isArray(v) ? v : (v as { activities?: unknown })?.activities;
  if (!Array.isArray(list) || !list.length) throw new Error("No activities found. Paste a list of Strava activities.");
  if (list.length > 200) throw new Error("Paste at most 200 activities at a time.");
  return list.filter((a): a is StravaActivity => !!a && typeof a === "object");
}
