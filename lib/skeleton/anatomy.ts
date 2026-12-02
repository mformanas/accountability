// Poses the anatomical figure (public/anatomy/figure.bin) from the exercise rig's joints.
// Each vertex of the scanned figure is weighted to a few bones; here every bone gets the matrix that
// carries it from the figure's rest pose to the rig's current pose. Pure maths, no WebGL.

import { cycleLength, holdsAt, jointsAt, type Grip, type Joints, type Motion, type V3 } from "./rig";

/** Rest-pose joint positions of the figure (left side; the right side mirrors x). Read from the file header. */
export type Rest = {
  pel: V3;
  L1: V3;
  N: V3;
  neckTop: V3;
  head: V3;
  shoulder: V3;
  elbow: V3;
  wrist: V3;
  knuckle: V3;
  hip: V3;
  knee: V3;
  ankle: V3;
  toe: V3;
};

/** Bone order, matching the file. */
export const BONES = [
  "pelvis", "spine", "chest", "neck", "head",
  "upperArmL", "foreArmL", "foreTwistL", "handL",
  "upperArmR", "foreArmR", "foreTwistR", "handR",
  "thighL", "shinL", "footL",
  "thighR", "shinR", "footR",
] as const;

// 3x3 rotations as columns [x, y, z].
type M3 = [V3, V3, V3];
type Fr = { o: V3; r: M3; len?: number };

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V3): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const mir = (v: V3): V3 => [-v[0], v[1], v[2]];
const I: M3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const apply = (r: M3, v: V3): V3 => add(add(mul(r[0], v[0]), mul(r[1], v[1])), mul(r[2], v[2]));
const compose = (a: M3, b: M3): M3 => [apply(a, b[0]), apply(a, b[1]), apply(a, b[2])];

/** A frame whose y runs along `along` and whose z leans toward `toward`. */
function limbFrame(o: V3, along: V3, toward: V3): M3 {
  const y = norm(along);
  let z = sub(toward, mul(y, dot(toward, y)));
  if (len(z) < 1e-5) z = Math.abs(y[1]) < 0.9 ? cross([0, 1, 0], y) : cross([1, 0, 0], y);
  z = norm(z);
  return [cross(y, z), y, z];
}

/** Rotation about a unit axis. */
function axisAngle(ax: V3, a: number): M3 {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const t = 1 - c;
  const [x, y, z] = ax;
  return [
    [t * x * x + c, t * x * y + s * z, t * x * z - s * y],
    [t * x * y - s * z, t * y * y + c, t * y * z + s * x],
    [t * x * z + s * y, t * y * z - s * x, t * z * z + c],
  ];
}

/** The smallest rotation taking unit vector a to unit vector b. */
function between(a: V3, b: V3): M3 {
  const c = Math.max(-1, Math.min(1, dot(a, b)));
  let ax = cross(a, b);
  if (len(ax) < 1e-6) return c > 0 ? I : axisAngle(norm(Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0])), Math.PI);
  ax = norm(ax);
  return axisAngle(ax, Math.acos(c));
}

/** Rotation half way between two frames. */
const halfway = (a: M3, b: M3): M3 => blend(a, b, 0.5);

/** Rotation a fraction t of the way from frame a to frame b (normalised lerp of quaternions). */
function blend(a: M3, b: M3, t: number): M3 {
  const q = (m: M3) => {
    const [[m00, m10, m20], [m01, m11, m21], [m02, m12, m22]] = m;
    const tr = m00 + m11 + m22;
    let w, x, y, z;
    if (tr > 0) {
      const s = Math.sqrt(tr + 1) * 2;
      w = 0.25 * s, x = (m21 - m12) / s, y = (m02 - m20) / s, z = (m10 - m01) / s;
    } else if (m00 > m11 && m00 > m22) {
      const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
      w = (m21 - m12) / s, x = 0.25 * s, y = (m01 + m10) / s, z = (m02 + m20) / s;
    } else if (m11 > m22) {
      const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
      w = (m02 - m20) / s, x = (m01 + m10) / s, y = 0.25 * s, z = (m12 + m21) / s;
    } else {
      const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
      w = (m10 - m01) / s, x = (m02 + m20) / s, y = (m12 + m21) / s, z = 0.25 * s;
    }
    return [w, x, y, z];
  };
  const qa = q(a);
  let qb = q(b);
  if (qa[0] * qb[0] + qa[1] * qb[1] + qa[2] * qb[2] + qa[3] * qb[3] < 0) qb = qb.map((v) => -v);
  const m = qa.map((v, i) => v * (1 - t) + qb[i] * t);
  const l = Math.hypot(...m);
  const [w, x, y, z] = m.map((v) => v / l);
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)],
    [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)],
    [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)],
  ];
}

type Pts = {
  pel: V3; L1: V3; N: V3; neckTop: V3;
  P: M3; C: M3; H: M3;
  shoulder: [V3, V3]; elbow: [V3, V3]; wrist: [V3, V3]; hand: [V3, V3]; elbowDir: [V3, V3];
  hip: [V3, V3]; knee: [V3, V3]; ankle: [V3, V3]; toe: [V3, V3]; kneeDir: [V3, V3];
  /** How far each hand lies flat on the floor, palm down. */
  flat: [number, number];
};

/**
 * The forearm turn, per side, that holds a grip in this moment. Overhand turns the palms over the bar (thumbs toward
 * each other), underhand the other way, neutral has the palms face each other. Where the forearm points along the
 * palm's own direction the grip says nothing, so it fades back to the fallback.
 */
export function gripTwist(J: Joints, grip: Grip, fallback: [number, number]): [number, number] {
  const X = J.C.l;
  const out: [number, number] = [fallback[0], fallback[1]];
  for (const i of [0, 1]) {
    const front = mul(J.elbowDir[i], -1);
    const fore = limbFrame(J.elbow[i], sub(J.wrist[i], J.elbow[i]), front);
    const y = fore[1];
    const z = fore[2];
    const d = grip === "over" ? cross(X, y) : grip === "under" ? cross(y, X) : i === 0 ? mul(X, -1) : X;
    const dp = sub(d, mul(y, dot(d, y)));
    const sure = Math.min(1, Math.max(0, (len(dp) - 0.15) / 0.25));
    if (sure === 0) continue;
    const n = norm(dp);
    const a = Math.atan2(dot(cross(y, z), n), dot(z, n));
    // Positive is pronation on both sides. Keep it in what a forearm can do, wrapping in the middle of what it can't.
    let t = i === 0 ? a : -a;
    const mid = 4.39;
    while (t >= mid) t -= 2 * Math.PI;
    while (t < mid - 2 * Math.PI) t += 2 * Math.PI;
    // Ease into the limits rather than stopping hard at them.
    const lo = -0.9, hi = 3.4, soft = 0.3;
    if (t < lo + soft) t = lo + soft * Math.exp((t - lo - soft) / soft);
    else if (t > hi - soft) t = hi - soft * Math.exp((hi - soft - t) / soft);
    const k = sure * sure * (3 - 2 * sure);
    out[i] = fallback[i] + (t - fallback[i]) * k;
  }
  return out;
}

/** Bone frames for a set of points. twist is the forearm turn per side in radians (0 = palms forward). */
function framesOf(p: Pts, twist: [number, number]): Fr[] {
  const out: Fr[] = [];
  out.push({ o: p.pel, r: p.P });
  out.push({ o: p.L1, r: halfway(p.P, p.C) });
  out.push({ o: p.N, r: p.C });
  out.push({ o: p.N, r: limbFrame(p.N, sub(p.neckTop, p.N), p.C[2]) });
  out.push({ o: p.neckTop, r: p.H });
  for (const i of [0, 1]) {
    const back = p.elbowDir[i];
    const front = mul(back, -1);
    const up = limbFrame(p.shoulder[i], sub(p.elbow[i], p.shoulder[i]), front);
    const fore = limbFrame(p.elbow[i], sub(p.wrist[i], p.elbow[i]), front);
    let tw = compose(axisAngle(fore[1], i === 0 ? twist[0] : -twist[1]), fore);
    const foreDir = fore[1];
    let hand = compose(between(foreDir, norm(p.hand[i])), tw);
    const f = p.flat[i];
    if (f > 0) {
      // A hand flat on the floor: fingers along the hand, palm facing down. The forearm turns to match,
      // so the wrist doesn't wring.
      const down: V3 = [0, -1, 0];
      const flatHand = limbFrame(p.wrist[i], p.hand[i], down);
      const palm = sub(down, mul(fore[1], dot(down, fore[1])));
      if (len(palm) > 1e-3) {
        const target = limbFrame(p.elbow[i], fore[1], palm);
        tw = blend(tw, target, f);
      }
      hand = blend(hand, flatHand, f);
    }
    out.push({ o: p.shoulder[i], r: up, len: len(sub(p.elbow[i], p.shoulder[i])) });
    out.push({ o: p.elbow[i], r: fore, len: len(sub(p.wrist[i], p.elbow[i])) });
    out.push({ o: p.elbow[i], r: tw, len: len(sub(p.wrist[i], p.elbow[i])) });
    out.push({ o: p.wrist[i], r: hand });
  }
  for (const i of [0, 1]) {
    const front = p.kneeDir[i];
    const thigh = limbFrame(p.hip[i], sub(p.knee[i], p.hip[i]), front);
    const shin = limbFrame(p.knee[i], sub(p.ankle[i], p.knee[i]), front);
    // The foot turns from the shin by the smallest rotation that points it at the toe.
    const toeLocal = (r: M3, a: V3, t: V3): V3 => {
      const d = norm(sub(t, a));
      return [dot(d, r[0]), dot(d, r[1]), dot(d, r[2])];
    };
    out.push({ o: p.hip[i], r: thigh, len: len(sub(p.knee[i], p.hip[i])) });
    out.push({ o: p.knee[i], r: shin, len: len(sub(p.ankle[i], p.knee[i])) });
    out.push({ o: p.ankle[i], r: shin, toe: toeLocal(shin, p.ankle[i], p.toe[i]) } as Fr & { toe: V3 });
  }
  return out;
}

function restPts(r: Rest): Pts {
  const pair = (v: V3): [V3, V3] => [v, mir(v)];
  // At rest the hand frame is the forearm's: the figure's own slight wrist bend stays as it is.
  const hand = norm(sub(r.wrist, r.elbow));
  return {
    pel: r.pel, L1: r.L1, N: r.N, neckTop: r.neckTop,
    P: I, C: I, H: I,
    shoulder: pair(r.shoulder), elbow: pair(r.elbow), wrist: pair(r.wrist),
    hand: [hand, mir(hand)],
    elbowDir: [[0, 0, -1], [0, 0, -1]],
    hip: pair(r.hip), knee: pair(r.knee), ankle: pair(r.ankle), toe: pair(r.toe),
    kneeDir: [[0, 0, 1], [0, 0, 1]],
    flat: [0, 0],
  };
}

function jointPts(J: Joints): Pts {
  const C: M3 = [J.C.l, J.C.u, J.C.f];
  // head: the rig nods it about the chest's left axis; read the nod back from the neck
  const hd = norm(sub(J.neckTop, J.C.o));
  const H = compose(between(C[1], norm(sub(hd, mul(C[0], dot(hd, C[0]))))), C);
  // The rig only knows which way the hand points; with no wrist bend that is along the forearm.
  return {
    pel: J.P.o, L1: J.L1, N: J.C.o, neckTop: J.neckTop,
    P: [J.P.l, J.P.u, J.P.f], C, H,
    shoulder: J.shoulder, elbow: J.elbow, wrist: J.wrist,
    hand: J.hand,
    elbowDir: J.elbowDir,
    hip: J.hip, knee: J.knee, ankle: J.ankle, toe: J.toe, kneeDir: J.kneeDir,
    flat: J.flat,
  };
}

// ---------- fingers ----------
// The figure's hand is one bone, so on its own every hand is open with straight fingers. Here the fingers get bones of
// their own (three per finger, two for the thumb), so a hand can close round a handle. The layout below was measured
// on the figure's left hand, in a frame at the wrist: s along the hand toward the knuckles, p toward the palm, l across
// the hand toward the little finger. The right hand mirrors it.

type FingerSpec = {
  /** Where each joint is along the hand (s), from the knuckle out. */
  joints: number[];
  /** The finger's middle line across the hand: l at s0 and how far it drifts per metre along. */
  l0: [number, number];
  /** How far each joint bends in a full grip, in radians. */
  bend: number[];
  /** Depth of the joints' turning axis toward the palm. */
  p: number;
};

const FINGERS: FingerSpec[] = [
  // index, middle, ring, little
  { joints: [0.106, 0.148, 0.17], l0: [-0.026, -0.12], bend: [1.05, 1.5, 0.8], p: 0.008 },
  { joints: [0.1, 0.147, 0.175], l0: [-0.002, 0.07], bend: [1.1, 1.5, 0.8], p: 0.008 },
  { joints: [0.09, 0.134, 0.163], l0: [0.02, 0.15], bend: [1.15, 1.5, 0.8], p: 0.01 },
  { joints: [0.08, 0.116, 0.136], l0: [0.038, 0.3], bend: [1.2, 1.5, 0.8], p: 0.014 },
];
/** The thumb: its two joints, its line, how far it bends, and the axis it bends about in the hand frame [s, p, l]. */
const THUMB = { joints: [0.07, 0.103], l0: [-0.056, -0.06] as [number, number], bend: [0.75, 0.7], p: 0.026, axis: [0.25, -0.75, 0.6] as V3 };
/** Bones per hand: three per finger, then two for the thumb. */
export const FINGER_BONES = FINGERS.length * 3 + 2;

/** The rest hand frame (left side): origin at the wrist, unit s, p, l. */
function handFrame(r: Rest) {
  const s = norm(sub(r.knuckle, r.wrist));
  const z: V3 = [0, 0, 1];
  const p = norm(sub(z, mul(s, dot(z, s))));
  return { o: r.wrist, s, p, l: cross(s, p) };
}

/** Which finger bone, if any, carries a point of the left hand, and with how much of its weight. */
function fingerOf(q: V3): { bone: number; next: number; t: number } | null {
  const [s, , l] = q;
  // The thumb: out past the thumb's root, on the thumb side.
  if (s > THUMB.joints[0] - 0.004 && l < -0.044 && s < 0.16) {
    const k = s < THUMB.joints[1] - 0.004 ? 0 : 1;
    const base = FINGERS.length * 3;
    // t: share on this bone; the rest stays on the one before it (the hand, or the first thumb bone).
    return { bone: base + k, next: k === 0 ? -1 : base, t: smooth((s - THUMB.joints[k] + 0.004) / 0.008) };
  }
  // A finger: the nearest finger line at this point along the hand.
  let f = -1;
  let best = Infinity;
  FINGERS.forEach((F, i) => {
    const d = Math.abs(l - (F.l0[0] + F.l0[1] * (s - F.joints[0])));
    if (d < best) {
      best = d;
      f = i;
    }
  });
  const F = FINGERS[f];
  if (s < F.joints[0] - 0.004 || best > 0.025) return null;
  let k = 0;
  while (k < 2 && s > F.joints[k + 1] - 0.004) k++;
  const t = smooth((s - F.joints[k] + 0.004) / 0.008);
  return { bone: f * 3 + k, next: k === 0 ? -1 : f * 3 + k - 1, t };
}
const smooth = (x: number) => {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
};

/**
 * Moves each hand point's weight onto its finger's bones, blending across each knuckle so the skin bends rather than
 * tearing. Also drops the hint of hip and thigh weight that some hand points carry from the rest pose, where the
 * hands hang by the thighs. `first` is the index of the first finger bone (left hand, then right).
 */
export function addFingerBones(rest: Rest, pos: Float32Array, si: Uint8Array, sw: Uint8Array, first: number) {
  const H = handFrame(rest);
  const hand = [BONES.indexOf("handL"), BONES.indexOf("handR")];
  const hips = ["pelvis", "spine", "thighL", "thighR"].map((b) => BONES.indexOf(b as (typeof BONES)[number]));
  for (let v = 0; v < pos.length / 3; v++) {
    for (const side of [0, 1]) {
      let k = -1;
      for (let j = 0; j < 4; j++) if (sw[v * 4 + j] && si[v * 4 + j] === hand[side]) k = j;
      if (k < 0) continue;
      const total = sw[v * 4 + k];
      // A hand point mostly on the hand: no share on the hips or thighs.
      if (total > 128) {
        for (let j = 0; j < 4; j++) {
          if (j !== k && hips.includes(si[v * 4 + j]) && sw[v * 4 + j]) {
            sw[v * 4 + k] += sw[v * 4 + j];
            sw[v * 4 + j] = 0;
          }
        }
      }
      const x = side === 0 ? pos[v * 3] : -pos[v * 3];
      const d = sub([x, pos[v * 3 + 1], pos[v * 3 + 2]], H.o);
      const f = fingerOf([dot(d, H.s), dot(d, H.p), dot(d, H.l)]);
      if (!f) continue;
      const base = first + side * FINGER_BONES;
      const w = sw[v * 4 + k];
      const onBone = Math.round(w * f.t);
      if (onBone === w || onBone === 0) {
        if (onBone === w) si[v * 4 + k] = base + f.bone;
        else if (f.next >= 0) si[v * 4 + k] = base + f.next;
        continue;
      }
      // Split between the finger bone and the one before it: needs a free slot.
      let free = -1;
      for (let j = 0; j < 4; j++) if (!sw[v * 4 + j]) free = j;
      if (free < 0) {
        si[v * 4 + k] = base + (f.t >= 0.5 ? f.bone : Math.max(f.next, 0));
        if (f.t < 0.5 && f.next < 0) si[v * 4 + k] = hand[side];
        continue;
      }
      si[v * 4 + free] = base + f.bone;
      sw[v * 4 + free] = onBone;
      sw[v * 4 + k] = w - onBone;
      if (f.next >= 0) si[v * 4 + k] = base + f.next;
    }
  }
}

// 4x4 column-major helpers for the finger bones.
type M4 = Float32Array | number[];
function m4mul(a: M4, b: M4, out: Float32Array, o = 0) {
  const r = new Array(16);
  for (let c = 0; c < 4; c++)
    for (let row = 0; row < 4; row++)
      r[c * 4 + row] = a[row] * b[c * 4] + a[4 + row] * b[c * 4 + 1] + a[8 + row] * b[c * 4 + 2] + a[12 + row] * b[c * 4 + 3];
  out.set(r, o);
  return out;
}
/** Rotation by angle a about a line through point c with unit direction ax, as a 4x4. */
function turnAbout(c: V3, ax: V3, a: number): number[] {
  const R = axisAngle(ax, a);
  const rc = apply(R, c);
  return [...R[0], 0, ...R[1], 0, ...R[2], 0, c[0] - rc[0], c[1] - rc[1], c[2] - rc[2], 1];
}

/**
 * The finger bones' matrices for one hand: each finger bent `curl` of the way to a full grip (0 open, 1 closed),
 * carried by the hand bone's matrix. Writes FINGER_BONES matrices into out at bone `at`.
 */
export function fingerPoser(rest: Rest) {
  const H = handFrame(rest);
  const toW = (s: number, p: number, l: number, side: number): V3 => {
    const v = add(H.o, add(add(mul(H.s, s), mul(H.p, p)), mul(H.l, l)));
    return side === 0 ? v : mir(v);
  };
  const dirW = (s: number, p: number, l: number, side: number): V3 => {
    const v = norm(add(add(mul(H.s, s), mul(H.p, p)), mul(H.l, l)));
    return side === 0 ? v : mir(v);
  };
  const local = new Float32Array(16);
  const chain = new Float32Array(16);
  return (handM: Float32Array, handAt: number, side: number, curl: number, out: Float32Array, at: number) => {
    const hm = handM.subarray(handAt * 16, handAt * 16 + 16);
    // Mirroring flips which way a turn goes.
    const sg = side === 0 ? 1 : -1;
    FINGERS.forEach((F, f) => {
      chain.set(hm);
      for (let k = 0; k < 3; k++) {
        const s = F.joints[k];
        const c = toW(s, F.p, F.l0[0] + F.l0[1] * (s - F.joints[0]), side);
        const ax = dirW(0, 0, 1, side);
        local.set(turnAbout(c, ax, sg * F.bend[k] * curl));
        m4mul(chain, local, chain);
        out.set(chain, (at + f * 3 + k) * 16);
      }
    });
    chain.set(hm);
    for (let k = 0; k < 2; k++) {
      const s = THUMB.joints[k];
      const c = toW(s, THUMB.p, THUMB.l0[0] + THUMB.l0[1] * (s - THUMB.joints[0]), side);
      const ax = dirW(THUMB.axis[0], THUMB.axis[1], THUMB.axis[2], side);
      local.set(turnAbout(c, ax, sg * THUMB.bend[k] * curl));
      m4mul(chain, local, chain);
      out.set(chain, (at + FINGERS.length * 3 + k) * 16);
    }
  };
}

/** Where a closed hand's hollow is, and the direction a handle lies in it, in the rest pose (world). */
export function gripRest(rest: Rest, side: number): { p: V3; axis: V3 } {
  const H = handFrame(rest);
  const p = add(H.o, add(add(mul(H.s, GRIP.s), mul(H.p, GRIP.p)), mul(H.l, GRIP.l)));
  const axis = norm(add(mul(H.s, GRIP.axis[0]), mul(H.l, GRIP.axis[1])));
  return side === 0 ? { p, axis } : { p: mir(p), axis: mir(axis) };
}
/** The hollow of the closed hand in the hand frame, and the handle's line across it [s, l]. */
const GRIP = { s: 0.088, p: 0.03, l: 0.008, axis: [-0.4, 1] as [number, number] };

/**
 * The forearm turn that lines a closed hand up with a handle: the handle lies along the knuckles. Of the two turns
 * that do (palm one way or the other), the one nearer `near` and within what a forearm can do.
 */
export function alignTwist(rest: Rest) {
  const R = framesOf(restPts(rest), [0, 0]);
  const hb = [BONES.indexOf("handL"), BONES.indexOf("handR")];
  const axes = [gripRest(rest, 0).axis, gripRest(rest, 1).axis];
  return (J: Joints, side: number, target: V3, near: number, strict = true): number => {
    const back = J.elbowDir[side];
    const fore = limbFrame(J.elbow[side], sub(J.wrist[side], J.elbow[side]), mul(back, -1));
    const B = between(fore[1], norm(J.hand[side]));
    const Rr = R[hb[side]].r;
    // The handle axis in the hand's rest frame, then carried by the untwisted forearm.
    const a = axes[side];
    const loc: V3 = [dot(a, Rr[0]), dot(a, Rr[1]), dot(a, Rr[2])];
    const v0 = apply(fore, loc);
    // The target brought back through the wrist bend.
    const Bt: M3 = [
      [B[0][0], B[1][0], B[2][0]],
      [B[0][1], B[1][1], B[2][1]],
      [B[0][2], B[1][2], B[2][2]],
    ];
    const g = apply(Bt, norm(target));
    const y = fore[1];
    const pv = norm(sub(v0, mul(y, dot(v0, y))));
    const pg = sub(g, mul(y, dot(g, y)));
    if (len(pg) < 0.2) return near;
    const pgn = norm(pg);
    const phi = Math.atan2(dot(cross(pv, pgn), y), dot(pv, pgn));
    // axisAngle(y, s) turns pv by s about y; the twist on the right side runs the other way.
    let bestT = near;
    let bestD = Infinity;
    for (const s of [phi, phi + Math.PI]) {
      let t = side === 0 ? s : -s;
      const mid = 4.39;
      while (t >= mid) t -= 2 * Math.PI;
      while (t < mid - 2 * Math.PI) t += 2 * Math.PI;
      const out = Math.max(0, -0.9 - t, t - 3.4);
      // strict: keep within what a forearm can do if either turn is; otherwise just the nearer, held at the limit.
      const d = Math.abs(t - near) + (strict ? out * 4 : 0);
      if (d < bestD) {
        bestD = d;
        bestT = t;
      }
    }
    return Math.max(-0.9, Math.min(3.4, bestT));
  };
}

/** How curled a hand at ease is: a little, as a relaxed hand is, not a flat open palm. */
const RELAX = 0.28;

/**
 * Each hand's forearm turn and curl in this moment, from what it holds: a hand on a handle closes round it and turns so
 * the handle lies along its knuckles; an empty hand rests half closed, or flat on the floor where it is pressed there.
 * `base` is the turn to use when nothing says otherwise.
 */
export function handState(
  align: ReturnType<typeof alignTwist>,
  J: Joints,
  holds: [{ axis: V3 | null; firm: number } | null, { axis: V3 | null; firm: number } | null],
  base: [number, number],
  strict = true,
): { twist: [number, number]; curl: [number, number] } {
  const twist: [number, number] = [base[0], base[1]];
  const curl: [number, number] = [0, 0];
  for (const i of [0, 1]) {
    const h = holds[i];
    if (h?.axis) twist[i] = align(J, i, h.axis, base[i], strict);
    curl[i] = h ? h.firm : RELAX * (1 - J.flat[i]);
  }
  return { twist, curl };
}

/**
 * Hand turn and curl over one loop of a motion, sampled and smoothed, so a hand never flips over in one frame (two turns
 * can line a hand up with a handle, and the nearer one can change sides mid-move) and closes or opens over a moment
 * rather than at once. `base` is the turn to use when nothing says otherwise, per moment.
 */
export function handTrack(rest: Rest, motion: Motion, base: (J: Joints) => [number, number], samples = 96) {
  const align = alignTwist(rest);
  const total = cycleLength(motion);
  const tw = [new Float32Array(samples), new Float32Array(samples)];
  const cu = [new Float32Array(samples), new Float32Array(samples)];
  let prev: [number, number] | null = null;
  for (let f = 0; f < samples; f++) {
    const J = jointsAt(motion, (f / samples) * total);
    const b = base(J);
    const holds = holdsAt(motion, J);
    // From the second sample on, line up with the turn nearest the one before, not the default.
    const near: [number, number] = prev ? [prev[0], prev[1]] : b;
    const st = handState(align, J, holds, near, !prev);
    for (const i of [0, 1]) if (!holds[i]?.axis) st.twist[i] = b[i];
    for (const i of [0, 1]) {
      tw[i][f] = st.twist[i];
      cu[i][f] = st.curl[i];
    }
    prev = st.twist;
  }
  // A short circular average: softens what is left of any sudden change.
  const soft = (a: Float32Array) => {
    const out = new Float32Array(samples);
    for (let f = 0; f < samples; f++) {
      let sum = 0;
      for (let d = -2; d <= 2; d++) sum += a[(f + d + samples) % samples] * (3 - Math.abs(d));
      out[f] = sum / 9;
    }
    return out;
  };
  const T = tw.map(soft);
  const C = cu.map(soft);
  return (t: number): { twist: [number, number]; curl: [number, number] } => {
    const x = ((((t % total) + total) % total) / total) * samples;
    const i = Math.floor(x) % samples;
    const j = (i + 1) % samples;
    const k = x - Math.floor(x);
    const at = (a: Float32Array) => a[i] + (a[j] - a[i]) * k;
    return { twist: [at(T[0]), at(T[1])], curl: [at(C[0]), at(C[1])] };
  };
}

export type Posed = Float32Array;

/**
 * The rest frames once per figure, then a function that turns rig joints into bone matrices
 * (column-major 4x4 per bone, in BONES order).
 */
export function poser(rest: Rest) {
  const R = framesOf(restPts(rest), [0, 0]);
  const out = new Float32Array(BONES.length * 16);
  return (J: Joints, twist: [number, number]): Posed => {
    const cur = framesOf(jointPts(J), twist);
    cur.forEach((c, b) => {
      const r = R[b];
      let cr = c.r;
      // Feet: the shin frame turned so the rest toe direction meets the current toe.
      const ct = (c as Fr & { toe?: V3 }).toe;
      const rt = (r as Fr & { toe?: V3 }).toe;
      if (ct && rt) cr = compose(cr, between(rt, ct));
      const s = c.len && r.len ? c.len / r.len : 1;
      // M = T(co) * Rc * S(y) * Rr^T * T(-ro)
      // columns of A = Rc * S * Rr^T: for basis e_k, Rr^T e_k = row k of Rr = [Rr0[k], Rr1[k], Rr2[k]]
      const col = (k: 0 | 1 | 2): V3 => {
        const v: V3 = [r.r[0][k], r.r[1][k], r.r[2][k]];
        return add(add(mul(cr[0], v[0]), mul(cr[1], v[1] * s)), mul(cr[2], v[2]));
      };
      const a0 = col(0);
      const a1 = col(1);
      const a2 = col(2);
      const t = sub(c.o, add(add(mul(a0, r.o[0]), mul(a1, r.o[1])), mul(a2, r.o[2])));
      out.set([a0[0], a0[1], a0[2], 0, a1[0], a1[1], a1[2], 0, a2[0], a2[1], a2[2], 0, t[0], t[1], t[2], 1], b * 16);
    });
    return out;
  };
}

/** Header of figure.bin. */
export type FigureHeader = {
  v: number;
  stride: number;
  vertices: number;
  indices: number;
  lo: V3;
  hi: V3;
  vbytes: number;
  ibytes: number;
  bones: string[];
  ids: string[];
  rest: Rest;
  credit: string;
};

/** Splits figure.bin into its header and its two compressed buffers. */
export function splitFigure(buf: ArrayBuffer) {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  if (u8[0] !== 0x41 || u8[1] !== 0x4e || u8[2] !== 0x41 || u8[3] !== 0x31) throw new Error("Not a figure file");
  const hl = dv.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + hl))) as FigureHeader;
  const pad = (n: number) => (4 - (n % 4)) % 4;
  let o = 8 + hl + pad(hl);
  const vb = u8.subarray(o, o + header.vbytes);
  o += header.vbytes + pad(header.vbytes);
  const ib = u8.subarray(o, o + header.ibytes);
  return { header, vb, ib };
}
