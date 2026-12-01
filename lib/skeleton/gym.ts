// Keyframed moves for the gym-equipment exercises: barbell, cable machine, machines and pull-up bar.
// Same conventions as motions.ts: metres, +y up, the figure faces +z and its left side is +x.
import type { Box, Gear, Motion, Pose, V3 } from "./rig";

const STAND = 0.93;
const SUPINE = -90;
const R = (v: V3): V3 => [-v[0], v[1], v[2]];
const hands = (v: V3): Pick<Pose, "hL" | "hR"> => ({ hL: { c: v }, hR: { c: R(v) } });
const handsW = (v: V3): Pick<Pose, "hL" | "hR"> => ({ hL: v, hR: R(v) });
const elbows = (v: V3): Pick<Pose, "eL" | "eR"> => ({ eL: v, eR: R(v) });
const knees = (v: V3): Pick<Pose, "kL" | "kR"> => ({ kL: v, kR: R(v) });
const feetW = (v: V3): Pick<Pose, "fL" | "fR"> => ({ fL: v, fR: R(v) });
/** A gear line and its mirror on the right. */
const pair = (a: V3, b: V3, w?: number): Gear[] => [
  { a, b, w },
  { a: R(a), b: R(b), w },
];

/** An Olympic-style bar, a little short so the figure stays large on a phone. */
const BARBELL = { half: 0.72, plates: true };

// ---------- barbell ----------
const backSquat: Motion = {
  view: 40,
  bar: BARBELL,
  keys: [
    {
      pose: { pel: [0, STAND, 0], ...feetW([0.17, 0.08, 0]), ...hands([0.3, 0.02, -0.07]), ...elbows([0.5, -1, -0.5]) },
      hold: 0.5,
      move: 1.3,
    },
    {
      pose: {
        pel: [0, 0.52, -0.3],
        pr: [35],
        cr: [32],
        head: -15,
        ...feetW([0.17, 0.08, 0]),
        ...knees([0.4, 0, 1]),
        ...hands([0.3, 0.02, -0.07]),
        ...elbows([0.5, -1, -0.5]),
      },
      hold: 0.25,
      move: 1.0,
    },
  ],
};

const deadlift: Motion = {
  view: 75,
  bar: BARBELL,
  keys: [
    {
      pose: {
        pel: [0, 0.66, -0.26],
        pr: [62],
        head: -30,
        ...feetW([0.13, 0.08, 0]),
        ...knees([0.25, 0, 1]),
        ...handsW([0.24, 0.235, 0.06]),
        ...elbows([0.2, 0, -1]),
      },
      hold: 0.4,
      move: 1.4,
    },
    {
      pose: { pel: [0, STAND, 0], ...feetW([0.13, 0.08, 0]), ...handsW([0.24, 0.72, 0.1]), ...elbows([0.2, 0, -1]) },
      hold: 0.4,
      move: 1.3,
    },
  ],
};

// Lying on a flat bench: hips over its end, feet flat on the floor.
const BENCH_Y = 0.43;
const benchPel: V3 = [0, BENCH_Y + 0.09, 0];
const bench: Box = [0, BENCH_Y / 2, -0.32, 0.3, BENCH_Y, 1.2];
const benchLegs = { ...feetW([0.24, 0.08, 0.42]), ...knees([0.4, 0.3, 1]) };
const benchPress: Motion = {
  view: 50,
  bar: BARBELL,
  box: bench,
  foot: [0, 0, 1],
  keys: [
    {
      pose: { pel: benchPel, pr: [SUPINE], ...benchLegs, ...handsW([0.3, BENCH_Y + 0.66, -0.42]), ...elbows([0.8, -0.6, -0.2]) },
      hold: 0.3,
      move: 1.4,
    },
    {
      pose: { pel: benchPel, pr: [SUPINE], ...benchLegs, ...handsW([0.32, BENCH_Y + 0.3, -0.3]), ...elbows([0.8, -0.6, -0.2]) },
      hold: 0.3,
      move: 1.0,
    },
  ],
};

const hinge = { pel: [0, 0.86, -0.13] as V3, pr: [65] as [number], head: -25, ...feetW([0.13, 0.08, 0]) };
const barbellRow: Motion = {
  view: 65,
  bar: BARBELL,
  keys: [
    { pose: { ...hinge, ...handsW([0.24, 0.48, 0.4]), ...elbows([0.3, -0.2, -1]) }, hold: 0.3, move: 1.0 },
    { pose: { ...hinge, ...handsW([0.26, 0.82, 0.2]), ...elbows([0.4, -0.3, -1]) }, hold: 0.3, move: 1.3 },
  ],
};

const overheadPress: Motion = {
  view: 35,
  bar: BARBELL,
  keys: [
    { pose: { pel: [0, STAND, 0], ...hands([0.26, 0.03, 0.17]), ...elbows([0.4, -1, 0.5]) }, hold: 0.3, move: 1.0 },
    { pose: { pel: [0, STAND, 0], head: 5, ...hands([0.27, 0.58, 0.02]), ...elbows([1, -0.2, 0]) }, hold: 0.3, move: 1.3 },
  ],
};

const barbellCurl: Motion = {
  view: 30,
  bar: BARBELL,
  keys: [
    { pose: { pel: [0, STAND, 0], ...hands([0.22, -0.56, 0.1]), ...elbows([0, -1, -0.3]) }, hold: 0.2, move: 1.0 },
    { pose: { pel: [0, STAND, 0], ...hands([0.22, -0.12, 0.24]), ...elbows([0, -1, -0.3]) }, hold: 0.3, move: 1.3 },
  ],
};

// ---------- cable machine ----------
/** A cable tower behind z, with its pulley at the given point. */
const tower = (z: number, pulley: V3): Gear[] => [
  { a: [0, 0, z], b: [0, pulley[1] + 0.08, z] },
  { a: [0, pulley[1] + 0.08, z], b: [pulley[0], pulley[1] + 0.08, pulley[2]] },
  { a: [0, 0.04, z - 0.25], b: [0, 0.04, z + 0.25] },
];

// Seated upright, hips at the back of a padded seat, thighs under a pad.
const SEAT_Y = 0.45;
const seatPel: V3 = [0, SEAT_Y + 0.09, 0];
const seatLegs = { ...feetW([0.15, 0.08, 0.42]), ...knees([0.3, 0, 1]) };
const pulldownPulley: V3 = [0, 2.1, 0.15];
const latPulldown: Motion = {
  view: 40,
  bar: { half: 0.52 },
  box: [0, SEAT_Y / 2, 0.02, 0.42, SEAT_Y, 0.42],
  gear: [
    ...tower(-0.42, pulldownPulley),
    { a: [0.24, 0.74, 0.3], b: [-0.24, 0.74, 0.3], w: 0.09 },
    { a: [0, 0.74, 0.3], b: [0, 0.5, 0.3] },
    { a: "hands", b: pulldownPulley, kind: "cable" },
  ],
  keys: [
    { pose: { pel: seatPel, cr: [-10], ...seatLegs, ...hands([0.46, 0.55, 0.12]), ...elbows([1, 0.2, 0]) }, hold: 0.3, move: 1.1 },
    { pose: { pel: seatPel, cr: [-16], head: 8, ...seatLegs, ...hands([0.3, 0.03, 0.2]), ...elbows([0.6, -1, -0.4]) }, hold: 0.3, move: 1.3 },
  ],
};

// Long low bench, feet braced on a plate, pulling from a low pulley in front.
const ROW_Y = 0.32;
const rowPel: V3 = [0, ROW_Y + 0.09, 0];
const rowLegs = { ...feetW([0.13, ROW_Y + 0.06, 0.82]), ...knees([0.15, 0.4, 1]) };
const rowPulley: V3 = [0, 0.45, 1.12];
const seatedRow: Motion = {
  view: 80,
  bar: { half: 0.1 },
  box: [0, ROW_Y / 2, 0.1, 0.32, ROW_Y, 1.1],
  gear: [
    { a: [0.2, ROW_Y + 0.08, 0.92], b: [-0.2, ROW_Y + 0.08, 0.92], w: 0.16 },
    { a: [0, 0, 0.95], b: [0, ROW_Y, 0.95] },
    { a: [0, 0, 1.2], b: [0, 0.6, 1.2] },
    { a: [0, 0.45, 1.2], b: rowPulley },
    { a: "hands", b: rowPulley, kind: "cable" },
  ],
  keys: [
    { pose: { pel: rowPel, pr: [10], cr: [22], head: -5, ...rowLegs, ...handsW([0.05, 0.62, 0.78]) }, hold: 0.2, move: 1.0 },
    {
      pose: { pel: rowPel, pr: [-2], cr: [-6], ...rowLegs, ...handsW([0.06, 0.66, 0.2]), ...elbows([0.2, -0.4, -1]) },
      hold: 0.4,
      move: 1.3,
    },
  ],
};

const flyPulley = (s: 1 | -1): V3 => [0.72 * s, 1.85, -0.25];
const cableFly: Motion = {
  view: 20,
  gear: [
    ...pair([0.78, 0, -0.3], [0.78, 1.95, -0.3]),
    ...pair([0.78, 1.95, -0.3], flyPulley(1)),
    { a: "handL", b: flyPulley(1), kind: "cable" },
    { a: "handR", b: flyPulley(-1), kind: "cable" },
  ],
  keys: [
    {
      pose: { pel: [0, STAND, 0.05], pr: [10], cr: [14], ...feetW([0.15, 0.08, 0.05]), ...hands([0.62, 0.12, 0.12]), ...elbows([0.3, -0.6, -1]) },
      hold: 0.2,
      move: 1.1,
    },
    {
      pose: { pel: [0, STAND, 0.05], pr: [10], cr: [14], ...feetW([0.15, 0.08, 0.05]), ...hands([0.07, -0.18, 0.5]), ...elbows([0.8, -0.4, -0.2]) },
      hold: 0.4,
      move: 1.3,
    },
  ],
};

const pushdownPulley: V3 = [0, 1.85, 0.36];
const tricepsPushdown: Motion = {
  view: 70,
  bar: { half: 0.16 },
  gear: [...tower(0.52, pushdownPulley), { a: "hands", b: pushdownPulley, kind: "cable" }],
  keys: [
    { pose: { pel: [0, STAND, 0], pr: [8], cr: [10], ...hands([0.11, -0.32, 0.3]), ...elbows([0.3, -0.4, -1]) }, hold: 0.2, move: 1.0 },
    { pose: { pel: [0, STAND, 0], pr: [8], cr: [10], ...hands([0.11, -0.62, 0.18]), ...elbows([0.3, -0.4, -1]) }, hold: 0.4, move: 1.2 },
  ],
};

// ---------- machines ----------
// Leg press: reclined seat, feet on a sled that runs up a 45 degree track.
const LP_UP: V3 = [0, Math.SQRT1_2, Math.SQRT1_2];
const lpPel: V3 = [0, 0.44, 0];
const lpFoot = (d: number): V3 => [0.15, lpPel[1] + LP_UP[1] * d, LP_UP[2] * d];
/** One edge of the sled plate, just under the sole, square to the track. */
const plateEdge = (a: "toeL" | "toeR", s: 1 | -1, b: 1 | -1): [typeof a, V3] => [a, [0.1 * s, 0.03 + 0.17 * Math.SQRT1_2 * b, 0.03 - 0.17 * Math.SQRT1_2 * b]];
const legPress: Motion = {
  view: 80,
  box: [0, 0.17, -0.05, 0.42, 0.34, 0.42],
  gear: [
    { a: [0, 0.38, -0.18], b: [0, 0.86, -0.66], w: 0.12 },
    ...pair([0.3, 0.6, 0.2], [0.3, 1.25, 0.85]),
    ...pair([0.3, 0, 0.85], [0.3, 1.25, 0.85]),
    { a: plateEdge("toeL", 1, 1), b: plateEdge("toeL", 1, -1) },
    { a: plateEdge("toeR", -1, 1), b: plateEdge("toeR", -1, -1) },
    { a: plateEdge("toeL", 1, 1), b: plateEdge("toeR", -1, 1) },
    { a: plateEdge("toeL", 1, -1), b: plateEdge("toeR", -1, -1) },
  ],
  foot: LP_UP,
  keys: [
    {
      pose: { pel: lpPel, pr: [-38], cr: [-42], head: 15, ...feetW(lpFoot(0.47)), ...knees([0.35, 0.6, 1]), ...handsW([0.26, 0.38, -0.02]) },
      hold: 0.3,
      move: 1.3,
    },
    {
      pose: { pel: lpPel, pr: [-38], cr: [-42], head: 15, ...feetW(lpFoot(0.8)), ...knees([0.35, 0.6, 1]), ...handsW([0.26, 0.38, -0.02]) },
      hold: 0.3,
      move: 1.1,
    },
  ],
};

// Leg extension and seated leg curl: upright seat, a pad on the lower shins on a lever from the knee.
const legMachine = (padSide: 1 | -1): Gear[] => [
  { a: ["ankleL", [0.06, 0, 0.07 * padSide]], b: ["ankleR", [-0.06, 0, 0.07 * padSide]], w: 0.09 },
  { a: [0.3, SEAT_Y + 0.08, 0.44], b: ["ankleL", [0.2, 0, 0.07 * padSide]] },
  { a: [0.3, 0, 0.1], b: [0.3, SEAT_Y + 0.08, 0.44] },
];
const legSeat: Box[] = [
  [0, SEAT_Y / 2, 0.02, 0.44, SEAT_Y, 0.46],
  [0, SEAT_Y + 0.38, -0.27, 0.44, 0.62, 0.1],
];
const legSeatPose = { pel: seatPel, cr: [-6] as [number], ...handsW([0.26, SEAT_Y + 0.06, 0.06]), ...elbows([0.4, 0, -1]) };
const bentFoot: V3 = [0.13, 0.13, 0.48];
const straightFoot: V3 = [0.13, SEAT_Y + 0.05, 0.85];
const legExtension: Motion = {
  view: 75,
  box: legSeat,
  gear: legMachine(1),
  keys: [
    { pose: { ...legSeatPose, ...feetW(bentFoot), ...knees([0.1, 0, 1]) }, hold: 0.3, move: 1.1 },
    { pose: { ...legSeatPose, ...feetW(straightFoot), ...knees([0.1, 0.4, 1]) }, hold: 0.4, move: 1.3 },
  ],
};

const legCurl: Motion = {
  view: 75,
  box: legSeat,
  gear: [...legMachine(-1), { a: [0.24, SEAT_Y + 0.27, 0.28], b: [-0.24, SEAT_Y + 0.27, 0.28], w: 0.09 }],
  keys: [
    { pose: { ...legSeatPose, ...feetW(straightFoot), ...knees([0.1, 0.4, 1]) }, hold: 0.3, move: 1.1 },
    { pose: { ...legSeatPose, ...feetW([0.13, 0.17, 0.3]), ...knees([0.1, 0, 1]) }, hold: 0.4, move: 1.3 },
  ],
};

// ---------- pull-up bar ----------
const BAR_Y = 2.2;
// Pull-up: palms away over the bar, hands wider than the shoulders.
const pullUp: Motion = {
  view: 30,
  grip: "over",
  gripLabel: "Overhand grip, palms away, wider than shoulders",
  gear: [
    ...pair([0.62, 0, -0.08], [0.62, BAR_Y + 0.05, -0.08]),
    ...pair([0.62, BAR_Y + 0.05, -0.08], [0.62, BAR_Y, 0]),
    { a: [0.66, BAR_Y, 0], b: [-0.66, BAR_Y, 0], w: 0.035, kind: "metal" },
  ],
  keys: [
    {
      pose: { pel: [0, 1.08, -0.04], pr: [-4], ...handsW([0.42, BAR_Y - 0.04, 0]), ...elbows([1, -0.2, 0]), ...feetW([0.1, 0.36, -0.2]), ...knees([0.1, 0, 1]) },
      hold: 0.3,
      move: 1.3,
    },
    {
      pose: { pel: [0, 1.5, -0.06], pr: [-6], head: -10, ...handsW([0.42, BAR_Y - 0.04, 0]), ...elbows([1, -1, -0.2]), ...feetW([0.1, 0.78, -0.22]), ...knees([0.1, 0, 1]) },
      hold: 0.3,
      move: 1.2,
    },
  ],
};

export const GYM_MOTIONS: Record<string, Motion> = {
  "barbell-back-squat": backSquat,
  "barbell-deadlift": deadlift,
  "barbell-bench-press": benchPress,
  "barbell-row": { ...barbellRow, grip: "over" },
  "barbell-overhead-press": overheadPress,
  "barbell-curl": barbellCurl,
  "lat-pulldown": { ...latPulldown, grip: "over" },
  "cable-seated-row": seatedRow,
  "cable-fly": cableFly,
  "triceps-pushdown": { ...tricepsPushdown, grip: "over" },
  "leg-press": legPress,
  "leg-extension": legExtension,
  "leg-curl": legCurl,
  "pull-up": pullUp,
};
