// Starting numbers for drop sets and pyramids, so picking one fills in sensible sets to edit.
import { SetEntry, SetStyle, workingSets } from "./workouts";

/** Weight steps are in 5 lb, the smallest jump most dumbbells and plates allow. */
const STEP = 5;
/** Reps change by 2 a set in a pyramid: lighter sets get more, heavier sets fewer. */
const REP_STEP = 2;
/** A pyramid built from one set has this many sets. */
const PYRAMID_SETS = 3;
/** Straight sets and drop sets start with this many working sets. */
export const STRAIGHT_SETS = 3;

export type PyramidShape = "up" | "down" | "updown";
export const PYRAMID_SHAPES: { id: PyramidShape; label: string }[] = [
  { id: "updown", label: "Up and down" },
  { id: "up", label: "Up" },
  { id: "down", label: "Down" },
];

/** The pyramid picked when Pyramid is first chosen, or when a list doesn't show a shape. */
export const DEFAULT_PYRAMID: PyramidShape = "updown";

/** About 20% lighter, in whole 5 lb steps and at least one step. None left when that reaches 0. */
export function dropWeight(weight?: number): number | undefined {
  if (!weight) return undefined;
  const next = weight - Math.max(STEP, Math.round((weight * 0.2) / STEP) * STEP);
  return next > 0 ? next : undefined;
}

/** A drop after `from`: lighter, the same reps (or seconds), marked as a drop. */
export function dropAfter(from: SetEntry): SetEntry {
  // Effort starts blank: a drop is its own effort, usually to failure.
  const d: SetEntry = { ...from, drop: true };
  delete d.effort;
  const w = dropWeight(from.weight);
  if (w) d.weight = w;
  else delete d.weight;
  return d;
}

/**
 * Turns the sets into a drop set: two drops after the last working set, each about 20% lighter.
 * Sets that already have drops are left as they are.
 */
export function makeDropSet(list: SetEntry[], timed: boolean): SetEntry[] {
  if (list.some((s) => s.drop)) return list;
  const base = list.length ? list : [timed ? { seconds: 30 } : { reps: 10 }];
  const last = base[base.length - 1];
  const first = dropAfter(last);
  return [...base, first, dropAfter(first)];
}

/** Straight sets again: the drops come out. */
export const removeDrops = (list: SetEntry[]) => workingSets(list);

/**
 * A pyramid from the first set as typed. Up: each set 5 lb heavier and 2 reps fewer. Down: each set 5 lb
 * lighter and 2 reps more. Up and down: up, then back down the same steps. Keeps the number of sets
 * (at least three; five for up and down), and without a weight only the reps change.
 */
export function makePyramid(list: SetEntry[], shape: PyramidShape, timed: boolean): SetEntry[] {
  const working = workingSets(list);
  // Sets with a weight typed lead: a blank weight on another set shouldn't wipe the weights.
  const weighted = working.filter((s) => s.weight);
  const from = weighted.length > 0 ? weighted : working;
  // Up starts from the lightest set, down from the heaviest, so switching shapes keeps the same range.
  const pick = (better: (a: number, b: number) => boolean) =>
    from.reduce<SetEntry | undefined>((best, s) => (!best || better(s.weight ?? 0, best.weight ?? 0) ? s : best), undefined);
  const base = (shape === "down" ? pick((a, b) => a > b) : pick((a, b) => a < b)) ?? {};
  const amount = (timed ? base.seconds : base.reps) ?? (timed ? 30 : 10);
  const amountStep = timed ? 5 : REP_STEP;
  const at = (step: number): SetEntry => {
    const s: SetEntry = {};
    const a = Math.max(1, amount - step * amountStep);
    if (timed) s.seconds = a;
    else s.reps = a;
    if (base.weight) {
      const w = base.weight + step * STEP;
      if (w > 0) s.weight = w;
    }
    return s;
  };
  if (shape === "updown") {
    const peak = Math.max(2, Math.ceil((Math.max(working.length, 5) - 1) / 2));
    const steps = [...Array.from({ length: peak + 1 }, (_, i) => i), ...Array.from({ length: peak }, (_, i) => peak - 1 - i)];
    return steps.map(at);
  }
  const n = Math.max(PYRAMID_SETS, working.length);
  // Going down, the steps stop before the weight reaches 0.
  const maxDown = base.weight ? Math.floor((base.weight - 1) / STEP) : n - 1;
  const count = shape === "down" ? Math.max(1, Math.min(n, maxDown + 1)) : n;
  return Array.from({ length: count }, (_, i) => at(shape === "up" ? i : -i));
}

/** Which pyramid a set list looks like, so the right shape shows as picked. */
export function shapeOf(list: SetEntry[]): PyramidShape {
  const working = workingSets(list);
  // Heavier is harder; with one weight throughout (or none), fewer reps or seconds is harder.
  const weights = working.map((s) => s.weight ?? 0);
  const w = new Set(weights).size > 1 ? weights : working.map((s) => -((s.reps ?? s.seconds) ?? 0));
  if (w.length < 2 || new Set(w).size < 2) return DEFAULT_PYRAMID;
  const peak = w.indexOf(Math.max(...w));
  if (peak === 0 && w[w.length - 1] < w[0]) return "down";
  if (peak > 0 && peak < w.length - 1) return "updown";
  return "up";
}

/** The set a fresh list is built from: the first working set, without its effort. */
export function baseSet(list: SetEntry[], timed: boolean): SetEntry {
  const first = workingSets(list)[0];
  if (!first) return timed ? { seconds: 30 } : { reps: 10 };
  const { effort: _e, drop: _d, ...base } = first;
  return base;
}

/**
 * A set type's starting rows, built from one set: Straight is 3 sets, a drop set is 3 sets with 2 drops
 * after the last, and a pyramid is 5 sets up and down (3 for up or down).
 */
export function startingSets(style: SetStyle | "straight", shape: PyramidShape, base: SetEntry, timed: boolean): SetEntry[] {
  const straight = Array.from({ length: STRAIGHT_SETS }, () => ({ ...base }));
  if (style === "drop") return makeDropSet(straight, timed);
  if (style === "pyramid") return makePyramid([base], shape, timed);
  return straight;
}

/** True when two set lists hold the same numbers, set by set. */
export function sameSets(a: SetEntry[], b: SetEntry[]): boolean {
  if (a.length !== b.length) return false;
  const key = (s: SetEntry) => [s.reps ?? 0, s.seconds ?? 0, s.weight ?? 0, s.effort ?? 0, s.drop ? 1 : 0].join(",");
  return a.every((s, i) => key(s) === key(b[i]));
}
