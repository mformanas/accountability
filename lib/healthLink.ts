// Joining a workout typed in the app with the Apple Health workout recorded at the same time.
//
// Manas (Dec 28): logs his sets and machines in the app while his watch records calories and heart rate.
// The app joins the two by time, by a fixed rule (no AI), and he can link or unlink them by hand.
//
// The rule, worked out every time the logs load (nothing about an automatic match is saved):
//   - A typed workout's time: from when it was started (or, without a start, its total time back from when
//     it was logged) to when it ended. A workout logged for another day has no usable time.
//   - A Health workout pairs with a typed workout on the same date when the two overlap or are at most
//     MATCH_WINDOW_MIN minutes apart, and they're the same kind: a strength session with strength moves,
//     a run with a run, yoga with yoga, HIIT with HIIT. Closest in time wins; each Health workout joins one
//     typed workout at most (a typed workout can take several, like a strength session and a treadmill run).
//   - A typed workout with no usable time pairs with one Health workout of each kind on its date.
//   - Saved by hand, in the typed log's items_json: healthLinks (Health workout ids linked by hand) always win;
//     healthOff (ids unlinked by hand) are never paired with that log again.
// A paired Health workout's own log ("health-<id>") is hidden from the list, so it counts once.

import { healthTypeName, HEALTH_WORKOUT_COLUMNS, itemForHealth } from "./healthImport";
import { toISO } from "./dates";
import { getExercise, type LinkedHealth, type WorkoutItem, type WorkoutLog } from "./workouts";

export const MATCH_WINDOW_MIN = 60;
const MIN = 60_000;
/** A typed workout with no total time is taken to have lasted at most this long after it started. */
const OPEN_END_MIN = 240;

export const isHealthLog = (l: { id: string }) => l.id.startsWith("health-");

type Col = (typeof HEALTH_WORKOUT_COLUMNS)[number];
const col = (row: string[], name: Col) => String(row[HEALTH_WORKOUT_COLUMNS.indexOf(name)] ?? "").trim();
const ms = (s?: string) => {
  const t = s ? Date.parse(s) : NaN;
  return Number.isFinite(t) ? t : undefined;
};

/** One Apple Health workout, ready to pair. */
export type HealthRecord = {
  healthId: string;
  date: string;
  start?: string;
  end?: string;
  name: string;
  kind: string;
  item: WorkoutItem;
};

const SESSION_KIND: Record<string, string> = {
  "strength-session": "strength",
  "hiit-session": "hiit",
  "yoga-session": "yoga",
  "other-workout": "other",
};
const FAMILY: Record<string, string> = {
  run: "run", "run-indoor": "run", cycle: "ride", "cycle-indoor": "ride",
  "swim-pool": "swim", "swim-open-water": "swim", walk: "walk", "rowing-machine": "row",
  elliptical: "elliptical", "stair-climber": "stairs", "jump-rope": "jump-rope",
};

/** What an exercise counts as when pairing: strength, yoga, hiit, other, or a cardio family (run, ride, swim…). */
export function kindOf(exerciseId: string): string {
  if (SESSION_KIND[exerciseId]) return SESSION_KIND[exerciseId];
  if (FAMILY[exerciseId]) return FAMILY[exerciseId];
  const ex = getExercise(exerciseId);
  // A move missing from the library counts as strength.
  if (!ex) return "strength";
  if (ex.measure === "cardio") return ex.sport ?? "cardio";
  if (ex.group === "Yoga") return "yoga";
  if (ex.group === "HIIT") return "hiit";
  return "strength";
}

/** This person's Health workouts from health_workouts rows (cell arrays in the tab's column order). */
export function healthRecords(rows: string[][], userId: string): HealthRecord[] {
  const out: HealthRecord[] = [];
  for (const r of rows) {
    if (String(r[0]).toLowerCase() !== userId) continue;
    const healthId = col(r, "workout_id");
    const date = col(r, "date").slice(0, 10);
    if (!healthId || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    const { item, type } = itemForHealth(r);
    out.push({
      healthId,
      date,
      start: col(r, "start") || undefined,
      end: col(r, "end") || undefined,
      name: healthTypeName(type),
      kind: kindOf(item.exerciseId),
      item,
    });
  }
  return out;
}

/** A typed workout's time span in ms, or undefined when it was logged for another day (its time is unknown). */
export function typedSpan(log: WorkoutLog, updatedAt: string | undefined, now: number): [number, number] | undefined {
  const created = ms(log.createdAt);
  const started = ms(log.startedAt);
  const updated = ms(updatedAt);
  const anchor = started ?? created;
  if (anchor === undefined || toISO(new Date(anchor)) !== log.date) return undefined;
  const minutes = log.minutes ?? 0;
  let start: number;
  let end: number;
  if (started !== undefined) {
    start = started;
    if (log.open) end = Math.min(now, start + OPEN_END_MIN * MIN);
    else if (minutes) end = start + minutes * MIN;
    else end = updated !== undefined ? Math.min(updated, start + OPEN_END_MIN * MIN) : start;
  } else {
    // Logged in one go, usually right after: the total time runs back from when it was logged.
    end = created!;
    start = minutes ? end - minutes * MIN : end;
    // Exercises outside a workout are added through the day, one at a time.
    if (log.loose && updated !== undefined) end = Math.min(Math.max(end, updated), start + OPEN_END_MIN * MIN);
  }
  return [start, Math.max(start, end)];
}

const gapBetween = (a: [number, number], b: [number, number]) => Math.max(0, a[0] - b[1], b[0] - a[1]);

export type LinkInput = { log: WorkoutLog; updatedAt?: string };
export type LinkResult = {
  /** The logs to show: typed logs with their Health workouts in `health`, paired Health logs left out. */
  logs: WorkoutLog[];
  /** Which typed log each paired Health workout is with. */
  owner: Map<string, string>;
};

export function linkHealth(input: LinkInput[], records: HealthRecord[], now = Date.now()): LinkResult {
  const byId = new Map(records.map((r) => [r.healthId, r]));
  const typed = input.filter(({ log }) => !isHealthLog(log));
  const owner = new Map<string, string>();
  const how = new Map<string, boolean>(); // healthId -> auto?

  // By hand first; when two logs claim one, the one saved last wins.
  const byUpdate = [...typed].sort((a, b) => (a.updatedAt ?? a.log.createdAt).localeCompare(b.updatedAt ?? b.log.createdAt));
  for (const { log } of byUpdate)
    for (const id of log.healthLinks ?? [])
      if (byId.has(id)) {
        owner.set(id, log.id);
        how.set(id, false);
      }

  // Then by time.
  type Pair = { rec: HealthRecord; logId: string; gap: number; diff: number; timeless: boolean };
  const pairs: Pair[] = [];
  for (const { log, updatedAt } of typed) {
    if (!log.items.length) continue;
    const kinds = new Set(log.items.map((i) => kindOf(i.exerciseId)));
    const off = new Set(log.healthOff ?? []);
    const span = typedSpan(log, updatedAt, now);
    for (const rec of records) {
      if (owner.has(rec.healthId) || off.has(rec.healthId) || rec.date !== log.date || !kinds.has(rec.kind)) continue;
      const hs = ms(rec.start);
      const he = ms(rec.end) ?? hs;
      if (span && hs !== undefined) {
        const gap = gapBetween(span, [hs, Math.max(hs, he!)]);
        if (gap > MATCH_WINDOW_MIN * MIN) continue;
        pairs.push({ rec, logId: log.id, gap, diff: Math.abs(hs - span[0]), timeless: false });
      } else {
        pairs.push({ rec, logId: log.id, gap: Number.MAX_SAFE_INTEGER, diff: 0, timeless: true });
      }
    }
  }
  pairs.sort((a, b) => a.gap - b.gap || a.diff - b.diff || a.rec.healthId.localeCompare(b.rec.healthId));
  const timelessTaken = new Set<string>(); // logId|kind
  for (const p of pairs) {
    if (owner.has(p.rec.healthId)) continue;
    if (p.timeless) {
      const k = `${p.logId}|${p.rec.kind}`;
      if (timelessTaken.has(k)) continue;
      timelessTaken.add(k);
    }
    owner.set(p.rec.healthId, p.logId);
    how.set(p.rec.healthId, true);
  }

  const linked = new Map<string, LinkedHealth[]>();
  for (const [hid, logId] of owner) {
    const rec = byId.get(hid)!;
    const list = linked.get(logId) ?? [];
    list.push({ healthId: hid, name: rec.name, start: rec.start, end: rec.end, item: rec.item, auto: how.get(hid)! });
    linked.set(logId, list);
  }
  const hidden = new Set([...owner.keys()].map((hid) => `health-${hid}`));
  const logs: WorkoutLog[] = [];
  for (const { log } of input) {
    if (hidden.has(log.id)) continue;
    const health = linked.get(log.id);
    if (health) logs.push({ ...log, health: health.sort((a, b) => (a.start ?? "").localeCompare(b.start ?? "")) });
    else {
      const { health: _drop, ...rest } = log;
      logs.push(rest);
    }
  }
  return { logs, owner };
}

/** Item fields a typed cardio item can take from its Health workout when it doesn't have them. */
const SKIP_FILL = new Set(["exerciseId", "setList", "style", "healthType", "source"]);

/**
 * Logs as the stats and home totals should count them: a typed cardio item takes the numbers it's missing
 * (distance, heart rate, calories, zones…) from its Health workout of the same kind; any other paired Health
 * workout comes in as an entry of its own; a log without a total time takes the Health time. Never saved.
 */
export function mergedForStats(logs: WorkoutLog[]): WorkoutLog[] {
  return logs.map((l) => {
    if (!l.health?.length) return l;
    const items = l.items.map((i) => ({ ...i }));
    const filled = new Set<number>();
    for (const h of l.health) {
      const kind = kindOf(h.item.exerciseId);
      const cardio = FAMILY[h.item.exerciseId] !== undefined;
      const at = cardio ? items.findIndex((i, k) => !filled.has(k) && kindOf(i.exerciseId) === kind) : -1;
      if (at >= 0) {
        filled.add(at);
        const target = items[at] as Record<string, unknown>;
        for (const [k, v] of Object.entries(h.item)) if (!SKIP_FILL.has(k) && target[k] === undefined && v !== undefined) target[k] = v;
        // A distance only counts with its own unit.
        if (h.item.distance !== undefined && target.distance === h.item.distance) target.unit = h.item.unit;
      } else {
        items.push({ ...h.item });
      }
    }
    let minutes = l.minutes;
    if (!minutes) {
      const starts = l.health.map((h) => ms(h.start)).filter((t): t is number => t !== undefined);
      const ends = l.health.map((h) => ms(h.end)).filter((t): t is number => t !== undefined);
      const span = starts.length && ends.length ? (Math.max(...ends) - Math.min(...starts)) / MIN : 0;
      const sum = l.health.reduce((n, h) => n + (h.item.minutes ?? 0), 0);
      const m = Math.round(span > 0 && span <= 600 ? span : sum);
      minutes = m > 0 ? m : undefined;
    }
    return { ...l, items, ...(minutes ? { minutes } : {}) };
  });
}

/**
 * The Apple Health workouts dated from..to, earliest first, each with the typed workout it is now with (if any) and
 * whether that is by time or by hand. For the panel that links them by hand (components/workout/HealthLinkPanel.tsx).
 */
export function choicesFrom(records: HealthRecord[], owner: Map<string, string>, logs: WorkoutLog[], from: string, to: string) {
  const byId = new Map(logs.map((l) => [l.id, l]));
  return records
    .filter((r) => r.date >= from && r.date <= to)
    .sort((a, b) => (a.date + (a.start ?? "")).localeCompare(b.date + (b.start ?? "")))
    .map((r) => {
      const with_ = byId.get(owner.get(r.healthId) ?? "");
      return { ...r, linkedTo: with_?.id, linkedToName: with_?.name, auto: with_?.health?.find((h) => h.healthId === r.healthId)?.auto };
    });
}
