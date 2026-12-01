// Poses the anatomical figure (public/anatomy/figure.bin) from the exercise rig's joints.
// Each vertex of the scanned figure is weighted to a few bones; here every bone gets the matrix that
// carries it from the figure's rest pose to the rig's current pose. Pure maths, no WebGL.

import type { Grip, Joints, V3 } from "./rig";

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
