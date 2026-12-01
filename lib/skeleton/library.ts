// Keyframed moves for the wider exercise library: the common gym variations (incline and decline presses,
// fly angles, pulldown grips, squat, lunge and deadlift variants, raises, curls, triceps moves, Smith machine,
// kettlebell, more machines, bodyweight and core moves, and a little cardio).
// Same conventions as motions.ts: metres, +y up, the figure faces +z and its left side is +x.
import type { Box, Gear, Grip, Key, Motion, Pose, V3 } from "./rig";

const STAND = 0.93;
const SUPINE = -90;
const R = (v: V3): V3 => [-v[0], v[1], v[2]];
/** The same chest-frame point for both hands. */
const hands = (v: V3): Pick<Pose, "hL" | "hR"> => ({ hL: { c: v }, hR: { c: R(v) } });
/** The same pelvis-frame point for both hands. */
const handsP = (v: V3): Pick<Pose, "hL" | "hR"> => ({ hL: { p: v }, hR: { p: R(v) } });
const handsW = (v: V3): Pick<Pose, "hL" | "hR"> => ({ hL: v, hR: R(v) });
const elbows = (v: V3): Pick<Pose, "eL" | "eR"> => ({ eL: v, eR: R(v) });
const knees = (v: V3): Pick<Pose, "kL" | "kR"> => ({ kL: v, kR: R(v) });
const feetW = (v: V3): Pick<Pose, "fL" | "fR"> => ({ fL: v, fR: R(v) });
const toesW = (v: V3): Pick<Pose, "tL" | "tR"> => ({ tL: v, tR: R(v) });
/** A gear line and its mirror on the right. */
const pair = (a: V3, b: V3, w?: number, kind?: Gear["kind"]): Gear[] => [
  { a, b, w, kind },
  { a: R(a), b: R(b), w, kind },
];
/** Two keys: start, then the worked position. */
const two = (a: Pose, b: Pose, t: [number, number, number, number] = [0.3, 1.2, 0.3, 1.2]): Key[] => [
  { pose: a, hold: t[0], move: t[1] },
  { pose: b, hold: t[2], move: t[3] },
];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sc = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const BARBELL = { half: 0.72, plates: true };
const EZ = { half: 0.6, plates: true };
/** An EZ bar drawn without plates, where plates would hide the arms. */
const EZ_BARE = { half: 0.6 };

// ---------- benches ----------
const BENCH_Y = 0.43;
const flatBench: Box = [0, BENCH_Y / 2, -0.32, 0.3, BENCH_Y, 1.2];
const flatRig: Pose = { pel: [0, BENCH_Y + 0.09, 0], pr: [SUPINE], ...feetW([0.24, 0.08, 0.42]), ...knees([0.4, 0.3, 1]) };

/** Torso tipped back `deg` from upright on a seat with a back pad; 90 is flat. */
const torsoDir = (deg: number): V3 => [0, Math.cos((deg * Math.PI) / 180), -Math.sin((deg * Math.PI) / 180)];
const torsoFwd = (deg: number): V3 => [0, Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180)];
/** Seat and back pad for a body sitting with hips at `pel`, back tipped `deg`. */
const seatGear = (pel: V3, deg: number, padLen = 0.72): { box: Box; gear: Gear[] } => {
  const back = add(pel, sc(torsoFwd(deg), -0.17));
  return {
    box: [0, (pel[1] - 0.09) / 2, pel[2] + 0.06, 0.34, pel[1] - 0.09, 0.44],
    gear: [
      { a: add(back, sc(torsoDir(deg), -0.05)), b: add(back, sc(torsoDir(deg), padLen)), w: 0.16 },
      { a: [0, 0, pel[2] - 0.2], b: add(back, sc(torsoDir(deg), 0.05)), w: 0.05 },
    ],
  };
};
const reclined = (deg: number, pelY = 0.55): Pose => ({
  pel: [0, pelY, 0],
  pr: [-Math.min(deg, 60)],
  cr: [-deg],
  ...feetW([0.22, 0.08, 0.5]),
  ...knees([0.4, 0.2, 1]),
});
const SEATED: Pose = { pel: [0, 0.54, 0], cr: [-5], ...feetW([0.17, 0.08, 0.42]), ...knees([0.3, 0, 1]) };
const seatUpright = seatGear([0, 0.54, 0], 5);

/** Bench press in the chest frame, so it works flat, inclined or declined. */
const pressKeys = (rig: Pose, w: number, el: V3 = [0.8, -0.6, -0.2]): Key[] =>
  two(
    { ...rig, ...hands([w, -0.08, 0.53]), ...elbows(el) },
    { ...rig, ...hands([w + 0.02, -0.14, 0.24]), ...elbows(el) },
    [0.3, 1.4, 0.3, 1.0],
  );
const flyKeys = (rig: Pose): Key[] =>
  two(
    { ...rig, ...hands([0.1, -0.1, 0.52]), ...elbows([1, 0, -0.5]) },
    { ...rig, ...hands([0.64, -0.1, 0.14]), ...elbows([1, 0, -0.5]) },
    [0.3, 1.4, 0.3, 1.1],
  );

// ---------- chest ----------
const incline = reclined(50);
const inclineSeat = seatGear(incline.pel, 50);
const decline: Pose = { pel: [0, 0.66, 0.02], pr: [-100], cr: [-108], ...feetW([0.14, 0.42, 0.5]), ...knees([0.2, 0.5, 1]) };
const declineGear: Gear[] = [
  { a: [0, 0.5, 0.25], b: [0, 0.36, -0.95], w: 0.18 },
  { a: [0, 0, -0.3], b: [0, 0.44, -0.3], w: 0.05 },
  { a: [0, 0, 0.3], b: [0, 0.5, 0.3], w: 0.05 },
  { a: [0, 0.38, 0.62], b: [0, 0.5, 0.3], w: 0.05 },
  { a: [0.18, 0.36, 0.62], b: [-0.18, 0.36, 0.62], w: 0.08 },
];

const inclineBarbell: Motion = { view: 55, bar: BARBELL, ...inclineSeat, keys: pressKeys(incline, 0.3) };
const declineBarbell: Motion = { view: 70, bar: BARBELL, gear: declineGear, keys: pressKeys(decline, 0.3) };
const closeGripBench: Motion = { view: 50, bar: BARBELL, box: flatBench, foot: [0, 0, 1], keys: pressKeys(flatRig, 0.14, [0.3, -0.9, -0.3]) };
const flatDbPress: Motion = { view: 50, db: { at: "both", grip: "x" }, box: flatBench, foot: [0, 0, 1], keys: pressKeys(flatRig, 0.27) };
const inclineDbPress: Motion = { view: 55, db: { at: "both", grip: "x" }, ...inclineSeat, keys: pressKeys(incline, 0.27) };
const declineDbPress: Motion = { view: 70, db: { at: "both", grip: "x" }, gear: declineGear, keys: pressKeys(decline, 0.27) };
const dbFly: Motion = { view: 30, db: { at: "both", grip: "u" }, box: flatBench, foot: [0, 0, 1], keys: flyKeys(flatRig) };
const inclineDbFly: Motion = { view: 35, db: { at: "both", grip: "u" }, ...inclineSeat, keys: flyKeys(incline) };
const dbPullover: Motion = {
  view: 80,
  db: { at: "one", axis: { c: [0, 0, 1] } },
  box: flatBench,
  foot: [0, 0, 1],
  keys: two(
    { ...flatRig, ...hands([0.05, -0.05, 0.53]), ...elbows([0.5, 0.2, -1]) },
    { ...flatRig, ...hands([0.05, 0.5, 0.02]), ...elbows([0.5, 0.2, -1]) },
    [0.3, 1.5, 0.3, 1.2],
  ),
};

/** Two cable towers beside the figure, pulleys at height y. */
const flyTowers = (y: number): Gear[] => [
  ...pair([0.82, 0, -0.25], [0.82, 2.0, -0.25]),
  ...pair([0.82, y, -0.25], [0.72, y, -0.2]),
];
const cableFlyAt = (y: number, from: V3, to: V3, lean = 0): Motion => ({
  view: 20,
  gear: [
    ...flyTowers(y),
    { a: "handL", b: [0.72, y, -0.2], kind: "cable" },
    { a: "handR", b: [-0.72, y, -0.2], kind: "cable" },
  ],
  keys: two(
    { pel: [0, STAND, 0.05], pr: [lean], cr: [lean], ...feetW([0.15, 0.08, 0.05]), ...hands(from), ...elbows([0.4, -0.6, -1]) },
    { pel: [0, STAND, 0.05], pr: [lean], cr: [lean], ...feetW([0.15, 0.08, 0.05]), ...hands(to), ...elbows([0.8, -0.5, -0.4]) },
    [0.2, 1.1, 0.4, 1.3],
  ),
});
const cableFlyLow = cableFlyAt(0.15, [0.58, -0.5, 0.1], [0.08, -0.02, 0.48], 4);
const cableFlyMid = cableFlyAt(1.32, [0.66, -0.12, 0.0], [0.08, -0.16, 0.5], 6);

/** Seated machine handles: a short upright grip at each hand, with a lever back to a pivot. */
const handles = (pivot: V3, upright = true): Gear[] => [
  ...(upright
    ? ([
        { a: ["handL", [0, 0.07, 0]], b: ["handL", [0, -0.07, 0]], w: 0.03, kind: "metal" },
        { a: ["handR", [0, 0.07, 0]], b: ["handR", [0, -0.07, 0]], w: 0.03, kind: "metal" },
      ] as Gear[])
    : []),
  { a: "handL", b: pivot },
  { a: "handR", b: R(pivot) },
];
const pecDeck: Motion = {
  view: 25,
  ...seatUpright,
  gear: [...seatUpright.gear, ...handles([0.14, 1.32, -0.08]), ...pair([0.14, 1.32, -0.08], [0.14, 1.45, -0.32])],
  keys: two(
    { ...SEATED, ...hands([0.58, -0.04, 0.12]), ...elbows([0.4, -1, -0.3]) },
    { ...SEATED, ...hands([0.09, -0.04, 0.43]), ...elbows([0.5, -1, 0]) },
    [0.2, 1.1, 0.4, 1.3],
  ),
};
const machineChestPress: Motion = {
  view: 55,
  ...seatUpright,
  gear: [...seatUpright.gear, ...handles([0.32, 1.6, -0.3]), ...pair([0.32, 1.6, -0.3], [0.32, 0, -0.3])],
  keys: two(
    { ...SEATED, ...hands([0.26, -0.16, 0.2]), ...elbows([0.8, -0.6, -0.2]) },
    { ...SEATED, ...hands([0.24, -0.16, 0.52]), ...elbows([0.8, -0.6, -0.2]) },
    [0.3, 1.2, 0.3, 1.2],
  ),
};

// Smith machine: the bar runs straight up and down between two rails.
const smithRails = (z: number): Gear[] => [...pair([0.68, 0, z], [0.68, 2.1, z], 0.05), { a: [0.68, 2.1, z], b: [-0.68, 2.1, z], w: 0.05 }];
/** Hands that stay on a vertical line at height y and depth z, for a Smith bar. */
const smithHands = (w: number, y: number, z: number) => handsW([w, y, z]);
const smithBench: Motion = {
  view: 50,
  bar: BARBELL,
  box: flatBench,
  foot: [0, 0, 1],
  gear: smithRails(-0.4),
  keys: two(
    { ...flatRig, ...smithHands(0.3, BENCH_Y + 0.66, -0.4), ...elbows([0.8, -0.6, -0.2]) },
    { ...flatRig, ...smithHands(0.32, BENCH_Y + 0.3, -0.4), ...elbows([0.8, -0.6, -0.2]) },
    [0.3, 1.4, 0.3, 1.0],
  ),
};
const smithIncline: Motion = {
  view: 55,
  bar: BARBELL,
  ...inclineSeat,
  gear: [...inclineSeat.gear, ...smithRails(-0.08)],
  keys: two(
    { ...incline, ...smithHands(0.3, 1.58, -0.08), ...elbows([0.8, -0.6, -0.2]) },
    { ...incline, ...smithHands(0.32, 1.12, -0.08), ...elbows([0.8, -0.6, -0.2]) },
    [0.3, 1.4, 0.3, 1.0],
  ),
};

// Dips: hands on two parallel bars, feet off the floor.
const DIP_Y = 1.12;
const dipBars: Gear[] = [...pair([0.27, DIP_Y, 0.3], [0.27, DIP_Y, -0.35], 0.035, "metal"), ...pair([0.3, 0, 0.25], [0.3, DIP_Y, 0.25])];
const dip = (lean: number): Motion => ({
  view: 70,
  gear: dipBars,
  rest: 0.3,
  keys: two(
    { pel: [0, 1.15, -0.04], pr: [lean * 0.5], cr: [lean * 0.5], ...handsW([0.27, DIP_Y + 0.02, 0]), ...elbows([0.2, 0, -1]), ...feetW([0.1, 0.62, -0.32]), ...knees([0.1, -0.2, 1]) },
    { pel: [0, 0.86, lean ? 0.02 : -0.06], pr: [lean], cr: [lean], ...handsW([0.27, DIP_Y + 0.02, 0]), ...elbows([0.3, 0, -1]), ...feetW([0.1, 0.36, -0.38 + (lean ? 0.06 : 0)]), ...knees([0.1, -0.2, 1]) },
    [0.3, 1.0, 0.2, 1.2],
  ),
});

// Push-up variations.
const pushMat: [number, number, number, number] = [0, -0.15, 0.7, 1.9];
const pushupMotion = (topPel: V3, topPr: number, botPel: V3, botPr: number, handsAt: V3, feet: V3, toe: V3, el: V3 = [0.6, -0.7, -0.4], extra: Partial<Motion> = {}): Motion => ({
  view: 70,
  mat: pushMat,
  foot: [0, -1, 0],
  rest: 0.2,
  ...extra,
  keys: two(
    { pel: topPel, pr: [topPr], ...handsW(handsAt), ...feetW(feet), ...toesW(toe), ...elbows(el) },
    { pel: botPel, pr: [botPr], ...handsW(handsAt), ...feetW(feet), ...toesW(toe), ...elbows(el) },
    [0.3, 1.2, 0.2, 1.0],
  ),
});
const pushFeet: V3 = [0.1, 0.15, -0.85];
const pushToes: V3 = [0.1, 0.01, -0.78];
const widePushup = pushupMotion([0, 0.44, -0.03], 71, [0, 0.22, 0.02], 86, [0.42, 0.04, 0.5], pushFeet, pushToes, [1, -0.3, -0.4]);
const diamondPushup = pushupMotion([0, 0.44, -0.03], 71, [0, 0.26, 0.01], 84, [0.07, 0.04, 0.52], pushFeet, pushToes, [0.3, -0.9, -0.4]);
const inclinePushup = pushupMotion([0, 0.66, -0.2], 55, [0, 0.52, -0.1], 68, [0.25, 0.47, 0.42], [0.1, 0.12, -0.92], [0.1, 0.01, -0.85], undefined, {
  box: [0, 0.22, 0.48, 0.9, 0.44, 0.3],
  mat: undefined,
});
const declinePushup = pushupMotion([0, 0.6, -0.08], 84, [0, 0.4, -0.02], 98, [0.25, 0.04, 0.48], [0.1, 0.55, -0.85], [0.1, 0.46, -0.78], undefined, {
  box: [0, 0.22, -0.86, 0.6, 0.44, 0.36],
});

// ---------- back ----------
const SEAT_Y = 0.45;
const seatPel: V3 = [0, SEAT_Y + 0.09, 0];
const seatLegs = { ...feetW([0.15, 0.08, 0.42]), ...knees([0.3, 0, 1]) };
const tower = (z: number, pulley: V3): Gear[] => [
  { a: [0, 0, z], b: [0, pulley[1] + 0.08, z] },
  { a: [0, pulley[1] + 0.08, z], b: [pulley[0], pulley[1] + 0.08, pulley[2]] },
  { a: [0, 0.04, z - 0.25], b: [0, 0.04, z + 0.25] },
];
const pulldownPulley: V3 = [0, 2.1, 0.15];
const pulldownGear = (handle: Gear[]): Gear[] => [
  ...tower(-0.42, pulldownPulley),
  { a: [0.24, 0.74, 0.3], b: [-0.24, 0.74, 0.3], w: 0.09 },
  { a: [0, 0.74, 0.3], b: [0, 0.5, 0.3] },
  ...handle,
];
const pulldown = (top: V3, bottom: V3, elTop: V3, elBottom: V3, bar: number, handle: Gear[] = [{ a: "hands", b: pulldownPulley, kind: "cable" }]): Motion => ({
  view: 40,
  bar: { half: bar },
  box: [0, SEAT_Y / 2, 0.02, 0.42, SEAT_Y, 0.42],
  gear: pulldownGear(handle),
  keys: two(
    { pel: seatPel, cr: [-10], ...seatLegs, ...hands(top), ...elbows(elTop) },
    { pel: seatPel, cr: [-16], head: 8, ...seatLegs, ...hands(bottom), ...elbows(elBottom) },
    [0.3, 1.1, 0.3, 1.3],
  ),
});
const widePulldown = pulldown([0.56, 0.5, 0.12], [0.42, 0.06, 0.2], [1, 0.2, 0], [0.7, -1, -0.4], 0.62);
const closePulldown = pulldown([0.06, 0.6, 0.14], [0.07, -0.1, 0.27], [0.4, 0.3, 0.5], [0.3, -1, -0.6], 0.07, [
  { a: "hands", b: pulldownPulley, kind: "cable" },
  { a: ["handL", [0.02, 0.05, 0]], b: ["hands", [0, 0.12, 0]], w: 0.03, kind: "metal" },
  { a: ["handR", [-0.02, 0.05, 0]], b: ["hands", [0, 0.12, 0]], w: 0.03, kind: "metal" },
]);
const reversePulldown = pulldown([0.2, 0.6, 0.14], [0.2, -0.1, 0.25], [0.4, 0.3, 0.5], [0.2, -1, -0.5], 0.52);

const straightArmPulley: V3 = [0, 2.0, 0.78];
const straightArmPulldown: Motion = {
  view: 75,
  bar: { half: 0.4 },
  gear: [...tower(0.95, straightArmPulley), { a: "hands", b: straightArmPulley, kind: "cable" }],
  keys: two(
    { pel: [0, 0.9, -0.05], pr: [18], cr: [25], ...feetW([0.13, 0.08, 0]), ...knees([0.2, 0, 1]), ...hands([0.22, 0.3, 0.48]), ...elbows([0.3, 0.2, -1]) },
    { pel: [0, 0.9, -0.05], pr: [18], cr: [25], ...feetW([0.13, 0.08, 0]), ...knees([0.2, 0, 1]), ...hands([0.22, -0.52, 0.2]), ...elbows([0.3, 0.2, -1]) },
    [0.2, 1.0, 0.4, 1.3],
  ),
};

const ROW_Y = 0.32;
const rowPel: V3 = [0, ROW_Y + 0.09, 0];
const rowLegs = { ...feetW([0.13, ROW_Y + 0.06, 0.82]), ...knees([0.15, 0.4, 1]) };
const rowPulley: V3 = [0, 0.45, 1.12];
const wideCableRow: Motion = {
  view: 60,
  bar: { half: 0.45 },
  box: [0, ROW_Y / 2, 0.1, 0.32, ROW_Y, 1.1],
  gear: [
    { a: [0.2, ROW_Y + 0.08, 0.92], b: [-0.2, ROW_Y + 0.08, 0.92], w: 0.16 },
    { a: [0, 0, 0.95], b: [0, ROW_Y, 0.95] },
    { a: [0, 0, 1.2], b: [0, 0.6, 1.2] },
    { a: [0, 0.45, 1.2], b: rowPulley },
    { a: "hands", b: rowPulley, kind: "cable" },
  ],
  keys: two(
    { pel: rowPel, pr: [10], cr: [22], head: -5, ...rowLegs, ...handsW([0.3, 0.62, 0.74]), ...elbows([0.8, -0.2, -1]) },
    { pel: rowPel, pr: [-2], cr: [-6], ...rowLegs, ...handsW([0.36, 0.8, 0.22]), ...elbows([1, 0.1, -1]) },
    [0.2, 1.0, 0.4, 1.3],
  ),
};

// Pull-up bar family.
const BAR_Y = 2.2;
const pullBar: Gear[] = [
  ...pair([0.62, 0, -0.08], [0.62, BAR_Y + 0.05, -0.08]),
  ...pair([0.62, BAR_Y + 0.05, -0.08], [0.62, BAR_Y, 0]),
  { a: [0.66, BAR_Y, 0], b: [-0.66, BAR_Y, 0], w: 0.035, kind: "metal" },
];
const hangKeys = (w: number, el: V3, gear: Gear[], extraTop: Partial<Pose> = {}, extraBottom: Partial<Pose> = {}, grip: Grip = "over", elBottom: V3 = [1, -0.2, 0]): Motion => ({
  view: 30,
  gear,
  grip,
  keys: two(
    { pel: [0, 1.08, -0.04], pr: [-4], ...handsW([w, BAR_Y - 0.04, 0]), ...elbows(elBottom), ...feetW([0.1, 0.36, -0.2]), ...knees([0.1, 0, 1]), ...extraBottom },
    { pel: [0, 1.5, -0.06], pr: [-6], head: -10, ...handsW([w, BAR_Y - 0.04, 0]), ...elbows(el), ...feetW([0.1, 0.78, -0.22]), ...knees([0.1, 0, 1]), ...extraTop },
    [0.3, 1.3, 0.3, 1.2],
  ),
});
// Chin-up: palms toward the face, hands about shoulder width, elbows forward of the body.
const chinUp = { ...hangKeys(0.18, [0.3, -1, 0.45], pullBar, {}, {}, "under", [0.3, -0.2, 1]), gripLabel: "Underhand grip, palms facing you, shoulder width" };
const neutralPullUp = hangKeys(0.25, [0.6, -1, -0.4], [
  ...pair([0.62, 0, -0.08], [0.62, BAR_Y + 0.05, -0.08]),
  ...pair([0.62, BAR_Y + 0.05, -0.08], [0.62, BAR_Y + 0.05, 0.25]),
  ...pair([0.25, BAR_Y, 0.22], [0.25, BAR_Y, -0.2], 0.035, "metal"),
  ...pair([0.25, BAR_Y, 0.22], [0.62, BAR_Y + 0.05, 0.25]),
], {}, {}, "neutral");
// Assisted pull-up: knees on a pad that rises with the body.
const assistPad: Gear[] = [
  { a: ["ankleL", [0.04, -0.05, 0.22]], b: ["ankleR", [-0.04, -0.05, 0.22]], w: 0.14 },
  { a: ["ankleL", [0, -0.05, 0.22]], b: [0, 0, 0.45], w: 0.05 },
  ...pair([0.62, 0, 0.45], [0.62, BAR_Y + 0.05, 0.45]),
  ...pair([0.62, BAR_Y + 0.05, 0.45], [0.62, BAR_Y, 0]),
  { a: [0.66, BAR_Y, 0], b: [-0.66, BAR_Y, 0], w: 0.035, kind: "metal" },
];
const assistedPullUp = hangKeys(0.36, [1, -1, -0.2], assistPad, { ...feetW([0.1, 1.08, -0.4]), ...knees([0.1, -0.3, 1]) }, { ...feetW([0.1, 0.66, -0.38]), ...knees([0.1, -0.3, 1]) });

// Inverted row: heels on the floor, body straight under a low bar.
const LOW_BAR: V3 = [0.3, 1.0, -0.2];
const invertedRow: Motion = {
  view: 80,
  foot: [0, 1, 0.2],
  gear: [...pair([0.7, 0, -0.2], [0.7, 1.05, -0.2]), { a: [0.72, LOW_BAR[1], LOW_BAR[2]], b: [-0.72, LOW_BAR[1], LOW_BAR[2]], w: 0.035, kind: "metal" }],
  rest: 0.3,
  keys: two(
    { pel: [0, 0.4, 0.06], pr: [-70], ...handsW(LOW_BAR), ...elbows([0.5, -0.5, -1]), ...feetW([0.1, 0.06, 0.9]) },
    { pel: [0, 0.6, 0.16], pr: [-52], ...handsW(LOW_BAR), ...elbows([0.6, -0.6, -1]), ...feetW([0.1, 0.06, 0.9]) },
    [0.2, 1.0, 0.3, 1.2],
  ),
};

const hinge = { pel: [0, 0.86, -0.13] as V3, pr: [65] as [number], head: -25, ...feetW([0.13, 0.08, 0]) };
const underhandRow: Motion = {
  view: 65,
  bar: BARBELL,
  keys: two(
    { ...hinge, ...handsW([0.2, 0.48, 0.4]), ...elbows([0.2, -0.2, -1]) },
    { ...hinge, ...handsW([0.21, 0.8, 0.16]), ...elbows([0.2, -0.3, -1]) },
    [0.3, 1.0, 0.3, 1.3],
  ),
};
const tBarRow: Motion = {
  view: 70,
  gear: [
    { a: [0, 0.04, -1.25], b: ["hands", [0, -0.03, 0.12]], w: 0.03, kind: "metal" },
    { a: ["hands", [0, -0.02, 0.04]], b: ["hands", [0, -0.02, 0.22]], w: 0.12, kind: "metal" },
    { a: ["handL", [0, 0.02, 0]], b: ["handR", [0, 0.02, 0]], w: 0.03, kind: "metal" },
  ],
  keys: two(
    { ...hinge, pel: [0, 0.82, -0.12], ...handsW([0.06, 0.42, 0.36]), ...elbows([0.3, -0.2, -1]), ...knees([0.25, 0, 1]) },
    { ...hinge, pel: [0, 0.82, -0.12], ...handsW([0.07, 0.72, 0.18]), ...elbows([0.3, -0.3, -1]), ...knees([0.25, 0, 1]) },
    [0.3, 1.0, 0.3, 1.3],
  ),
};
// Chest-supported row: lying face down on an incline bench.
// Straddling the bench seat, feet either side of it.
const chestSupported: Pose = { pel: [0, 0.62, -0.25], pr: [30], cr: [48], head: -10, ...feetW([0.27, 0.08, -0.16]), ...knees([0.8, 0, 1]) };
const chestSupportedRow: Motion = {
  view: 70,
  db: { at: "both", grip: "n" },
  box: [0, 0.22, -0.1, 0.3, 0.44, 0.4],
  gear: [{ a: [0, 0.44, -0.12], b: [0, 1.0, 0.42], w: 0.16 }, { a: [0, 0.0, 0.3], b: [0, 0.75, 0.2], w: 0.05 }],
  keys: two(
    { ...chestSupported, ...hands([0.22, -0.38, 0.45]), ...elbows([0.3, 0.2, -1]) },
    { ...chestSupported, ...hands([0.25, -0.2, 0.08]), ...elbows([0.3, 0.3, -1]) },
    [0.3, 1.0, 0.3, 1.3],
  ),
};
const machineRow: Motion = {
  view: 70,
  box: [0, SEAT_Y / 2, -0.1, 0.4, SEAT_Y, 0.42],
  gear: [
    { a: [0, 0.95, 0.3], b: [0, 1.3, 0.3], w: 0.16 },
    { a: [0, 0, 0.42], b: [0, 1.3, 0.42], w: 0.05 },
    ...handles([0.3, 1.25, 0.62]),
    ...pair([0.3, 1.25, 0.62], [0.3, 0, 0.62]),
  ],
  keys: two(
    { pel: [0, SEAT_Y + 0.09, -0.12], cr: [8], ...feetW([0.17, 0.08, 0.28]), ...knees([0.3, 0, 1]), ...hands([0.22, -0.14, 0.55]), ...elbows([0.3, -0.3, -1]) },
    { pel: [0, SEAT_Y + 0.09, -0.12], cr: [-2], ...feetW([0.17, 0.08, 0.28]), ...knees([0.3, 0, 1]), ...hands([0.24, -0.16, 0.12]), ...elbows([0.3, -0.3, -1]) },
    [0.2, 1.0, 0.4, 1.3],
  ),
};
const facePullPulley: V3 = [0, 1.62, 0.86];
const facePull: Motion = {
  view: 50,
  gear: [
    ...tower(1.02, facePullPulley),
    { a: "handL", b: facePullPulley, kind: "cable" },
    { a: "handR", b: facePullPulley, kind: "cable" },
  ],
  keys: two(
    { pel: [0, STAND, 0], ...feetW([0.13, 0.08, 0]), ...hands([0.08, 0.04, 0.55]), ...elbows([1, 0.1, -0.4]) },
    { pel: [0, STAND, 0], ...feetW([0.13, 0.08, 0]), ...hands([0.27, 0.12, 0.1]), ...elbows([1, 0.5, -0.6]) },
    [0.2, 1.0, 0.4, 1.3],
  ),
};

// Deadlift family and hinges.
const STAND_BAR = { pel: [0, STAND, 0] as V3, ...feetW([0.13, 0.08, 0]), ...handsW([0.24, 0.72, 0.1]), ...elbows([0.2, 0, -1]) };
const barbellRdl: Motion = {
  view: 80,
  bar: BARBELL,
  keys: two(STAND_BAR, { pel: [0, 0.84, -0.2], pr: [72], head: -25, ...feetW([0.13, 0.08, 0]), ...knees([0.2, 0, 1]), ...handsW([0.24, 0.4, 0.28]), ...elbows([0.2, 0, -1]) }, [0.4, 1.5, 0.3, 1.2]),
};
const sumoDeadlift: Motion = {
  view: 30,
  bar: BARBELL,
  foot: [0.5, 0, 1],
  keys: two(
    { pel: [0, 0.62, -0.16], pr: [45], head: -20, fL: [0.34, 0.08, 0], fR: [-0.34, 0.08, 0], ...knees([1, 0, 0.8]), ...handsW([0.17, 0.235, 0.1]), ...elbows([0.2, 0, -1]) },
    { pel: [0, STAND - 0.04, 0], fL: [0.34, 0.08, 0], fR: [-0.34, 0.08, 0], ...knees([1, 0, 0.8]), ...handsW([0.17, 0.72, 0.1]), ...elbows([0.2, 0, -1]) },
    [0.4, 1.4, 0.4, 1.3],
  ),
};
// Trap bar: a hexagon frame around the feet with a handle in each hand.
const hexAt = (x: number, z: number): [ "handL" | "handR", V3] => (x > 0 ? ["handL", [x - 0.3, -0.02, z]] : ["handR", [x + 0.3, -0.02, z]]);
const trapBar: Gear[] = [
  ...([
    [0.3, 0.2, 0.3, -0.2],
    [0.3, 0.2, 0.1, 0.38],
    [0.3, -0.2, 0.1, -0.38],
  ] as const).flatMap(([x1, z1, x2, z2]) => [
    { a: hexAt(x1, z1), b: hexAt(x2, z2), w: 0.03, kind: "metal" as const },
    { a: hexAt(-x1, z1), b: hexAt(-x2, z2), w: 0.03, kind: "metal" as const },
  ]),
  { a: hexAt(0.1, 0.38), b: hexAt(-0.1, 0.38), w: 0.03, kind: "metal" },
  { a: hexAt(0.1, -0.38), b: hexAt(-0.1, -0.38), w: 0.03, kind: "metal" },
  { a: hexAt(0.3, 0), b: hexAt(0.62, 0), w: 0.03, kind: "metal" },
  { a: hexAt(-0.3, 0), b: hexAt(-0.62, 0), w: 0.03, kind: "metal" },
  { a: hexAt(0.48, 0), b: hexAt(0.52, 0), w: 0.36, kind: "metal" },
  { a: hexAt(-0.48, 0), b: hexAt(-0.52, 0), w: 0.36, kind: "metal" },
];
const trapBarDeadlift: Motion = {
  view: 40,
  gear: trapBar,
  keys: two(
    { pel: [0, 0.6, -0.12], pr: [40], head: -15, ...feetW([0.13, 0.08, 0]), ...knees([0.3, 0, 1]), ...handsW([0.3, 0.28, 0.0]), ...elbows([0.2, 0, -1]) },
    { pel: [0, STAND, 0], ...feetW([0.13, 0.08, 0]), ...handsW([0.3, 0.72, 0.0]), ...elbows([0.2, 0, -1]) },
    [0.4, 1.4, 0.4, 1.3],
  ),
};
const onBack = { ...hands([0.3, 0.02, -0.07]), ...elbows([0.5, -1, -0.5]) };
const goodMorning: Motion = {
  view: 80,
  bar: BARBELL,
  keys: two(
    { pel: [0, STAND, 0], ...feetW([0.15, 0.08, 0]), ...onBack },
    { pel: [0, 0.86, -0.18], pr: [72], head: -20, ...feetW([0.15, 0.08, 0]), ...knees([0.2, 0, 1]), ...onBack },
    [0.4, 1.5, 0.3, 1.3],
  ),
};
// Back extension on a 45 degree Roman chair: hips on the pad, heels under a roller.
const romanChair: Gear[] = [
  { a: [0.2, 0.92, 0.12], b: [-0.2, 0.92, 0.12], w: 0.14 },
  { a: [0.16, 0.24, -0.58], b: [-0.16, 0.24, -0.58], w: 0.08 },
  { a: [0, 0.04, -0.75], b: [0, 0.04, 0.4], w: 0.05 },
  { a: [0, 0.04, 0.3], b: [0, 0.86, 0.1], w: 0.05 },
  { a: [0, 0.04, -0.6], b: [0, 0.2, -0.6], w: 0.05 },
];
const backExtension: Motion = {
  view: 85,
  gear: romanChair,
  foot: [0, -0.7, 0.7],
  keys: two(
    { pel: [0, 0.98, 0.0], pr: [110], cr: [125], head: -10, ...feetW([0.1, 0.32, -0.62]), ...knees([0.1, -0.2, 1]), ...hands([0.06, -0.12, 0.22]), ...elbows([1, -0.3, 0.3]) },
    { pel: [0, 0.98, 0.0], pr: [45], cr: [45], ...feetW([0.1, 0.32, -0.62]), ...knees([0.1, -0.2, 1]), ...hands([0.06, -0.12, 0.22]), ...elbows([1, -0.3, 0.3]) },
    [0.3, 1.3, 0.4, 1.3],
  ),
};
const shrug = (dumbbells: boolean): Motion => ({
  view: 30,
  ...(dumbbells ? { db: { at: "both" as const, grip: "n" as const } } : { bar: BARBELL }),
  keys: two(
    { pel: [0, STAND, 0], ...feetW([0.13, 0.08, 0]), ...hands(dumbbells ? [0.23, -0.6, 0.02] : [0.24, -0.58, 0.1]) },
    { pel: [0, STAND, 0], ...feetW([0.13, 0.08, 0]), ...hands(dumbbells ? [0.23, -0.55, 0.01] : [0.24, -0.53, 0.09]), ...elbows([0.3, 0, -1]) },
    [0.3, 0.8, 0.5, 1.0],
  ),
});

// Superman and bird dog.
const superman: Motion = {
  view: 75,
  mat: pushMat,
  foot: [0, -1, -0.2],
  keys: two(
    { pel: [0, 0.1, -0.1], pr: [90], ...hands([0.2, 0.55, 0.05]), ...elbows([1, 0, -0.5]), ...feetW([0.1, 0.08, -0.96]) },
    { pel: [0, 0.1, -0.1], pr: [80], cr: [72], head: -15, ...hands([0.2, 0.55, -0.08]), ...elbows([1, 0, -0.5]), ...feetW([0.1, 0.24, -0.94]) },
    [0.3, 1.0, 0.6, 1.0],
  ),
};

// ---------- shoulders ----------
const seatedPress = (db: Motion["db"], bar: Motion["bar"], gear: Gear[] = [], start: V3 = [0.4, 0.02, 0.06], top: V3 = [0.22, 0.52, 0.03], el: V3 = [1, -1, 0]): Motion => ({
  view: 30,
  db,
  bar,
  ...seatUpright,
  gear: [...seatUpright.gear, ...gear],
  keys: two(
    { ...SEATED, ...hands(start), ...elbows(el) },
    { ...SEATED, ...hands(top), ...elbows([1, -0.3, 0]) },
    [0.3, 1.0, 0.3, 1.3],
  ),
});
const seatedDbPress = seatedPress({ at: "both", grip: "x" }, undefined);
const machineShoulderPress = seatedPress(undefined, undefined, [...handles([0.42, 1.0, -0.35], true), ...pair([0.42, 1.0, -0.35], [0.42, 0, -0.35])], [0.38, 0.02, 0.1], [0.3, 0.5, 0.06]);
const smithShoulderPress: Motion = {
  view: 35,
  bar: BARBELL,
  ...seatUpright,
  gear: [...seatUpright.gear, ...smithRails(0.12)],
  keys: two(
    { ...SEATED, ...smithHands(0.3, 1.12, 0.12), ...elbows([0.8, -1, 0.4]) },
    { ...SEATED, ...smithHands(0.28, 1.58, 0.12), ...elbows([1, -0.2, 0]) },
    [0.3, 1.0, 0.3, 1.3],
  ),
};
const arnoldPress: Motion = {
  view: 25,
  db: { at: "both", grip: "x" },
  ...seatUpright,
  keys: [
    { pose: { ...SEATED, ...hands([0.13, 0.0, 0.2]), ...elbows([0.2, -1, 0.6]) }, hold: 0.3, move: 0.9 },
    { pose: { ...SEATED, ...hands([0.38, 0.12, 0.08]), ...elbows([1, -0.8, 0]) }, move: 0.7, effort: 0.6 },
    { pose: { ...SEATED, ...hands([0.22, 0.52, 0.03]), ...elbows([1, -0.3, 0]) }, hold: 0.3, move: 0.8 },
    { pose: { ...SEATED, ...hands([0.38, 0.12, 0.08]), ...elbows([1, -0.8, 0]) }, move: 0.8, effort: 0.6 },
  ],
};
const frontRaise: Motion = {
  view: 70,
  db: { at: "both", grip: "x" },
  keys: two(
    { pel: [0, STAND, 0], ...hands([0.2, -0.58, 0.1]), ...elbows([0.3, 0, -1]) },
    { pel: [0, STAND, 0], ...hands([0.18, -0.02, 0.56]), ...elbows([0.5, 0.3, -1]) },
    [0.3, 1.1, 0.3, 1.4],
  ),
};
const cableLateralPulley: V3 = [0.42, 0.12, 0.05];
const cableLateralRaise: Motion = {
  view: 10,
  side: "R",
  gear: [{ a: [0.55, 0, 0.05], b: [0.55, 1.9, 0.05] }, { a: [0.55, 0.12, 0.05], b: cableLateralPulley }, { a: "handR", b: cableLateralPulley, kind: "cable" }],
  keys: two(
    { pel: [0, STAND, 0], hL: [0.5, 1.05, 0.05], ...elbows([0.5, 0, -1]), hR: { c: [-0.08, -0.58, 0.1] } },
    { pel: [0, STAND, 0], hL: [0.5, 1.05, 0.05], ...elbows([0.5, 0, -1]), hR: { c: [-0.72, -0.08, 0.06] }, eR: [0, 0.6, -1] },
    [0.2, 1.1, 0.3, 1.4],
  ),
};
const uprightRow: Motion = {
  view: 30,
  bar: BARBELL,
  keys: two(
    { pel: [0, STAND, 0], ...feetW([0.13, 0.08, 0]), ...hands([0.1, -0.6, 0.12]), ...elbows([1, 0, -0.3]) },
    { pel: [0, STAND, 0], ...feetW([0.13, 0.08, 0]), ...hands([0.11, -0.1, 0.14]), ...elbows([1, 0.6, -0.2]) },
    [0.3, 1.0, 0.3, 1.3],
  ),
};
// Reverse pec deck: chest against the pad, arms open out to the sides.
const reversePecDeck: Motion = {
  view: 20,
  box: [0, SEAT_Y / 2, 0, 0.4, SEAT_Y, 0.42],
  gear: [{ a: [0, 0.85, 0.3], b: [0, 1.25, 0.3], w: 0.18 }, { a: [0, 0, 0.36], b: [0, 1.25, 0.36], w: 0.05 }, ...handles([0.14, 1.32, 0.42]), ...pair([0.14, 1.32, 0.42], [0.14, 1.45, 0.38])],
  keys: two(
    { pel: [0, SEAT_Y + 0.09, -0.04], cr: [6], ...feetW([0.17, 0.08, 0.3]), ...knees([0.3, 0, 1]), ...hands([0.1, -0.06, 0.5]), ...elbows([1, 0, -0.4]) },
    { pel: [0, SEAT_Y + 0.09, -0.04], cr: [6], ...feetW([0.17, 0.08, 0.3]), ...knees([0.3, 0, 1]), ...hands([0.7, -0.04, 0.04]), ...elbows([0.4, 0, -1]) },
    [0.2, 1.1, 0.4, 1.3],
  ),
};

// ---------- arms ----------
const STANDING: Pose = { pel: [0, STAND, 0], ...feetW([0.13, 0.08, 0]) };
const curlKeys = (base: Pose, w: number): Key[] =>
  two({ ...base, ...hands([w, -0.56, 0.1]), ...elbows([0, -1, -0.3]) }, { ...base, ...hands([w, -0.12, 0.24]), ...elbows([0, -1, -0.3]) }, [0.2, 1.0, 0.3, 1.3]);
const ezCurl: Motion = { view: 30, bar: EZ, keys: curlKeys(STANDING, 0.19) };
const cableCurlPulley: V3 = [0, 0.12, 0.5];
const cableCurl: Motion = {
  view: 60,
  bar: { half: 0.24 },
  gear: [...tower(0.65, cableCurlPulley), { a: [0, 0, 0.65], b: [0, 1.9, 0.65] }, { a: "hands", b: cableCurlPulley, kind: "cable" }],
  keys: curlKeys(STANDING, 0.18),
};
const ropeHammerCurl: Motion = {
  view: 60,
  gear: [
    ...tower(0.65, cableCurlPulley),
    { a: [0, 0, 0.65], b: [0, 1.9, 0.65] },
    { a: "handL", b: ["hands", [0, -0.1, 0.06]], kind: "cable" },
    { a: "handR", b: ["hands", [0, -0.1, 0.06]], kind: "cable" },
    { a: ["hands", [0, -0.1, 0.06]], b: cableCurlPulley, kind: "cable" },
  ],
  keys: curlKeys(STANDING, 0.12),
};
// Preacher curl: upper arms resting on a sloped pad in front of the chest.
const preacherPad: Gear[] = [0, 1, 2].map((i) => ({ a: [0.3, 0.98 - i * 0.08, 0.1 + i * 0.08] as V3, b: [-0.3, 0.98 - i * 0.08, 0.1 + i * 0.08] as V3, w: 0.08 }));
const preacherCurl: Motion = {
  view: 75,
  bar: EZ_BARE,
  box: [0, SEAT_Y / 2, -0.05, 0.36, SEAT_Y, 0.36],
  gear: [...preacherPad, { a: [0, 0, 0.3], b: [0, 0.86, 0.22], w: 0.05 }],
  keys: two(
    { ...SEATED, cr: [10], ...hands([0.18, -0.43, 0.44]), ...elbows([0.1, -0.7, -0.7]) },
    { ...SEATED, cr: [10], ...hands([0.17, -0.06, 0.36]), ...elbows([0.1, -0.7, -0.7]) },
    [0.2, 1.1, 0.3, 1.3],
  ),
};
const inclineCurl: Motion = {
  view: 80,
  db: { at: "both", grip: "x" },
  ...inclineSeat,
  keys: two(
    { ...incline, ...hands([0.22, -0.4, -0.42]), ...elbows([0.1, 0.6, -0.8]) },
    { ...incline, ...hands([0.22, -0.2, 0.05]), ...elbows([0.1, 0.6, -0.8]) },
    [0.2, 1.1, 0.3, 1.4],
  ),
};
const concentrationCurl: Motion = {
  view: 35,
  side: "R",
  db: { at: "R", grip: "x" },
  box: [0, 0.22, -0.1, 0.5, 0.44, 0.36],
  keys: two(
    { pel: [0, 0.53, -0.1], cr: [38], head: -15, ...feetW([0.3, 0.08, 0.38]), ...knees([0.6, 0, 1]), hL: { c: [0.22, -0.48, 0.3] }, hR: { c: [-0.12, -0.55, 0.32] }, eR: [0, -0.3, -1] },
    { pel: [0, 0.53, -0.1], cr: [38], head: -15, ...feetW([0.3, 0.08, 0.38]), ...knees([0.6, 0, 1]), hL: { c: [0.22, -0.48, 0.3] }, hR: { c: [-0.14, -0.08, 0.22] }, eR: [0, -0.3, -1] },
    [0.2, 1.1, 0.3, 1.3],
  ),
};
const ropePushdown: Motion = {
  view: 70,
  gear: [
    ...tower(0.52, [0, 1.85, 0.36]),
    { a: "handL", b: ["hands", [0, 0.14, 0.04]], kind: "cable" },
    { a: "handR", b: ["hands", [0, 0.14, 0.04]], kind: "cable" },
    { a: ["hands", [0, 0.14, 0.04]], b: [0, 1.85, 0.36], kind: "cable" },
  ],
  keys: two(
    { pel: [0, STAND, 0], pr: [8], cr: [10], ...hands([0.07, -0.3, 0.3]), ...elbows([0.3, -0.4, -1]) },
    { pel: [0, STAND, 0], pr: [8], cr: [10], ...hands([0.17, -0.63, 0.16]), ...elbows([0.3, -0.4, -1]) },
    [0.2, 1.0, 0.4, 1.2],
  ),
};
const reversePushdown: Motion = {
  view: 70,
  bar: { half: 0.18 },
  gear: [...tower(0.52, [0, 1.85, 0.36]), { a: "hands", b: [0, 1.85, 0.36], kind: "cable" }],
  keys: two(
    { pel: [0, STAND, 0], pr: [8], cr: [10], ...hands([0.13, -0.32, 0.3]), ...elbows([0.3, -0.4, -1]) },
    { pel: [0, STAND, 0], pr: [8], cr: [10], ...hands([0.13, -0.62, 0.18]), ...elbows([0.3, -0.4, -1]) },
    [0.2, 1.0, 0.4, 1.2],
  ),
};
// Overhead cable extension: facing away from a high pulley, rope behind the head.
const overheadPulley: V3 = [0, 1.75, -0.55];
const overheadCableExtension: Motion = {
  view: 75,
  gear: [
    ...tower(-0.72, overheadPulley),
    { a: "handL", b: ["hands", [0, -0.05, -0.12]], kind: "cable" },
    { a: "handR", b: ["hands", [0, -0.05, -0.12]], kind: "cable" },
    { a: ["hands", [0, -0.05, -0.12]], b: overheadPulley, kind: "cable" },
  ],
  keys: two(
    { pel: [0, STAND, 0.05], pr: [12], cr: [25], fL: [0.12, 0.08, 0.38], fR: [-0.12, 0.08, -0.25], ...hands([0.07, 0.18, -0.12]), ...elbows([0.3, 1, 0.5]) },
    { pel: [0, STAND, 0.05], pr: [12], cr: [25], fL: [0.12, 0.08, 0.38], fR: [-0.12, 0.08, -0.25], ...hands([0.08, 0.4, 0.46]), ...elbows([0.3, 1, 0.5]) },
    [0.2, 1.1, 0.4, 1.3],
  ),
};
const skullCrusher: Motion = {
  view: 75,
  bar: EZ_BARE,
  box: flatBench,
  foot: [0, 0, 1],
  keys: two(
    { ...flatRig, ...hands([0.12, -0.06, 0.54]), ...elbows([0.2, -0.6, 0.8]) },
    { ...flatRig, ...hands([0.12, 0.25, 0.24]), ...elbows([0.2, -0.6, 0.8]) },
    [0.3, 1.3, 0.2, 1.1],
  ),
};
const benchDip: Motion = {
  view: 75,
  box: [0, 0.22, -0.4, 0.7, 0.44, 0.36],
  foot: [0, 1, 0.3],
  keys: two(
    { pel: [0, 0.52, -0.06], pr: [-8], ...handsW([0.2, 0.46, -0.3]), ...elbows([0.2, 0, -1]), ...feetW([0.12, 0.08, 0.72]), ...knees([0.1, 1, 0.3]) },
    { pel: [0, 0.28, -0.04], pr: [-4], ...handsW([0.2, 0.46, -0.3]), ...elbows([0.2, 0, -1]), ...feetW([0.12, 0.08, 0.72]), ...knees([0.1, 1, 0.3]) },
    [0.3, 1.1, 0.2, 1.1],
  ),
};

// ---------- legs ----------
const squatKeys = (top: Partial<Pose>, bottom: Partial<Pose>, feet: V3 = [0.16, 0.08, 0]): Key[] =>
  two(
    { pel: [0, STAND, 0], ...feetW(feet), ...top },
    { pel: [0, 0.52, -0.26], pr: [32], cr: [26], head: -10, ...feetW(feet), ...knees([0.38, 0, 1]), ...top, ...bottom },
    [0.5, 1.3, 0.25, 1.0],
  );
const frontSquat: Motion = {
  view: 45,
  bar: BARBELL,
  keys: squatKeys({ ...hands([0.21, 0.0, 0.17]), ...elbows([0.3, 0.3, 1]) }, { pel: [0, 0.5, -0.2], pr: [25], cr: [14], head: -5 }, [0.17, 0.08, 0]),
};
const smithSquat: Motion = {
  view: 50,
  bar: BARBELL,
  gear: smithRails(-0.06),
  keys: two(
    { pel: [0, STAND - 0.02, -0.02], ...feetW([0.17, 0.08, 0.16]), ...smithHands(0.3, 1.47, -0.06), ...elbows([0.5, -1, -0.5]) },
    { pel: [0, 0.56, -0.12], pr: [28], cr: [12], head: -5, ...feetW([0.17, 0.08, 0.16]), ...knees([0.38, 0, 1]), ...smithHands(0.3, 1.04, -0.06), ...elbows([0.5, -1, -0.5]) },
    [0.5, 1.3, 0.25, 1.0],
  ),
};
// Hack squat: back on a pad that slides down an angled track, feet on a platform.
const HACK: V3 = [0, 0.9, -0.44];
const hackPel = (d: number): V3 => [0, 0.98 - HACK[1] * d, -0.1 - HACK[2] * d];
const hackSquat: Motion = {
  view: 80,
  foot: [0, 0, 1],
  gear: [
    { a: ["hips", [0, 0.08, -0.16]], b: ["hips", [0, 0.08 + 0.62 * HACK[1], -0.16 + 0.62 * HACK[2]]], w: 0.16 },
    ...pair([0.32, 0.05, 0.2], [0.32, 1.95, -0.73]),
    { a: [0.3, 0.04, 0.38], b: [-0.3, 0.04, 0.38], w: 0.08 },
    { a: [0.3, 0.1, 0.05], b: [-0.3, 0.1, 0.05], w: 0.04 },
  ],
  keys: two(
    { pel: hackPel(0), pr: [-12], cr: [-22], ...feetW([0.16, 0.14, 0.32]), ...handsP([0.32, 0.5, -0.05]), ...elbows([1, 0, -0.5]) },
    { pel: hackPel(0.46), pr: [-12], cr: [-22], ...feetW([0.16, 0.14, 0.32]), ...knees([0.35, 0, 1]), ...handsP([0.32, 0.5, -0.05]), ...elbows([1, 0, -0.5]) },
    [0.4, 1.3, 0.25, 1.0],
  ),
};
const sumoSquat: Motion = {
  view: 30,
  db: { at: "one", axis: [0, 1, 0] },
  foot: [0.5, 0, 1],
  keys: two(
    { pel: [0, STAND - 0.04, 0], fL: [0.32, 0.08, 0], fR: [-0.32, 0.08, 0], ...hands([0.05, -0.58, 0.12]) },
    { pel: [0, 0.56, -0.06], pr: [14], cr: [10], fL: [0.32, 0.08, 0], fR: [-0.32, 0.08, 0], ...knees([1, 0, 0.6]), ...hands([0.05, -0.58, 0.16]) },
    [0.4, 1.3, 0.3, 1.0],
  ),
};
const jumpSquat: Motion = {
  view: 50,
  keys: [
    { pose: { pel: [0, STAND, 0], ...feetW([0.16, 0.08, 0]), ...hands([0.21, -0.55, 0.05]) }, hold: 0.2, move: 0.8, effort: 0 },
    { pose: { pel: [0, 0.56, -0.24], pr: [32], cr: [30], head: -10, ...feetW([0.16, 0.08, 0]), ...knees([0.38, 0, 1]), ...hands([0.2, -0.45, -0.2]) }, hold: 0.1, move: 0.35 },
    { pose: { pel: [0, 1.2, 0], ...feetW([0.16, 0.34, -0.02]), ...toesW([0.16, 0.22, 0.12]), ...hands([0.24, 0.1, 0.2]), ...elbows([0.5, -1, 0]) }, move: 0.35 },
    { pose: { pel: [0, 0.8, -0.1], pr: [16], cr: [14], ...feetW([0.16, 0.08, 0]), ...knees([0.38, 0, 1]), ...hands([0.21, -0.5, 0.1]) }, move: 0.6, effort: 0.4 },
  ],
};
const wallSit: Motion = {
  view: 75,
  rest: 0.8,
  box: [0, 1.0, -0.3, 1.2, 2.0, 0.08],
  keys: [
    { pose: { pel: [0, 0.52, -0.09], cr: [-2], ...feetW([0.14, 0.08, 0.44]), ...knees([0.3, 0, 1]), ...handsP([0.2, 0.0, 0.28]) }, hold: 0.8, move: 1.6 },
    { pose: { pel: [0, 0.515, -0.09], cr: [-2], ...feetW([0.14, 0.08, 0.44]), ...knees([0.3, 0, 1]), ...handsP([0.2, 0.0, 0.28]) }, hold: 0.8, move: 1.6 },
  ],
};
const bulgarianSplitSquat: Motion = {
  view: 80,
  db: { at: "both", grip: "n" },
  box: [0, 0.22, -0.72, 0.5, 0.44, 0.36],
  side: "L",
  keys: two(
    { pel: [0, 0.88, -0.14], pr: [6], ...hands([0.23, -0.56, 0.02]), fL: [0.12, 0.08, 0.26], fR: [-0.12, 0.5, -0.66], tR: [-0.12, 0.45, -0.56], kR: [0, -0.3, 1] },
    { pel: [0, 0.55, -0.16], pr: [14], ...hands([0.23, -0.56, 0.06]), fL: [0.12, 0.08, 0.26], fR: [-0.12, 0.5, -0.66], tR: [-0.12, 0.45, -0.56], kR: [0, -1, 0.4] },
    [0.4, 1.2, 0.25, 1.0],
  ),
};
// Shown as alternating forward lunges, so the loop doesn't jump back to where it started.
const lungeStand: Pose = { pel: [0, STAND, 0], ...feetW([0.11, 0.08, 0]), ...hands([0.23, -0.56, 0.02]) };
const forwardLunge = (s: 1 | -1): Pose => ({
  pel: [0, 0.52, 0.37],
  pr: [6],
  ...hands([0.23, -0.56, 0.02]),
  [s > 0 ? "fL" : "fR"]: [0.11 * s, 0.08, 0.6],
  [s > 0 ? "fR" : "fL"]: [-0.11 * s, 0.2, -0.05],
  [s > 0 ? "tR" : "tL"]: [-0.11 * s, 0.01, 0.08],
  [s > 0 ? "kR" : "kL"]: [0, -0.4, 1],
});
const walkingLunge: Motion = {
  view: 80,
  db: { at: "both", grip: "n" },
  keys: [
    { pose: lungeStand, hold: 0.3, move: 1.0 },
    { pose: forwardLunge(1), hold: 0.25, move: 1.0, effort: [1, 0.5] },
    { pose: lungeStand, hold: 0.3, move: 1.0, effort: 0 },
    { pose: forwardLunge(-1), hold: 0.25, move: 1.0, effort: [0.5, 1] },
  ],
};
const lateralLungeBottom = (s: 1 | -1): Pose => ({
  pel: [0.36 * s, 0.6, -0.12],
  pr: [32],
  cr: [30],
  head: -10,
  ...hands([0.06, -0.3, 0.4]),
  ...elbows([0.5, -1, 0]),
  [s > 0 ? "fL" : "fR"]: [0.58 * s, 0.08, 0.02],
  [s > 0 ? "fR" : "fL"]: [-0.12 * s, 0.08, 0],
  [s > 0 ? "kL" : "kR"]: [0.3 * s, 0, 1],
});
const lateralStand: Pose = { pel: [0, STAND, 0], ...feetW([0.12, 0.08, 0]), ...hands([0.06, -0.3, 0.4]), ...elbows([0.5, -1, 0]) };
const lateralLunge: Motion = {
  view: 15,
  keys: [
    { pose: lateralStand, hold: 0.3, move: 1.0 },
    { pose: lateralLungeBottom(1), hold: 0.3, move: 1.0, effort: [1, 0.4] },
    { pose: lateralStand, hold: 0.3, move: 1.0, effort: 0 },
    { pose: lateralLungeBottom(-1), hold: 0.3, move: 1.0, effort: [0.4, 1] },
  ],
};
const singleLegRdl: Motion = {
  view: 80,
  db: { at: "both", grip: "n" },
  side: "L",
  keys: two(
    { pel: [0, STAND, 0], fL: [0.11, 0.08, 0], fR: [-0.11, 0.14, -0.08], ...hands([0.21, -0.56, 0.06]) },
    { pel: [0, 0.88, -0.06], pr: [78], head: -20, fL: [0.11, 0.08, 0], kL: [0.1, 0, 1], fR: [-0.12, 0.84, -0.76], tR: [-0.12, 0.72, -0.78], kR: [0, -1, 0], ...handsW([0.14, 0.32, 0.3]) },
    [0.4, 1.5, 0.3, 1.2],
  ),
};
// Hip thrust: upper back on a bench edge, bar across the hips.
const hipThrustBench: Box = [0, 0.21, -0.62, 1.0, 0.42, 0.36];
const hipThrust: Motion = {
  view: 80,
  bar: BARBELL,
  box: hipThrustBench,
  foot: [0, 0, 1],
  keys: two(
    { pel: [0, 0.22, 0.0], pr: [-55], cr: [-62], head: 20, ...feetW([0.17, 0.08, 0.44]), ...knees([0.35, 0.5, 1]), ...handsP([0.3, 0.08, 0.15]), ...elbows([1, 0, 0]) },
    { pel: [0, 0.54, -0.02], pr: [-95], cr: [-92], head: 25, ...feetW([0.17, 0.08, 0.44]), ...knees([0.35, 0.3, 1]), ...handsP([0.3, 0.08, 0.15]), ...elbows([1, 0, 0]) },
    [0.3, 1.0, 0.6, 1.2],
  ),
};
const singleLegBridge: Motion = {
  view: 75,
  foot: [0, 0, 1],
  mat: pushMat,
  side: "L",
  keys: two(
    { pel: [0, 0.09, 0], pr: [SUPINE], hL: { p: [0.14, 0.04, 0.15] }, hR: { p: [-0.14, 0.04, 0.15] }, ...elbows([1, 0, -0.6]), fL: [0.13, 0.08, 0.42], fR: [-0.13, 0.5, 0.6], kR: [0, 1, 0.2] },
    { pel: [0, 0.4, 0.02], pr: [-122], hL: { p: [0.14, 0.04, 0.15] }, hR: { p: [-0.14, 0.04, 0.15] }, ...elbows([1, 0, -0.6]), fL: [0.13, 0.08, 0.42], fR: [-0.13, 0.78, 0.86], kR: [0, 1, 0.2] },
    [0.4, 1.1, 0.6, 1.2],
  ),
};
// Calf raises.
const seatedCalfRaise: Motion = {
  view: 80,
  box: [0, SEAT_Y / 2, -0.05, 0.4, SEAT_Y, 0.42],
  gear: [
    { a: ["ankleL", [0.06, 0.5, -0.02]], b: ["ankleR", [-0.06, 0.5, -0.02]], w: 0.09 },
    { a: [0.25, 0.08, 0.6], b: [-0.25, 0.08, 0.6], w: 0.08 },
    { a: ["ankleL", [0.16, 0.5, -0.02]], b: [0.3, 0.6, -0.3] },
    { a: [0.3, 0, -0.3], b: [0.3, 0.6, -0.3] },
  ],
  keys: two(
    { ...SEATED, ...feetW([0.13, 0.16, 0.46]), ...toesW([0.13, 0.12, 0.6]), ...knees([0.1, 0, 1]), ...handsP([0.2, 0.1, 0.3]) },
    { ...SEATED, ...feetW([0.13, 0.26, 0.49]), ...toesW([0.13, 0.12, 0.6]), ...knees([0.1, 0, 1]), ...handsP([0.2, 0.15, 0.33]) },
    [0.3, 0.9, 0.5, 1.2],
  ),
};
const smithCalfRaise: Motion = {
  view: 75,
  bar: BARBELL,
  gear: smithRails(-0.07),
  box: [0, 0.04, 0.1, 0.6, 0.08, 0.16],
  keys: two(
    { pel: [0, STAND + 0.02, 0], ...feetW([0.11, 0.1, -0.02]), ...toesW([0.11, 0.09, 0.14]), ...onBack },
    { pel: [0, STAND + 0.14, 0.03], ...feetW([0.11, 0.22, 0.02]), ...toesW([0.11, 0.09, 0.14]), ...onBack },
    [0.3, 0.9, 0.5, 1.2],
  ),
};
// Hip abduction and adduction machines: seated, knees bent, pads on the knees.
const hipMachine = (inside: boolean): Motion => {
  const pad = (s: 1 | -1): Gear => ({ a: [s > 0 ? "ankleL" : "ankleR", [0.07 * s * (inside ? -1 : 1), 0.26, -0.08]], b: [s > 0 ? "ankleL" : "ankleR", [0.07 * s * (inside ? -1 : 1), 0.42, -0.2]], w: 0.11 });
  const narrow = { fL: [0.12, 0.34, 0.5] as V3, fR: [-0.12, 0.34, 0.5] as V3, ...knees([0, 0.3, 1]) };
  const wide = { fL: [0.4, 0.34, 0.46] as V3, fR: [-0.4, 0.34, 0.46] as V3, ...knees([0.4, 0.3, 1]) };
  const base = { ...SEATED, cr: [-12] as [number], ...handsP([0.24, 0.05, 0.1]) };
  return {
    view: 15,
    ...seatUpright,
    gear: [
      ...seatUpright.gear,
      pad(1),
      pad(-1),
      { a: ["ankleL", [0, 0.27, -0.1]], b: [0.05, 0.35, 0.22] },
      { a: ["ankleR", [0, 0.27, -0.1]], b: [-0.05, 0.35, 0.22] },
      { a: [0.25, 0.3, 0.5], b: [-0.25, 0.3, 0.5], w: 0.06 },
    ],
    keys: two({ ...base, ...(inside ? wide : narrow) }, { ...base, ...(inside ? narrow : wide) }, [0.3, 1.0, 0.4, 1.2]),
  };
};
const lyingLegCurl: Motion = {
  view: 85,
  box: [0, 0.27, 0.2, 0.36, 0.54, 1.3],
  gear: [
    { a: ["ankleL", [0.06, 0.07, -0.02]], b: ["ankleR", [-0.06, 0.07, -0.02]], w: 0.09 },
    { a: ["ankleL", [0.2, 0.07, -0.02]], b: [0.25, 0.6, -0.45] },
    { a: [0.25, 0, -0.45], b: [0.25, 0.6, -0.45] },
  ],
  foot: [0, -0.4, -1],
  keys: two(
    { pel: [0, 0.68, -0.05], pr: [90], cr: [84], head: -15, ...handsW([0.22, 0.52, 0.86]), ...elbows([0.5, -0.3, -1]), ...feetW([0.1, 0.66, -0.9]), ...knees([0.1, -1, 0]) },
    { pel: [0, 0.68, -0.05], pr: [90], cr: [84], head: -15, ...handsW([0.22, 0.52, 0.86]), ...elbows([0.5, -0.3, -1]), ...feetW([0.1, 1.06, -0.42]), ...knees([0.1, -1, 0]) },
    [0.3, 1.0, 0.4, 1.3],
  ),
};
const kickbackPulley: V3 = [0, 0.12, 0.58];
const cableKickback: Motion = {
  view: 85,
  side: "R",
  gear: [...tower(0.72, kickbackPulley), { a: [0, 0, 0.72], b: [0, 1.9, 0.72] }, { a: "ankleR", b: kickbackPulley, kind: "cable" }],
  keys: two(
    { pel: [0, 0.9, 0], pr: [30], cr: [34], fL: [0.11, 0.08, 0.02], fR: [-0.11, 0.16, 0.06], ...handsW([0.18, 1.12, 0.66]), ...elbows([0.5, -0.5, -1]) },
    { pel: [0, 0.9, 0], pr: [30], cr: [34], fL: [0.11, 0.08, 0.02], fR: [-0.11, 0.56, -0.62], kR: [0, -0.4, 1], ...handsW([0.18, 1.12, 0.66]), ...elbows([0.5, -0.5, -1]) },
    [0.2, 1.0, 0.4, 1.2],
  ),
};

// ---------- kettlebell ----------
const kbSwing: Motion = {
  view: 80,
  db: { at: "one", bell: "hang" },
  keys: [
    { pose: { pel: [0, 0.8, -0.2], pr: [62], head: -20, ...feetW([0.18, 0.08, 0]), ...knees([0.3, 0, 1]), ...handsW([0.05, 0.52, -0.06]), ...elbows([0.3, 0, -1]) }, hold: 0.1, move: 0.55, effort: 0.3 },
    { pose: { pel: [0, STAND, 0], ...feetW([0.18, 0.08, 0]), ...hands([0.05, -0.12, 0.56]), ...elbows([0.3, 0, -1]) }, hold: 0.15, move: 0.6, effort: 1 },
  ],
};
const kbGobletSquat: Motion = {
  view: 60,
  db: { at: "one", bell: "down" },
  keys: squatKeys({ ...hands([0.06, -0.2, 0.22]), ...elbows([0.2, -1, 0.3]) }, {}),
};
const kbDeadlift: Motion = {
  view: 75,
  db: { at: "one", bell: "hang" },
  keys: two(
    { pel: [0, 0.66, -0.24], pr: [55], head: -25, ...feetW([0.18, 0.08, 0]), ...knees([0.3, 0, 1]), ...handsW([0.05, 0.28, 0.06]), ...elbows([0.3, 0, -1]) },
    { pel: [0, STAND, 0], ...feetW([0.18, 0.08, 0]), ...handsW([0.05, 0.72, 0.08]), ...elbows([0.3, 0, -1]) },
    [0.4, 1.3, 0.4, 1.2],
  ),
};
const kbPress: Motion = {
  view: 20,
  side: "R",
  db: { at: "R", bell: "down" },
  keys: two(
    { pel: [0, STAND, 0], ...feetW([0.13, 0.08, 0]), hR: { c: [-0.17, -0.04, 0.14] }, eR: [-0.2, -1, 0.3] },
    { pel: [0, STAND, 0], ...feetW([0.13, 0.08, 0]), hR: { c: [-0.22, 0.52, 0.02] }, eR: [-1, -0.2, 0] },
    [0.3, 1.0, 0.3, 1.3],
  ),
};

// ---------- core ----------
const coreMat: [number, number, number, number] = [0, -0.15, 0.7, 1.9];
const hangBase = { pel: [0, 1.08, -0.04] as V3, pr: [-4] as [number], ...handsW([0.33, BAR_Y - 0.04, 0]), ...elbows([1, -0.2, 0]) };
const hangingLegRaise: Motion = {
  view: 80,
  gear: pullBar,
  keys: two(
    { ...hangBase, ...feetW([0.1, 0.2, -0.02]) },
    { ...hangBase, pel: [0, 1.12, -0.08], pr: [-30], ...feetW([0.1, 1.1, 0.78]), ...knees([0.1, 0.4, 1]) },
    [0.3, 1.3, 0.3, 1.2],
  ),
};
const hangingKneeRaise: Motion = {
  view: 80,
  gear: pullBar,
  keys: two(
    { ...hangBase, ...feetW([0.1, 0.2, -0.02]) },
    { ...hangBase, pel: [0, 1.12, -0.06], pr: [-22], ...feetW([0.1, 0.84, 0.1]), ...knees([0.1, 0.4, 1]) },
    [0.3, 1.1, 0.3, 1.1],
  ),
};
const lying: Pose = { pel: [0, 0.09, 0], pr: [SUPINE], hL: { p: [0.18, 0.02, 0.05] }, hR: { p: [-0.18, 0.02, 0.05] }, ...elbows([1, 0, -0.6]) };
const lyingLegRaise: Motion = {
  view: 75,
  mat: coreMat,
  foot: [0, 1, 0],
  keys: two({ ...lying, ...feetW([0.09, 0.16, 0.86]) }, { ...lying, ...feetW([0.09, 0.9, 0.16]), ...knees([0, 1, 0.3]) }, [0.3, 1.3, 0.3, 1.2]),
};
const flutterKicks: Motion = {
  view: 70,
  mat: coreMat,
  foot: [0, 1, 0.6],
  rest: 0.6,
  keys: [
    { pose: { ...lying, head: 15, cr: [-80], fL: [0.09, 0.42, 0.82], fR: [-0.09, 0.2, 0.86] }, move: 0.35 },
    { pose: { ...lying, head: 15, cr: [-80], fL: [0.09, 0.2, 0.86], fR: [-0.09, 0.42, 0.82] }, move: 0.35 },
  ],
};
const hollowHold: Motion = {
  view: 75,
  mat: coreMat,
  rest: 0.8,
  foot: [0, 1, 0.6],
  keys: [
    { pose: { pel: [0, 0.09, 0], pr: [SUPINE], cr: [-68], head: 12, ...hands([0.12, 0.5, 0.12]), ...elbows([1, 0, -0.4]), ...feetW([0.07, 0.3, 0.86]) }, hold: 0.8, move: 1.6 },
    { pose: { pel: [0, 0.09, 0], pr: [SUPINE], cr: [-69], head: 12, ...hands([0.12, 0.5, 0.12]), ...elbows([1, 0, -0.4]), ...feetW([0.07, 0.29, 0.86]) }, hold: 0.8, move: 1.6 },
  ],
};
const sitUp: Motion = {
  view: 75,
  mat: coreMat,
  foot: [0, 0, 1],
  keys: two(
    { pel: [0, 0.09, 0], pr: [SUPINE], ...feetW([0.13, 0.08, 0.42]), ...hands([0.1, -0.1, 0.18]), ...elbows([1, -0.3, 0]) },
    { pel: [0, 0.09, 0], pr: [-40], cr: [-5], head: 5, ...feetW([0.13, 0.08, 0.42]), ...hands([0.1, -0.1, 0.18]), ...elbows([1, -0.3, 0]) },
    [0.3, 1.2, 0.3, 1.2],
  ),
};
const vUp: Motion = {
  view: 80,
  mat: coreMat,
  foot: [0, 1, 0.6],
  keys: two(
    { pel: [0, 0.09, 0], pr: [SUPINE], ...hands([0.12, 0.55, 0.0]), ...elbows([1, 0, -0.4]), ...feetW([0.09, 0.1, 0.86]) },
    { pel: [0, 0.09, 0], pr: [-25], cr: [-40], ...hands([0.1, -0.1, 0.55]), ...elbows([1, 0, -0.4]), ...feetW([0.09, 0.74, 0.58]) },
    [0.3, 1.0, 0.3, 1.1],
  ),
};
// Cable crunch: kneeling under a high pulley, rope held by the head.
const crunchPulley: V3 = [0, 2.0, 0.3];
const kneel = { ...feetW([0.13, 0.08, -0.44]), ...toesW([0.13, 0.01, -0.56]), ...knees([0.1, -1, 0.4]) };
const cableCrunch: Motion = {
  view: 80,
  gear: [
    ...tower(0.5, crunchPulley),
    { a: "handL", b: ["hands", [0, 0.06, 0.04]], kind: "cable" },
    { a: "handR", b: ["hands", [0, 0.06, 0.04]], kind: "cable" },
    { a: ["hands", [0, 0.06, 0.04]], b: crunchPulley, kind: "cable" },
  ],
  keys: two(
    { pel: [0, 0.5, 0], pr: [8], cr: [12], ...kneel, ...hands([0.1, 0.06, 0.16]), ...elbows([1, -0.5, 0.3]) },
    { pel: [0, 0.5, -0.02], pr: [22], cr: [78], head: -10, ...kneel, ...hands([0.1, 0.06, 0.16]), ...elbows([1, -0.5, 0.3]) },
    [0.2, 1.0, 0.4, 1.2],
  ),
};
const abWheel: Motion = {
  view: 80,
  mat: coreMat,
  foot: [0, -0.2, -1],
  gear: [
    { a: ["handL", [0.02, -0.06, 0]], b: ["handR", [-0.02, -0.06, 0]], w: 0.03, kind: "metal" },
    { a: ["hands", [0.05, -0.06, 0]], b: ["hands", [-0.05, -0.06, 0]], w: 0.12, kind: "metal" },
  ],
  keys: two(
    { pel: [0, 0.5, -0.06], pr: [32], cr: [62], head: -15, ...kneel, ...handsW([0.09, 0.12, 0.42]), ...elbows([0.3, -1, -0.2]) },
    { pel: [0, 0.3, 0.04], pr: [72], cr: [80], head: -10, ...kneel, ...handsW([0.09, 0.12, 1.02]), ...elbows([0.3, -1, -0.2]) },
    [0.2, 1.4, 0.3, 1.3],
  ),
};
const plankTop = { pel: [0, 0.44, -0.03] as V3, pr: [71] as [number], ...handsW([0.2, 0.04, 0.52]), ...elbows([0.3, -0.7, -0.4]) };
// Hips a little higher than a still plank, so the driving knee clears the floor.
const climberTop = { ...plankTop, pel: [0, 0.5, -0.03] as V3, pr: [66] as [number] };
const mountainClimbers: Motion = {
  view: 75,
  mat: coreMat,
  foot: [0, -1, 0],
  rest: 0.5,
  keys: [
    { pose: { ...climberTop, fL: [0.1, 0.2, 0.2], tL: [0.1, 0.1, 0.3], kL: [0.2, 1, 0.3], fR: [-0.1, 0.15, -0.85], tR: [-0.1, 0.01, -0.78] }, hold: 0.05, move: 0.35, effort: [1, 0.5] },
    { pose: { ...climberTop, fR: [-0.1, 0.2, 0.2], tR: [-0.1, 0.1, 0.3], kR: [-0.2, 1, 0.3], fL: [0.1, 0.15, -0.85], tL: [0.1, 0.01, -0.78] }, hold: 0.05, move: 0.35, effort: [0.5, 1] },
  ],
};
const birdDogBase: Pose = {
  pel: [0, 0.55, -0.15],
  pr: [90],
  head: -15,
  ...handsW([0.17, 0.04, 0.4]),
  ...elbows([0.2, -0.3, -1]),
  ...feetW([0.13, 0.08, -0.52]),
  ...toesW([0.13, 0.01, -0.64]),
  ...knees([0.1, -1, 0]),
};
const birdDog: Motion = {
  view: 75,
  mat: coreMat,
  rest: 0.3,
  keys: [
    { pose: birdDogBase, hold: 0.3, move: 1.1 },
    { pose: { ...birdDogBase, hR: { c: [-0.2, 0.55, 0.0] }, eR: [-1, 0, -0.4], fL: [0.12, 0.55, -1.0], kL: [0.1, -1, 0], tL: [0.12, 0.5, -1.13] }, hold: 0.6, move: 1.1, effort: [1, 0.6] },
    { pose: birdDogBase, hold: 0.3, move: 1.1, effort: 0 },
    { pose: { ...birdDogBase, hL: { c: [0.2, 0.55, 0.0] }, eL: [1, 0, -0.4], fR: [-0.12, 0.55, -1.0], kR: [-0.1, -1, 0], tR: [-0.12, 0.5, -1.13] }, hold: 0.6, move: 1.1, effort: [0.6, 1] },
  ],
};
// Pallof press: standing side-on to a cable at chest height, pressing straight out and holding.
const pallofPulley: V3 = [0.78, 1.18, 0.1];
const pallofPress: Motion = {
  view: 10,
  rest: 0.4,
  gear: [{ a: [0.9, 0, 0.1], b: [0.9, 1.9, 0.1] }, { a: [0.9, 1.18, 0.1], b: pallofPulley }, { a: "hands", b: pallofPulley, kind: "cable" }],
  keys: two(
    { pel: [0, 0.9, 0], ...feetW([0.2, 0.08, 0]), ...knees([0.3, 0, 1]), ...hands([0.0, -0.25, 0.16]), ...elbows([0.6, -1, 0]) },
    { pel: [0, 0.9, 0], ...feetW([0.2, 0.08, 0]), ...knees([0.3, 0, 1]), ...hands([0.0, -0.2, 0.55]), ...elbows([0.6, -1, 0]) },
    [0.2, 1.0, 1.0, 1.0],
  ),
};
const chopPulley: V3 = [-0.8, 1.95, 0.05];
const woodchop: Motion = {
  view: 15,
  gear: [{ a: [-0.9, 0, 0.05], b: [-0.9, 2.05, 0.05] }, { a: [-0.9, 1.95, 0.05], b: chopPulley }, { a: "hands", b: chopPulley, kind: "cable" }],
  keys: two(
    { pel: [0, 0.9, 0], cr: [0, 0, 8, -30], ...feetW([0.24, 0.08, 0]), ...knees([0.3, 0, 1]), ...hands([-0.3, 0.3, 0.38]), ...elbows([0.3, -1, -0.2]) },
    { pel: [0, 0.86, 0], pr: [10], cr: [20, 0, -8, 35], ...feetW([0.24, 0.08, 0]), ...knees([0.3, 0, 1]), ...hands([0.3, -0.55, 0.38]), ...elbows([0.3, -1, -0.2]) },
    [0.2, 0.9, 0.3, 1.2],
  ),
};

// ---------- cardio ----------
const ROWER_Y = 0.3;
const rowingMachine: Motion = {
  view: 80,
  bar: { half: 0.2 },
  foot: [0, 0.5, 1],
  rest: 0.2,
  gear: [
    { a: [0, 0.16, -0.9], b: [0, 0.16, 1.05], w: 0.06 },
    { a: [0, 0, -0.9], b: [0, 0.16, -0.9], w: 0.05 },
    { a: ["hips", [0.12, -0.12, 0.02]], b: ["hips", [-0.12, -0.12, 0.02]], w: 0.13 },
    { a: [0.2, 0.3, 0.78], b: [-0.2, 0.3, 0.78], w: 0.12 },
    { a: [0, 0.5, 1.02], b: [0, 0.5, 1.12], w: 0.36 },
    { a: "hands", b: [0, 0.52, 0.96], kind: "cable" },
  ],
  keys: [
    { pose: { pel: [0, ROWER_Y + 0.09, 0.3], pr: [20], cr: [28], head: -5, ...feetW([0.12, 0.36, 0.76]), ...knees([0.15, 0.6, 1]), ...hands([0.2, -0.36, 0.55]), ...elbows([0.3, 0, -1]) }, move: 0.7, effort: 0.3 },
    { pose: { pel: [0, ROWER_Y + 0.09, -0.24], pr: [-6], cr: [-8], ...feetW([0.12, 0.36, 0.76]), ...knees([0.15, 0.6, 1]), ...hands([0.2, -0.38, 0.5]), ...elbows([0.3, 0, -1]) }, move: 0.35, effort: 1 },
    { pose: { pel: [0, ROWER_Y + 0.09, -0.3], pr: [-15], cr: [-22], ...feetW([0.12, 0.36, 0.76]), ...knees([0.15, 0.6, 1]), ...hands([0.21, -0.36, 0.17]), ...elbows([0.5, 0, -1]) }, hold: 0.1, move: 1.0, effort: 0.8 },
  ],
};
const jackOut: Pose = { pel: [0, STAND - 0.04, 0], ...feetW([0.34, 0.08, 0]), ...knees([0.6, 0, 1]), ...hands([0.42, 0.46, 0.02]), ...elbows([1, -0.3, -0.2]) };
const jackIn: Pose = { pel: [0, STAND, 0], ...feetW([0.11, 0.08, 0]), ...hands([0.24, -0.56, 0.03]), ...elbows([0.5, 0, -1]) };
const jumpingJacks: Motion = {
  view: 15,
  rest: 0.4,
  keys: [
    { pose: jackIn, move: 0.3, effort: 0.4 },
    { pose: { ...jackIn, pel: [0, STAND + 0.08, 0], ...feetW([0.22, 0.18, 0]), ...hands([0.66, -0.14, 0.04]), ...elbows([0.3, -1, -0.4]) }, move: 0.15, effort: 0.7 },
    { pose: jackOut, move: 0.3, effort: 1 },
    { pose: { ...jackIn, pel: [0, STAND + 0.08, 0], ...feetW([0.22, 0.18, 0]), ...hands([0.66, -0.14, 0.04]), ...elbows([0.3, -1, -0.4]) }, move: 0.15, effort: 0.7 },
  ],
};
const ropeAt = (y: number): Gear[] => [
  { a: "handL", b: ["toeL", [0.08, y, 0.25]], kind: "cable" },
  { a: ["toeL", [0.08, y, 0.25]], b: ["toeR", [-0.08, y, 0.25]], kind: "cable" },
  { a: ["toeR", [-0.08, y, 0.25]], b: "handR", kind: "cable" },
];
const jumpRope: Motion = {
  view: 35,
  rest: 0.4,
  gear: ropeAt(-0.06),
  keys: [
    { pose: { pel: [0, STAND - 0.03, 0], ...feetW([0.1, 0.09, 0]), ...toesW([0.1, 0.01, 0.13]), ...hands([0.36, -0.5, 0.14]), ...elbows([0.5, 0, -1]) }, move: 0.22, effort: 0.6 },
    { pose: { pel: [0, STAND + 0.06, 0], ...feetW([0.1, 0.18, 0]), ...toesW([0.1, 0.06, 0.12]), ...hands([0.36, -0.5, 0.14]), ...elbows([0.5, 0, -1]) }, move: 0.22, effort: 1 },
  ],
};

export const LIBRARY_MOTIONS: Record<string, Motion> = {
  "incline-barbell-bench-press": inclineBarbell,
  "decline-barbell-bench-press": declineBarbell,
  "close-grip-bench-press": closeGripBench,
  "dumbbell-bench-press": flatDbPress,
  "incline-dumbbell-press": inclineDbPress,
  "decline-dumbbell-press": declineDbPress,
  "dumbbell-fly": dbFly,
  "incline-dumbbell-fly": inclineDbFly,
  "dumbbell-pullover": dbPullover,
  "cable-fly-low-to-high": cableFlyLow,
  "cable-fly-mid": cableFlyMid,
  "pec-deck": pecDeck,
  "machine-chest-press": machineChestPress,
  "smith-bench-press": smithBench,
  "smith-incline-press": smithIncline,
  "chest-dip": dip(28),
  "triceps-dip": dip(0),
  "wide-pushup": widePushup,
  "diamond-pushup": diamondPushup,
  "incline-pushup": inclinePushup,
  "decline-pushup": declinePushup,
  "wide-grip-lat-pulldown": { ...widePulldown, grip: "over" },
  "close-grip-lat-pulldown": { ...closePulldown, grip: "neutral" },
  "reverse-grip-lat-pulldown": { ...reversePulldown, grip: "under" },
  "straight-arm-pulldown": straightArmPulldown,
  "wide-grip-cable-row": wideCableRow,
  "chin-up": chinUp,
  "neutral-grip-pull-up": neutralPullUp,
  "assisted-pull-up": assistedPullUp,
  "inverted-row": { ...invertedRow, grip: "over" },
  "underhand-barbell-row": { ...underhandRow, grip: "under" },
  "t-bar-row": tBarRow,
  "chest-supported-row": chestSupportedRow,
  "machine-row": machineRow,
  "face-pull": facePull,
  "barbell-rdl": barbellRdl,
  "sumo-deadlift": sumoDeadlift,
  "trap-bar-deadlift": trapBarDeadlift,
  "good-morning": goodMorning,
  "back-extension": backExtension,
  "barbell-shrug": shrug(false),
  "dumbbell-shrug": shrug(true),
  superman,
  "seated-dumbbell-press": seatedDbPress,
  "machine-shoulder-press": machineShoulderPress,
  "smith-shoulder-press": smithShoulderPress,
  "arnold-press": arnoldPress,
  "front-raise": frontRaise,
  "cable-lateral-raise": cableLateralRaise,
  "upright-row": uprightRow,
  "reverse-pec-deck": reversePecDeck,
  "ez-bar-curl": ezCurl,
  "cable-curl": cableCurl,
  "rope-hammer-curl": ropeHammerCurl,
  "preacher-curl": preacherCurl,
  "incline-dumbbell-curl": inclineCurl,
  "concentration-curl": concentrationCurl,
  "rope-pushdown": { ...ropePushdown, grip: "neutral" },
  "reverse-grip-pushdown": { ...reversePushdown, grip: "under" },
  "overhead-cable-extension": overheadCableExtension,
  "skull-crusher": skullCrusher,
  "bench-dip": benchDip,
  "front-squat": frontSquat,
  "smith-squat": smithSquat,
  "hack-squat": hackSquat,
  "sumo-squat": sumoSquat,
  "jump-squat": jumpSquat,
  "wall-sit": wallSit,
  "bulgarian-split-squat": bulgarianSplitSquat,
  "walking-lunge": walkingLunge,
  "lateral-lunge": lateralLunge,
  "single-leg-rdl": singleLegRdl,
  "hip-thrust": hipThrust,
  "single-leg-glute-bridge": singleLegBridge,
  "seated-calf-raise": seatedCalfRaise,
  "smith-calf-raise": smithCalfRaise,
  "hip-abduction": hipMachine(false),
  "hip-adduction": hipMachine(true),
  "lying-leg-curl": lyingLegCurl,
  "cable-kickback": cableKickback,
  "kettlebell-swing": kbSwing,
  "kettlebell-goblet-squat": kbGobletSquat,
  "kettlebell-deadlift": kbDeadlift,
  "kettlebell-press": kbPress,
  "hanging-leg-raise": hangingLegRaise,
  "hanging-knee-raise": hangingKneeRaise,
  "lying-leg-raise": lyingLegRaise,
  "flutter-kicks": flutterKicks,
  "hollow-hold": hollowHold,
  "sit-up": sitUp,
  "v-up": vUp,
  "cable-crunch": cableCrunch,
  "ab-wheel-rollout": abWheel,
  "mountain-climbers": mountainClimbers,
  "bird-dog": birdDog,
  "pallof-press": pallofPress,
  "cable-woodchop": woodchop,
  "rowing-machine": rowingMachine,
  "jumping-jacks": jumpingJacks,
  "jump-rope": jumpRope,
};
