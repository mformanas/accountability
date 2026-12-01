// Keyframed moves for the skeleton, one per exercise id in data/exercises.json.
// Coordinates: metres, +y up, the figure faces +z, its left side is +x. See rig.ts.
// Effort: the worked muscles warm up toward each key's `effort` (default 0 for the first key,
// 1 for the rest), `rest` keeps some effort all the time, and `side` limits it to one side.
import type { Motion, Pose, V3 } from "./rig";
import { GYM_MOTIONS } from "./gym";
import { LIBRARY_MOTIONS } from "./library";

const STAND = 0.93;
/** Mirror an [x, y, z] for the right side. */
const R = (v: V3): V3 => [-v[0], v[1], v[2]];
/** The same chest-frame point for both hands. */
const hands = (v: V3): Pick<Pose, "hL" | "hR"> => ({ hL: { c: v }, hR: { c: R(v) } });
const handsW = (v: V3): Pick<Pose, "hL" | "hR"> => ({ hL: v, hR: R(v) });
const elbows = (v: V3): Pick<Pose, "eL" | "eR"> => ({ eL: v, eR: R(v) });
const feetW = (v: V3): Pick<Pose, "fL" | "fR"> => ({ fL: v, fR: R(v) });
const toesW = (v: V3): Pick<Pose, "tL" | "tR"> => ({ tL: v, tR: R(v) });

// ---------- legs ----------
const squatBase = (extra: Partial<Pose>, bottomExtra: Partial<Pose>): Motion["keys"] => [
  { pose: { pel: [0, STAND, 0], ...feetW([0.16, 0.08, 0]), ...extra }, hold: 0.5, move: 1.3 },
  {
    pose: {
      pel: [0, 0.5, -0.28],
      pr: [35],
      cr: [28],
      head: -10,
      ...feetW([0.16, 0.08, 0]),
      kL: [0.35, 0, 1],
      kR: [-0.35, 0, 1],
      ...extra,
      ...bottomExtra,
    },
    hold: 0.25,
    move: 1.0,
  },
];

const gobletSquat: Motion = {
  view: 60,
  db: { at: "one", axis: { c: [0, 1, 0] } },
  keys: squatBase({ ...hands([0.06, -0.2, 0.22]), ...elbows([0.2, -1, 0.3]) }, {}),
};

const squat: Motion = {
  view: 60,
  keys: squatBase({ ...hands([0.21, -0.6, 0.08]) }, { ...hands([0.15, -0.08, 0.5]), ...elbows([0.3, -1, 0]) }),
};

const dumbbellSquat: Motion = {
  view: 50,
  db: { at: "both", grip: "n" },
  keys: squatBase({ ...hands([0.23, -0.52, 0.05]) }, { ...hands([0.24, -0.52, 0.1]) }),
};

const bandSquat: Motion = {
  view: 50,
  bands: [
    ["toeL", "handL"],
    ["toeR", "handR"],
  ],
  keys: squatBase({ ...hands([0.24, 0.0, 0.1]), ...elbows([0.3, -1, 0.2]) }, {}),
};

const rdlStand: Pose = { pel: [0, STAND, 0], ...handsW([0.13, 0.9, 0.12]), ...feetW([0.11, 0.08, 0]) };
const rdl: Motion = {
  view: 80,
  db: { at: "both", grip: "x" },
  keys: [
    { pose: rdlStand, hold: 0.4, move: 1.5 },
    {
      pose: { pel: [0, 0.84, -0.2], pr: [74], head: -25, ...handsW([0.12, 0.36, 0.32]), ...feetW([0.11, 0.08, 0]) },
      hold: 0.3,
      move: 1.2,
    },
  ],
};

const lungeKeys = (forward: boolean, withWeights: boolean): Motion["keys"] => {
  const armsUp = withWeights ? {} : { ...hands([0.21, -0.42, 0.03]), ...elbows([1, 0, -0.3]) };
  const stand: Pose = { pel: [0, STAND, 0], ...feetW([0.11, 0.08, 0]), ...armsUp };
  // Front foot plants near z=0.05 (reverse) or steps out to z=0.6 (forward).
  const shift = forward ? 0.55 : 0;
  const bottom = (side: 1 | -1): Pose => ({
    pel: [0, 0.52, -0.18 + shift],
    pr: [8],
    cr: [0],
    ...armsUp,
    [side > 0 ? "fL" : "fR"]: [0.11 * side, 0.08, 0.05 + shift],
    [side > 0 ? "fR" : "fL"]: [-0.11 * side, 0.2, -0.6 + shift],
    [side > 0 ? "tR" : "tL"]: [-0.11 * side, 0.01, -0.47 + shift],
    [side > 0 ? "kR" : "kL"]: [0, -0.4, 1],
  });
  return [
    { pose: stand, hold: 0.4, move: 1.1 },
    { pose: bottom(1), hold: 0.3, move: 1.0, effort: [1, 0.5] },
    { pose: stand, hold: 0.4, move: 1.1, effort: 0 },
    { pose: bottom(-1), hold: 0.3, move: 1.0, effort: [0.5, 1] },
  ];
};

const reverseLunge: Motion = { view: 80, db: { at: "both", grip: "n" }, keys: lungeKeys(false, true) };
const lunge: Motion = { view: 80, keys: lungeKeys(true, false) };

// Lying on the back: pelvis pitched -90, head toward -z, feet toward +z.
const SUPINE = -90;
const bridgeFeet = { ...feetW([0.13, 0.08, 0.42]) };
const gluteBridge: Motion = {
  view: 75,
  db: { at: "hips" },
  foot: [0, 0, 1],
  mat: [0, -0.15, 0.7, 1.9],
  keys: [
    {
      pose: {
        pel: [0, 0.09, 0],
        pr: [SUPINE],
        hL: { p: [0.14, 0.04, 0.15] },
        hR: { p: [-0.14, 0.04, 0.15] },
        ...elbows([1, 0, -0.6]),
        ...bridgeFeet,
      },
      hold: 0.4,
      move: 1.1,
    },
    {
      pose: {
        pel: [0, 0.4, 0.02],
        pr: [-122],
        hL: { p: [0.14, 0.04, 0.15] },
        hR: { p: [-0.14, 0.04, 0.15] },
        ...elbows([1, 0, -0.6]),
        ...bridgeFeet,
      },
      hold: 0.6,
      move: 1.2,
    },
  ],
};

const hipWalkPose = (x: number, lx: number, ly: number, rx: number, ry: number): Pose => ({
  pel: [x, 0.86, -0.05],
  pr: [14],
  cr: [10],
  ...hands([0.21, -0.42, 0.03]),
  ...elbows([1, 0, -0.3]),
  fL: [lx, ly, 0],
  fR: [rx, ry, 0],
});
const bandHipWalk: Motion = {
  view: 20,
  ankleBand: true,
  rest: 0.55,
  keys: [
    { pose: hipWalkPose(0, 0.17, 0.08, -0.17, 0.08), hold: 0.2, move: 0.45 },
    { pose: hipWalkPose(0.06, 0.29, 0.13, -0.17, 0.08), move: 0.45 },
    { pose: hipWalkPose(0.12, 0.41, 0.08, -0.17, 0.08), hold: 0.15, move: 0.45 },
    { pose: hipWalkPose(0.18, 0.41, 0.08, 0.0, 0.12), move: 0.45 },
    { pose: hipWalkPose(0.24, 0.41, 0.08, 0.07, 0.08), hold: 0.3, move: 0.45 },
    { pose: hipWalkPose(0.18, 0.41, 0.08, -0.05, 0.13), move: 0.45 },
    { pose: hipWalkPose(0.12, 0.41, 0.08, -0.17, 0.08), hold: 0.15, move: 0.45 },
    { pose: hipWalkPose(0.06, 0.29, 0.13, -0.17, 0.08), move: 0.45 },
  ],
};

const calfRaise: Motion = {
  view: 75,
  db: { at: "both", grip: "n" },
  keys: [
    { pose: { pel: [0, STAND, 0], ...feetW([0.11, 0.08, 0]), ...toesW([0.11, 0.01, 0.15]) }, hold: 0.3, move: 0.9 },
    { pose: { pel: [0, 1.02, 0.02], ...feetW([0.11, 0.17, 0.03]), ...toesW([0.11, 0.01, 0.15]) }, hold: 0.5, move: 1.2 },
  ],
};

const stepUp: Motion = {
  view: 75,
  box: [0, 0.15, 0.32, 0.6, 0.3, 0.42],
  keys: [
    { pose: { pel: [0, STAND, -0.1], ...feetW([0.11, 0.08, -0.1]), ...hands([0.21, -0.5, 0.04]) }, hold: 0.3, move: 0.8 },
    { pose: { pel: [0, 0.9, -0.12], pr: [10], fL: [0.11, 0.38, 0.28], fR: [-0.11, 0.08, -0.1] }, hold: 0.2, move: 1.1, effort: [0.6, 0.3] },
    { pose: { pel: [0, 1.24, 0.24], fL: [0.11, 0.38, 0.28], fR: [-0.11, 0.38, 0.28] }, hold: 0.4, move: 1.0, effort: [1, 0.5] },
    { pose: { pel: [0, 0.9, -0.12], pr: [10], fL: [0.11, 0.38, 0.28], fR: [-0.11, 0.08, -0.1] }, hold: 0.1, move: 0.8, effort: [0.6, 0.3] },
  ],
};

// ---------- push ----------
// Face down: pelvis pitch near +90, head toward +z.
const pushupKeys = (knees: boolean): Motion["keys"] => {
  const feet = knees
    ? { ...feetW([0.1, 0.13, -0.75]), ...toesW([0.1, 0.03, -0.88]), kL: [0.1, 0, 1] as V3, kR: [-0.1, 0, 1] as V3 }
    : { ...feetW([0.1, 0.15, -0.85]), ...toesW([0.1, 0.01, -0.78]) };
  const top: Pose = knees
    ? { pel: [0, 0.38, -0.2], pr: [55], cr: [58], ...handsW([0.25, 0.04, 0.47]), ...feet }
    : { pel: [0, 0.44, -0.03], pr: [71], ...handsW([0.25, 0.04, 0.52]), ...feet };
  const bottom: Pose = knees
    ? { pel: [0, 0.17, -0.11], pr: [80], cr: [82], ...handsW([0.25, 0.04, 0.47]), ...elbows([0.6, -0.7, -0.4]), ...feet }
    : { pel: [0, 0.2, 0.02], pr: [86], ...handsW([0.25, 0.04, 0.52]), ...elbows([0.6, -0.7, -0.4]), ...feet };
  return [
    { pose: { ...top, ...elbows([0.6, -0.7, -0.4]) }, hold: 0.3, move: 1.2 },
    { pose: bottom, hold: 0.2, move: 1.0 },
  ];
};
const pushup: Motion = { view: 70, mat: [0, -0.15, 0.7, 1.9], foot: [0, -1, 0], rest: 0.2, keys: pushupKeys(false) };
const modifiedPushup: Motion = { view: 70, mat: [0, -0.15, 0.7, 1.9], foot: [0, 0.2, -1], rest: 0.15, keys: pushupKeys(true) };

const pressFeet = { ...feetW([0.13, 0.08, 0.42]) };
const floorPress: Motion = {
  view: 50,
  db: { at: "both", grip: "x" },
  foot: [0, 0, 1],
  mat: [0, -0.15, 0.7, 1.9],
  keys: [
    { pose: { pel: [0, 0.09, 0], pr: [SUPINE], ...handsW([0.17, 0.66, -0.46]), ...elbows([0.7, -0.7, -0.3]), ...pressFeet }, hold: 0.3, move: 1.3 },
    { pose: { pel: [0, 0.09, 0], pr: [SUPINE], ...handsW([0.4, 0.33, -0.31]), ...elbows([0.7, -0.7, -0.3]), ...pressFeet }, hold: 0.4, move: 1.0 },
  ],
};

const chestPress: Motion = floorPress;

const shoulderPress: Motion = {
  view: 30,
  db: { at: "both", grip: "x" },
  keys: [
    { pose: { pel: [0, STAND, 0], ...hands([0.4, 0.02, 0.06]), ...elbows([1, -1, 0]) }, hold: 0.3, move: 1.0 },
    { pose: { pel: [0, STAND, 0], ...hands([0.22, 0.52, 0.03]), ...elbows([1, -0.3, 0]) }, hold: 0.3, move: 1.3 },
  ],
};

const lateralRaise: Motion = {
  view: 20,
  db: { at: "both", grip: "f" },
  keys: [
    { pose: { pel: [0, STAND, 0], ...hands([0.25, -0.57, 0.03]), ...elbows([0.5, 0, -1]) }, hold: 0.3, move: 1.1 },
    { pose: { pel: [0, STAND, 0], ...hands([0.72, -0.08, 0.05]), ...elbows([0, 0.6, -1]) }, hold: 0.3, move: 1.4 },
  ],
};

const tricepsExtension: Motion = {
  view: 70,
  db: { at: "one", axis: { c: [0, 1, 0] } },
  keys: [
    { pose: { pel: [0, STAND, 0], ...hands([0.05, 0.52, 0.04]), ...elbows([0.3, 1, 0.3]) }, hold: 0.3, move: 1.3 },
    { pose: { pel: [0, STAND, 0], ...hands([0.06, 0.06, -0.17]), ...elbows([0.3, 1, 0.3]) }, hold: 0.2, move: 1.0 },
  ],
};

// ---------- pull ----------
const rowHinge = { pel: [0, 0.86, -0.12] as V3, pr: [65] as [number], head: -25, ...feetW([0.13, 0.08, 0]) };
const bentOverRow: Motion = {
  view: 60,
  db: { at: "R", grip: "u" },
  side: "R",
  keys: [
    { pose: { ...rowHinge, hL: [0.14, 0.62, 0.06], hR: [-0.2, 0.52, 0.4], eR: [-0.3, -0.2, -1] }, hold: 0.3, move: 1.0 },
    { pose: { ...rowHinge, hL: [0.14, 0.62, 0.06], hR: [-0.24, 0.86, 0.18], eR: [-0.2, -0.3, -1] }, hold: 0.3, move: 1.3 },
  ],
};

const bandRow: Motion = {
  ...bentOverRow,
  db: undefined,
  side: undefined,
  bands: [
    ["toeL", "handL"],
    ["toeR", "handR"],
  ],
  keys: [
    { pose: { ...rowHinge, ...handsW([0.19, 0.5, 0.4]) }, hold: 0.3, move: 1.0 },
    { pose: { ...rowHinge, ...handsW([0.23, 0.86, 0.18]), ...elbows([0.3, -0.3, -1]) }, hold: 0.3, move: 1.3 },
  ],
};

const seatedLegs = { ...feetW([0.12, 0.08, 0.84]), kL: [0.1, 0, 0.3] as V3, kR: [-0.1, 0, 0.3] as V3 };
const bandSeatedRow: Motion = {
  view: 80,
  foot: [0, 1, 0.2],
  mat: [0, 0.3, 0.7, 1.6],
  bands: [
    ["toeL", "handL"],
    ["toeR", "handR"],
  ],
  keys: [
    { pose: { pel: [0, 0.1, 0], pr: [-8], cr: [8], ...seatedLegs, ...handsW([0.15, 0.48, 0.48]) }, hold: 0.2, move: 1.0 },
    {
      pose: { pel: [0, 0.1, 0], pr: [-10], cr: [-8], ...seatedLegs, ...handsW([0.21, 0.42, 0.02]), ...elbows([0.2, -0.4, -1]) },
      hold: 0.4,
      move: 1.3,
    },
  ],
};

const flyHinge = { pel: [0, 0.86, -0.14] as V3, pr: [70] as [number], head: -25, ...feetW([0.12, 0.08, 0]) };
const reverseFly: Motion = {
  view: 25,
  db: { at: "both", grip: "u" },
  keys: [
    { pose: { ...flyHinge, ...handsW([0.16, 0.5, 0.38]), ...elbows([0.5, -0.3, -1]) }, hold: 0.3, move: 1.1 },
    { pose: { ...flyHinge, ...handsW([0.7, 0.98, 0.34]), ...elbows([0.2, -0.3, -1]) }, hold: 0.3, move: 1.3 },
  ],
};

const bandPullApart: Motion = {
  view: 25,
  bands: [["handL", "handR"]],
  keys: [
    { pose: { pel: [0, STAND, 0], ...hands([0.14, -0.06, 0.55]), ...elbows([0.3, -1, 0]) }, hold: 0.3, move: 1.0 },
    { pose: { pel: [0, STAND, 0], ...hands([0.71, -0.06, 0.14]), ...elbows([0, -1, -0.3]) }, hold: 0.4, move: 1.3 },
  ],
};

const curl = (grip: "n" | "x"): Motion => ({
  view: 70,
  db: { at: "both", grip },
  keys: [
    { pose: { pel: [0, STAND, 0], ...hands([0.21, -0.58, 0.04]), ...elbows([0, -1, -0.3]) }, hold: 0.2, move: 1.0 },
    { pose: { pel: [0, STAND, 0], ...hands([0.21, -0.12, 0.2]), ...elbows([0, -1, -0.3]) }, hold: 0.3, move: 1.3 },
  ],
});

const bandHamstringCurl: Motion = {
  view: 85,
  side: "R",
  keys: [
    { pose: { pel: [0, STAND, 0], ...hands([0.21, -0.42, 0.03]), ...elbows([1, 0, -0.3]) }, hold: 0.3, move: 1.0 },
    {
      pose: { pel: [0, STAND, 0], ...hands([0.21, -0.42, 0.03]), ...elbows([1, 0, -0.3]), fR: [-0.11, 0.62, -0.38], kR: [0, -1, 0.2] },
      hold: 0.3,
      move: 1.2,
    },
  ],
};

// ---------- core ----------
const coreMat: [number, number, number, number] = [0, -0.15, 0.7, 1.9];

const deadBugRest: Pose = {
  pel: [0, 0.09, 0],
  pr: [SUPINE],
  ...handsW([0.17, 0.64, -0.48]),
  ...feetW([0.11, 0.52, 0.42]),
  kL: [0.1, 0.3, 1],
  kR: [-0.1, 0.3, 1],
};
const deadBug: Motion = {
  view: 70,
  mat: coreMat,
  rest: 0.35,
  keys: [
    { pose: deadBugRest, hold: 0.3, move: 1.4 },
    { pose: { ...deadBugRest, hR: [-0.19, 0.14, -1.04], fL: [0.11, 0.16, 0.86] }, hold: 0.3, move: 1.2 },
    { pose: deadBugRest, hold: 0.3, move: 1.4, effort: 0 },
    { pose: { ...deadBugRest, hL: [0.19, 0.14, -1.04], fR: [-0.11, 0.16, 0.86] }, hold: 0.3, move: 1.2 },
  ],
};

const plankPose = (lift: number): Pose => ({
  pel: [0, 0.272 + lift, -0.104],
  pr: [82],
  ...handsW([0.13, 0.04, 0.68]),
  ...elbows([0.1, -0.2, 1]),
  ...feetW([0.1, 0.15, -0.965]),
  ...toesW([0.1, 0.01, -0.89]),
});
const plank: Motion = {
  view: 65,
  mat: coreMat,
  rest: 0.8,
  foot: [0, -1, 0],
  keys: [
    { pose: plankPose(0), hold: 0.6, move: 1.6 },
    { pose: plankPose(0.012), hold: 0.6, move: 1.6 },
  ],
};

const sideUp: Pose = {
  pel: [0.003, 0.379, 0],
  pr: [0, 0, -77.5],
  hL: [0.55, 0.03, 0.27],
  eL: [1, 0, 0],
  hR: { c: [-0.21, -0.42, 0.04] },
  eR: [-1, 0, -0.2],
  fL: [-0.827, 0.1, 0],
  fR: [-0.866, 0.29, 0],
};
const sideDown: Pose = { ...sideUp, pel: [0, 0.14, 0], pr: [0, 0, -87], cr: [0, 0, -57] };
const sidePlank: Motion = {
  view: 20,
  mat: [-0.15, 0.05, 1.9, 0.7],
  foot: [0, 0, 1],
  keys: [
    { pose: sideDown, hold: 0.4, move: 1.2 },
    { pose: sideUp, hold: 2.2, move: 1.0 },
  ],
};

const twistBase: Pose = {
  pel: [0, 0.12, 0],
  pr: [-35],
  cr: [-40],
  ...feetW([0.12, 0.08, 0.55]),
  ...hands([0.07, -0.22, 0.3]),
  ...elbows([0.3, -1, 0]),
};
const russianTwist: Motion = {
  view: 30,
  mat: [0, 0.1, 0.8, 1.4],
  db: { at: "one", axis: { c: [1, 0, 0] } },
  rest: 0.45,
  keys: [
    { pose: twistBase, move: 0.8 },
    { pose: { ...twistBase, cr: [-40, 0, 0, 38] }, hold: 0.2, move: 0.8 },
    { pose: twistBase, move: 0.8, effort: 0 },
    { pose: { ...twistBase, cr: [-40, 0, 0, -38] }, hold: 0.2, move: 0.8 },
  ],
};

const bikeBase = {
  pel: [0, 0.09, 0] as V3,
  pr: [SUPINE] as [number],
  head: 10,
  ...hands([0.1, 0.17, -0.05]),
  ...elbows([1, 0.3, 0]),
};
const tucked = (s: 1 | -1): V3 => [0.11 * s, 0.42, 0.3];
const out = (s: 1 | -1): V3 => [0.11 * s, 0.22, 0.86];
const bicycleCrunch: Motion = {
  view: 60,
  mat: coreMat,
  rest: 0.5,
  keys: [
    {
      pose: { ...bikeBase, cr: [-62, 0, 0, -28], fL: tucked(1), fR: out(-1), kL: [0, 0.6, 1], kR: [0, 0.6, 1] },
      hold: 0.2,
      move: 1.0,
      effort: 0.6,
    },
    {
      pose: { ...bikeBase, cr: [-62, 0, 0, 28], fL: out(1), fR: tucked(-1), kL: [0, 0.6, 1], kR: [0, 0.6, 1] },
      hold: 0.2,
      move: 1.0,
    },
  ],
};

const crunch: Motion = {
  view: 75,
  mat: coreMat,
  foot: [0, 0, 1],
  keys: [
    { pose: { pel: [0, 0.09, 0], pr: [SUPINE], ...bridgeFeet, ...hands([0.1, 0.17, -0.05]), ...elbows([1, 0.3, 0]) }, hold: 0.3, move: 1.0 },
    {
      pose: { pel: [0, 0.09, 0], pr: [SUPINE], cr: [-62], head: 10, ...bridgeFeet, ...hands([0.1, 0.17, -0.05]), ...elbows([1, 0.3, 0]) },
      hold: 0.4,
      move: 1.2,
    },
  ],
};

// ---------- cardio ----------
const stride = (s: 1 | -1, run: boolean): Pose => {
  const a = run ? 0.36 : 0.26;
  const lift = run ? 0.3 : 0.12;
  return {
    pel: [0, run ? 0.9 : STAND - 0.02, 0],
    pr: [run ? 10 : 3],
    hL: { c: [0.2, run ? -0.3 : -0.5, run ? 0.25 * s : 0.18 * s] },
    hR: { c: [-0.2, run ? -0.3 : -0.5, -(run ? 0.25 : 0.18) * s] },
    ...elbows([0.2, -0.3, -1]),
    fL: [0.11, 0.08, -a * s],
    fR: [-0.11, s > 0 ? lift : 0.08, a * s * 0.6],
  };
};
const gait = (run: boolean): Motion => {
  const t = run ? 0.32 : 0.55;
  return {
    view: 80,
    rest: 0.3,
    keys: [
      { pose: stride(1, run), move: t, effort: [1, 0.3] },
      { pose: { ...stride(-1, run), fL: [0.11, run ? 0.3 : 0.12, 0.6 * (run ? 0.36 : 0.26)], fR: [-0.11, 0.08, -(run ? 0.36 : 0.26)] }, move: t, effort: [0.3, 1] },
    ],
  };
};

// ---------- arms ----------
const kickHinge = { pel: [0, 0.86, -0.14] as V3, pr: [70] as [number], head: -25, ...feetW([0.12, 0.08, 0]) };
const tricepsKickback: Motion = {
  view: 80,
  db: { at: "both", grip: "n" },
  keys: [
    { pose: { ...kickHinge, ...handsW([0.21, 0.77, 0.08]), ...elbows([0.1, -1, -0.6]) }, hold: 0.2, move: 1.0 },
    { pose: { ...kickHinge, ...handsW([0.21, 1.02, -0.21]), ...elbows([0.1, -1, -0.6]) }, hold: 0.4, move: 1.2 },
  ],
};

const closeGripPress: Motion = {
  view: 50,
  db: { at: "both", grip: "n" },
  foot: [0, 0, 1],
  mat: [0, -0.15, 0.7, 1.9],
  keys: [
    { pose: { pel: [0, 0.09, 0], pr: [SUPINE], ...handsW([0.07, 0.64, -0.45]), ...elbows([0.4, -0.9, -0.3]), ...pressFeet }, hold: 0.3, move: 1.3 },
    { pose: { pel: [0, 0.09, 0], pr: [SUPINE], ...handsW([0.07, 0.25, -0.38]), ...elbows([0.4, -0.9, -0.3]), ...pressFeet }, hold: 0.3, move: 1.0 },
  ],
};

const seated: Pose = {
  pel: [0, 0.52, -0.15],
  cr: [55],
  head: -15,
  ...feetW([0.15, 0.08, 0.3]),
  ...handsW([0.14, 0.6, 0.39]),
  ...elbows([0.1, -1, 0]),
};
const wristCurl: Motion = {
  view: 75,
  db: { at: "both", grip: "x" },
  box: [0, 0.22, -0.15, 0.45, 0.44, 0.36],
  keys: [
    { pose: { ...seated, wr: -40 }, hold: 0.2, move: 1.0 },
    { pose: { ...seated, wr: 50 }, hold: 0.3, move: 1.2 },
  ],
};

const farmersHold: Motion = {
  view: 30,
  rest: 0.75,
  db: { at: "both", grip: "n" },
  keys: [
    { pose: { pel: [0, STAND, 0], ...hands([0.23, -0.62, 0.0]) }, hold: 0.6, move: 1.8 },
    { pose: { pel: [0, STAND + 0.006, 0], cr: [-2], ...hands([0.23, -0.62, 0.0]) }, hold: 0.6, move: 1.8 },
  ],
};

export const MOTIONS: Record<string, Motion> = {
  squat,
  "goblet-squat": gobletSquat,
  "dumbbell-squat": dumbbellSquat,
  "band-squat": bandSquat,
  "dumbbell-rdl": rdl,
  lunge,
  "reverse-lunge": reverseLunge,
  "step-up": stepUp,
  "glute-bridge": gluteBridge,
  "band-hip-walk": bandHipWalk,
  "calf-raise": calfRaise,
  pushup,
  "modified-pushup": modifiedPushup,
  "floor-press": floorPress,
  "chest-press": chestPress,
  "shoulder-press": shoulderPress,
  "lateral-raise": lateralRaise,
  "triceps-extension": tricepsExtension,
  "bent-over-row": bentOverRow,
  "band-row": bandRow,
  "band-seated-row": bandSeatedRow,
  "reverse-fly": reverseFly,
  "band-pull-apart": bandPullApart,
  "hammer-curl": curl("n"),
  "biceps-curl": curl("x"),
  "reverse-curl": { ...curl("x"), grip: "over" },
  "triceps-kickback": tricepsKickback,
  "close-grip-press": closeGripPress,
  "wrist-curl": { ...wristCurl, grip: "under" },
  "reverse-wrist-curl": { ...wristCurl, grip: "over" },
  "farmers-hold": farmersHold,
  "band-hamstring-curl": bandHamstringCurl,
  "dead-bug": deadBug,
  plank,
  "side-plank": sidePlank,
  "russian-twist": russianTwist,
  "bicycle-crunch": bicycleCrunch,
  crunch,
  walk: gait(false),
  ...GYM_MOTIONS,
  ...LIBRARY_MOTIONS,
};
