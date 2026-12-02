// A small pseudo-3D muscled figure: poses are keyframed, solved with two-bone IK, projected
// with a simple perspective camera and drawn as depth-sorted strokes on a 2D canvas.
// No libraries, so it stays light on phones.
//
// World axes: +y is up, the figure faces +z by default, and its left side is +x.
// Units are metres. Angles in poses are degrees.

import type { MuscleId, MuscleWork } from "../muscles";

export type V3 = [number, number, number];
/** [pitch, yaw, roll, twist]. Pitch tips the top forward, roll leans it sideways, twist turns about the spine. */
export type Rot = [number, number?, number?, number?];
/** A point in world space, or in the chest ({c}) or pelvis ({p}) frame as [left, up, forward]. */
export type Target = V3 | { c: V3 } | { p: V3 };

export type Pose = {
  /** Hip-joint centre in world space. */
  pel: V3;
  /** Pelvis rotation. */
  pr?: Rot;
  /** Chest rotation (absolute, not relative). Defaults to the pelvis rotation. */
  cr?: Rot;
  /** Head nod in degrees, positive tucks the chin. */
  head?: number;
  /** Wrist bend in degrees for both hands, positive bends the same way as the elbow. */
  wr?: number;
  /** Wrist targets. */
  hL?: Target;
  hR?: Target;
  /** Ankle targets. */
  fL?: Target;
  fR?: Target;
  /** Elbow direction hints, chest frame [left, up, forward]. */
  eL?: V3;
  eR?: V3;
  /** Knee direction hints, pelvis frame. */
  kL?: V3;
  kR?: V3;
  /** Toe tips in world space, when the foot should not follow the shin. */
  tL?: V3;
  tR?: V3;
};

export type Key = {
  pose: Pose;
  /** Seconds to stay on this pose. */
  hold?: number;
  /** Seconds to move from this pose to the next one. */
  move: number;
  /**
   * How hard the worked muscles are working in this pose, 0 to 1, or [left, right].
   * Defaults to 0 for the first key (the start) and 1 for the others.
   */
  effort?: number | [number, number];
};

export type Dumbbell = {
  /** Which hand holds a dumbbell: both, one hand, one dumbbell held in both hands, or resting on the hips. */
  at: "both" | "L" | "R" | "one" | "hips";
  /** How the dumbbell turns with the forearm. n: neutral, x: side to side, f: front to back, u: along the body. */
  grip?: "n" | "x" | "f" | "u";
  /** A fixed axis instead of a grip, world or chest frame. */
  axis?: Target;
  /** Draw a kettlebell instead: its bell hangs along the hand ("hang") or straight down ("down"). */
  bell?: "hang" | "down";
};

/** Body points for bands and gear. hands is the middle of a bar held in both hands. */
export type Anchor = "handL" | "handR" | "hands" | "ankleL" | "ankleR" | "toeL" | "toeR" | "hips";

/** A step, bench or seat: centre [x, y, z] and size [width, height, depth]. */
export type Box = [number, number, number, number, number, number];

/** A point on gym gear: world space, a body point, or a body point plus a world-space offset. */
export type GearPt = V3 | Anchor | [Anchor, V3];

/**
 * One straight piece of gym gear from a to b. frame: a machine tube or pad (the default),
 * metal: a handle or bar in the weight colour, cable: a thin cable.
 */
export type Gear = { a: GearPt; b: GearPt; w?: number; kind?: "frame" | "metal" | "cable" };

/** A straight bar held in both hands. half is half its length; plates adds weight plates near the ends. */
export type Bar = { half: number; plates?: boolean };

export type Motion = {
  keys: Key[];
  /** Default camera turn in degrees. 0 looks at the figure's front, 90 at its left side. */
  view: number;
  db?: Dumbbell;
  /** Band segments between body points. */
  bands?: [Anchor, Anchor][];
  /** A band looped around both ankles. */
  ankleBand?: boolean;
  /** Exercise mat on the floor: [x, z] centre and [width, length]. */
  mat?: [number, number, number, number];
  /** Which way feet point when no toe is given, world space. Defaults to the pelvis forward. */
  foot?: V3;
  /** A step, bench or seat, or several. */
  box?: Box | Box[];
  /** A barbell, or a straight cable bar, held in both hands. */
  bar?: Bar;
  /** Machine frames, pads, handles and cables. */
  gear?: Gear[];
  /** Effort that never goes away, for holds like a plank. 0 to 1. */
  rest?: number;
  /** Only this side's muscles work, for one-arm or one-leg moves. */
  side?: "L" | "R";
  /** How the hands hold the bar or handle: palms turned over it, under it, or facing each other. */
  grip?: Grip;
  /** Words naming the grip under the demo, when the grip alone says too little. */
  gripLabel?: string;
};

export type Grip = "over" | "under" | "neutral";

// ---------- vector helpers ----------
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const norm = (a: V3): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerp3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const D = Math.PI / 180;

const rotX = (v: V3, a: number): V3 => [v[0], v[1] * Math.cos(a) - v[2] * Math.sin(a), v[1] * Math.sin(a) + v[2] * Math.cos(a)];
const rotY = (v: V3, a: number): V3 => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], -v[0] * Math.sin(a) + v[2] * Math.cos(a)];
const rotZ = (v: V3, a: number): V3 => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]];

type Frame = { o: V3; l: V3; u: V3; f: V3 };
function frame(o: V3, r: Rot | undefined): Frame {
  const [p = 0, y = 0, rl = 0, tw = 0] = r ?? [0];
  const R = (v: V3) => rotY(rotX(rotZ(rotY(v, tw * D), rl * D), p * D), y * D);
  return { o, l: R([1, 0, 0]), u: R([0, 1, 0]), f: R([0, 0, 1]) };
}
const inFrame = (F: Frame, v: V3): V3 => add(F.o, add(mul(F.l, v[0]), add(mul(F.u, v[1]), mul(F.f, v[2]))));
const dirInFrame = (F: Frame, v: V3): V3 => add(mul(F.l, v[0]), add(mul(F.u, v[1]), mul(F.f, v[2])));

// ---------- body ----------
export const BODY = {
  hipHalf: 0.09,
  lumbar: 0.12,
  thorax: 0.44,
  shoulderHalf: 0.19,
  shoulderDrop: 0.04,
  upperArm: 0.3,
  forearm: 0.27,
  thigh: 0.44,
  shin: 0.43,
  neck: 0.1,
  skull: 0.105,
};

const hang = (s: 1 | -1): Target => ({ c: [0.22 * s, -0.61, 0.03] });

type Spec = { kind: "w" | "c" | "p"; v: V3 };
const spec = (t: Target): Spec =>
  Array.isArray(t) ? { kind: "w", v: t } : "c" in t ? { kind: "c", v: t.c } : { kind: "p", v: t.p };

type Full = Required<Omit<Pose, "tL" | "tR" | "head" | "wr">> & { tL?: V3; tR?: V3; head: number; wr: number };
function fill(p: Pose): Full {
  return {
    pel: p.pel,
    pr: p.pr ?? [0],
    cr: p.cr ?? p.pr ?? [0],
    head: p.head ?? 0,
    wr: p.wr ?? 0,
    hL: p.hL ?? hang(1),
    hR: p.hR ?? hang(-1),
    fL: p.fL ?? { p: [0.11, -0.86, 0.02] },
    fR: p.fR ?? { p: [-0.11, -0.86, 0.02] },
    eL: p.eL ?? [0.3, 0, -1],
    eR: p.eR ?? [-0.3, 0, -1],
    kL: p.kL ?? [0.15, 0, 1],
    kR: p.kR ?? [-0.15, 0, 1],
    tL: p.tL,
    tR: p.tR,
  };
}

const rot4 = (r: Rot): [number, number, number, number] => [r[0] ?? 0, r[1] ?? 0, r[2] ?? 0, r[3] ?? 0];

/**
 * A hand moving a long way round the shoulder (an arm swing, a raise from the side to overhead) travels on an arc
 * about the shoulder, as a real arm does, instead of cutting a straight line through the shoulder and folding the elbow.
 */
function swingArm(a: V3, b: V3, t: number, side: 1 | -1): V3 {
  const s: V3 = [side * BODY.shoulderHalf, -BODY.shoulderDrop, 0];
  const ra = sub(a, s);
  const rb = sub(b, s);
  const la = len(ra);
  const lb = len(rb);
  const straight = lerp3(a, b, t);
  if (la < 1e-3 || lb < 1e-3) return straight;
  const ua = mul(ra, 1 / la);
  const ub = mul(rb, 1 / lb);
  const c = Math.max(-1, Math.min(1, dot(ua, ub)));
  const th = Math.acos(c);
  // Only for big swings, and not near a half turn, where the arc's way round is unclear.
  if (th < 0.6 || th > 2.8) return straight;
  const sn = Math.sin(th);
  const dir = add(mul(ua, Math.sin((1 - t) * th) / sn), mul(ub, Math.sin(t * th) / sn));
  const arc = add(s, mul(dir, lerp(la, lb, t)));
  // Ease in from the straight line between 0.6 and 0.9 radians so nothing jumps at the threshold.
  const k = Math.min(1, (th - 0.6) / 0.3) * Math.min(1, (2.8 - th) / 0.3);
  return lerp3(straight, arc, k);
}

/** Resolves the pelvis and chest frames for a pose. */
function frames(p: Full) {
  const P = frame(p.pel, p.pr);
  const L1 = add(p.pel, mul(P.u, BODY.lumbar));
  const C0 = frame(L1, p.cr);
  const N = add(L1, mul(C0.u, BODY.thorax));
  return { P, L1, C: { ...C0, o: N } };
}

function toWorld(t: Target, p: Full): V3 {
  const s = spec(t);
  if (s.kind === "w") return s.v;
  const F = frames(p);
  return inFrame(s.kind === "c" ? F.C : F.P, s.v);
}

function lerpTarget(a: Target, b: Target, t: number, pa: Full, pb: Full, side?: 1 | -1): Target {
  const sa = spec(a);
  const sb = spec(b);
  if (side && sa.kind === "c" && sb.kind === "c") return { c: swingArm(sa.v, sb.v, t, side) };
  if (sa.kind === sb.kind) {
    const v = lerp3(sa.v, sb.v, t);
    return sa.kind === "w" ? v : sa.kind === "c" ? { c: v } : { p: v };
  }
  return lerp3(toWorld(a, pa), toWorld(b, pb), t);
}

function lerpPose(a: Full, b: Full, t: number): Full {
  const ra = rot4(a.pr);
  const rb = rot4(b.pr);
  const ca = rot4(a.cr);
  const cb = rot4(b.cr);
  const toe = (x: V3 | undefined, y: V3 | undefined) => (x && y ? lerp3(x, y, t) : undefined);
  return {
    pel: lerp3(a.pel, b.pel, t),
    pr: ra.map((v, i) => lerp(v, rb[i], t)) as Rot,
    cr: ca.map((v, i) => lerp(v, cb[i], t)) as Rot,
    head: lerp(a.head, b.head, t),
    wr: lerp(a.wr, b.wr, t),
    hL: lerpTarget(a.hL, b.hL, t, a, b, 1),
    hR: lerpTarget(a.hR, b.hR, t, a, b, -1),
    fL: lerpTarget(a.fL, b.fL, t, a, b),
    fR: lerpTarget(a.fR, b.fR, t, a, b),
    eL: lerp3(a.eL, b.eL, t),
    eR: lerp3(a.eR, b.eR, t),
    kL: lerp3(a.kL, b.kL, t),
    kR: lerp3(a.kR, b.kR, t),
    tL: toe(a.tL, b.tL),
    tR: toe(a.tR, b.tR),
  };
}

/**
 * How far a limb of full length L reaches toward a target dist away. Far from full stretch it reaches all the way;
 * near it, the reach eases smoothly toward L instead of hitting a hard stop, so an arm or leg straightens and starts
 * to bend again without the elbow or knee snapping (a hard clamp makes the joint jump sideways the moment the limb
 * leaves full stretch).
 */
const SOFT_REACH = 0.008;
function softReach(dist: number, L: number): number {
  const x = dist - (L - SOFT_REACH);
  if (x <= 0) return dist;
  if (x >= 4 * SOFT_REACH) return L - 1e-4;
  return Math.min(L - 1e-4, L - SOFT_REACH * (1 - x / (4 * SOFT_REACH)) ** 4);
}

/**
 * Two-bone IK: returns the middle joint, the (reachable) end point and the way the middle joint points.
 * `natural` is the way the joint would point for a relaxed limb in this direction; it takes over smoothly
 * when the hint runs nearly along the limb, so the elbow or knee never flips round as the limb straightens.
 */
function ik(root: V3, target: V3, a: number, b: number, pole: V3, natural?: V3, maxTurn?: number, hard = false): [V3, V3, V3] {
  const d0 = sub(target, root);
  const n = norm(d0);
  const reach = Math.max(len(d0), Math.abs(a - b) + 1e-3);
  const d = hard ? Math.min(reach, a + b - 1e-4) : softReach(reach, a + b);
  const cosA = (a * a + d * d - b * b) / (2 * a * d);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const perp = (v: V3) => sub(v, mul(n, dot(v, n)));
  let p = perp(norm(pole));
  if (natural) {
    const k = Math.max(0, 1 - len(p) / 0.5);
    const q = perp(natural);
    if (k > 0 && len(q) > 1e-6) p = add(p, mul(norm(q), 0.6 * k * k));
  }
  if (len(p) < 1e-6) p = Math.abs(n[1]) < 0.9 ? cross(n, [0, 1, 0]) : cross(n, [1, 0, 0]);
  p = norm(p);
  // A knee only turns so far from its natural line (the hip's rotation), so it can never bend backwards.
  if (natural && maxTurn !== undefined) {
    const q0 = perp(natural);
    // Faded in as the natural line becomes clear, so the limit never switches on with a jump.
    const sure = smooth(0.15, 0.35, len(q0));
    if (sure > 0) {
      const q = norm(q0);
      const th = Math.atan2(dot(cross(q, p), n), dot(q, p));
      // A soft stop: the turn eases into the limit instead of halting there.
      const soft = 20 * D;
      const at = Math.abs(th);
      if (at > maxTurn - soft) {
        const lim = maxTurn - soft * Math.exp(-(at - (maxTurn - soft)) / soft);
        const a2 = Math.sign(th) * (lim + (at - lim) * (1 - sure));
        p = norm(add(mul(q, Math.cos(a2)), mul(cross(n, q), Math.sin(a2))));
      }
    }
  }
  const mid = add(root, add(mul(n, a * cosA), mul(p, a * sinA)));
  return [mid, add(root, mul(n, d)), p];
}

export type Joints = {
  P: Frame;
  C: Frame;
  L1: V3;
  head: V3;
  neckTop: V3;
  shoulder: [V3, V3];
  elbow: [V3, V3];
  wrist: [V3, V3];
  /** Direction from wrist to knuckles. */
  hand: [V3, V3];
  hip: [V3, V3];
  knee: [V3, V3];
  ankle: [V3, V3];
  toe: [V3, V3];
  heel: [V3, V3];
  /** Which way each elbow points (the back of the arm). */
  elbowDir: [V3, V3];
  /** Which way each knee points (the front of the leg). */
  kneeDir: [V3, V3];
  /** How far each hand is laid flat on the floor, palm down, 0 to 1. */
  flat: [number, number];
};

// ---------- floor ----------
/**
 * Rough body thickness, in metres, used to keep the figure on the floor (y = 0). Measured on the anatomical model:
 * how far its surface reaches below each joint or bone when that part rests on the floor.
 */
export const FLOOR = {
  /** Ankle centre above the floor when standing on a flat foot. */
  ankle: 0.075,
  /** The lowest the ankle can ever be, with the shin lying on the floor. */
  ankleMin: 0.045,
  knee: 0.05,
  elbow: 0.04,
  /** Wrist centre above the floor with the palm flat on it. */
  wrist: 0.035,
  head: 0.105,
};

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/** The point on a sphere (centre c, radius r) at height y nearest to p, or null when the sphere doesn't reach y. */
function onSphereAt(c: V3, r: number, y: number, p: V3, fallback: V3): V3 | null {
  const dy = y - c[1];
  if (Math.abs(dy) > r) return null;
  let h: V3 = [p[0] - c[0], 0, p[2] - c[2]];
  if (len(h) < 1e-6) h = [fallback[0], 0, fallback[2]];
  if (len(h) < 1e-6) h = [0, 0, 1];
  h = norm(h);
  const hr = Math.sqrt(r * r - dy * dy);
  return [c[0] + h[0] * hr, y, c[2] + h[2] * hr];
}

/**
 * Two-bone IK that keeps the middle and end joints off the floor: a knee or elbow that would sink rests on the
 * floor instead, and the rest of the limb reaches toward the target from there.
 */
function ikFloor(
  root: V3, target: V3, a: number, b: number, pole: V3, natural: V3, rMid: number, rEnd: number, bx: Box[], maxTurn?: number,
  hard = false,
): [V3, V3, V3] {
  const sEnd = surfaceAt(bx, target) + rEnd;
  const t: V3 = target[1] < sEnd ? [target[0], sEnd, target[2]] : target;
  let [mid, end, dir] = ik(root, t, a, b, pole, natural, maxTurn, hard);
  const sMid = surfaceAt(bx, mid) + rMid;
  if (mid[1] < sMid) {
    const m = onSphereAt(root, a, sMid, mid, sub(t, root));
    if (m) {
      mid = m;
      end = add(mid, mul(norm(sub(t, mid)), b));
      if (end[1] < sEnd) end = onSphereAt(mid, b, sEnd, end, sub(t, mid)) ?? end;
      // The joint now points away from the line from root to end.
      const ax = norm(sub(end, root));
      const off = sub(sub(mid, root), mul(ax, dot(sub(mid, root), ax)));
      if (len(off) > 1e-5) dir = norm(off);
    }
  }
  return [mid, end, dir];
}

/** Height of whatever the point stands on: the floor, or the top of a step or bench under it. */
function surfaceAt(bx: Box[], v: V3): number {
  let top = 0;
  for (const [x, y, z, w, h, d] of bx) {
    const t = y + h / 2;
    if (t > top && t < v[1] + 0.02 && Math.abs(v[0] - x) < w / 2 && Math.abs(v[2] - z) < d / 2) top = t;
  }
  return top;
}

/** Which limbs (left arm, right arm, left leg, right leg) stay at full stretch through a whole move. */
type Straight = [boolean, boolean, boolean, boolean];
const NONE_STRAIGHT: Straight = [false, false, false, false];

/**
 * A limb held straight the whole time (a plank's legs, a hang's arms) stays fully straight; the soft reach is only
 * for limbs that straighten and bend again, where it stops the elbow or knee snapping.
 */
const straightCache = new WeakMap<Motion, Straight>();
function straightLimbs(m: Motion, full: Full[]): Straight {
  let st = straightCache.get(m);
  if (!st) {
    const out: Straight = [true, true, true, true];
    // Every key and points along each move, since a hand can pass nearer the shoulder between two far-off keys.
    const along = full.flatMap((a, j) => [0, 0.25, 0.5, 0.75].map((t) => lerpPose(a, full[(j + 1) % full.length], t)));
    for (const p of along) {
      const { P, C } = frames(p);
      [1, -1].forEach((s, i) => {
        const sh = add(C.o, add(mul(C.l, s * BODY.shoulderHalf), mul(C.u, -BODY.shoulderDrop)));
        if (len(sub(toWorld(i ? p.hR : p.hL, p), sh)) < BODY.upperArm + BODY.forearm - SOFT_REACH) out[i] = false;
        const hp = add(p.pel, mul(P.l, s * BODY.hipHalf));
        if (len(sub(toWorld(i ? p.fR : p.fL, p), hp)) < BODY.thigh + BODY.shin - SOFT_REACH) out[2 + i] = false;
      });
    }
    st = out;
    straightCache.set(m, st);
  }
  return st;
}

function solve(p: Full, footHint?: V3, bx: Box[] = [], hard: Straight = NONE_STRAIGHT): Joints {
  const { P, L1, C } = frames(p);
  const N = C.o;
  // The head nods about the chest's left axis; when lying down it rests on the floor rather than sinking into it.
  const headAt = (deg: number) => {
    const hd = deg * D;
    const headDir = add(mul(C.u, Math.cos(hd)), mul(C.f, Math.sin(hd)));
    const neckTop = add(N, mul(headDir, BODY.neck));
    return { neckTop, head: add(add(neckTop, mul(headDir, BODY.skull * 0.95)), mul(C.f, 0.02)) };
  };
  let { neckTop, head } = headAt(p.head);
  if (head[1] < FLOOR.head) {
    // Nod just far enough, tucking or tipping back whichever is the smaller turn, found exactly rather than in
    // steps, so the head glides along the floor instead of jumping from one step to the next.
    const clear = (dir: 1 | -1): number | null => {
      let lo = 0;
      let hi = -1;
      for (let k = 1; k <= 14; k++) {
        if (headAt(p.head + dir * k * 5).head[1] >= FLOOR.head) {
          hi = k * 5;
          lo = (k - 1) * 5;
          break;
        }
      }
      if (hi < 0) return null;
      for (let it = 0; it < 18; it++) {
        const mid = (lo + hi) / 2;
        if (headAt(p.head + dir * mid).head[1] >= FLOOR.head) hi = mid;
        else lo = mid;
      }
      return hi;
    };
    const up = clear(1);
    const down = clear(-1);
    const pick = up !== null && (down === null || up <= down) ? up : down !== null ? -down : null;
    if (pick !== null) ({ neckTop, head } = headAt(p.head + pick));
  }

  const sides = [1, -1] as const;
  const shoulder = sides.map((s) => add(N, add(mul(C.l, s * BODY.shoulderHalf), mul(C.u, -BODY.shoulderDrop)))) as [V3, V3];
  const hands = [p.hL, p.hR].map((t) => toWorld(t, p));
  const poles = [p.eL, p.eR].map((v) => dirInFrame(C, v));
  // A relaxed elbow points back when the arm hangs, down when it reaches forward and forward when it is overhead.
  const arms = sides.map((_, i) => {
    const natural = cross(C.l, norm(sub(hands[i], shoulder[i])));
    return ikFloor(shoulder[i], hands[i], BODY.upperArm, BODY.forearm, poles[i], natural, FLOOR.elbow, FLOOR.wrist, bx, undefined, hard[i]);
  });

  const hip = sides.map((s) => add(p.pel, mul(P.l, s * BODY.hipHalf))) as [V3, V3];
  const feet = [p.fL, p.fR].map((t) => toWorld(t, p));
  const kpoles = [p.kL, p.kR].map((v) => dirInFrame(P, v));
  // A relaxed knee faces forward when the leg hangs, up when the thigh is lifted and down when it reaches back.
  const legs = sides.map((_, i) => {
    const natural = cross(norm(sub(feet[i], hip[i])), P.l);
    return ikFloor(hip[i], feet[i], BODY.thigh, BODY.shin, kpoles[i], natural, FLOOR.knee, FLOOR.ankleMin, bx, 75 * D, hard[2 + i]);
  });

  const toes = [p.tL, p.tR];
  const toe: V3[] = [];
  const heel: V3[] = [];
  // The foot as [along, toward the sole] from the ankle: toe tip and heel, matching the model's foot.
  const FOOT_TOE = 0.1616;
  legs.forEach(([knee, ankle, kneeDir], i) => {
    const shinDir = norm(sub(ankle, knee));
    let fd: V3;
    let t: V3;
    const given = toes[i];
    if (given) {
      t = given;
    } else {
      const hint = footHint ?? P.f;
      fd = sub(hint, mul(shinDir, dot(hint, shinDir)));
      // When the shin lines up with the hint (a heel curled up behind, a leg raised high) the hint says nothing
      // about the foot, so it follows the front of the shin there instead of flipping round.
      let front = sub(kneeDir, mul(shinDir, dot(kneeDir, shinDir)));
      front = len(front) < 1e-4 ? P.f : norm(front);
      // The hint also gives way where it would point the toes back against the shin's front. The two are only
      // blended while they are less than a right angle or so apart, so the foot never flips through.
      const fdn = len(fd) < 1e-4 ? front : norm(fd);
      const sure = smooth(0.12, 0.45, len(fd)) * smooth(-0.2, 0.3, dot(front, fdn));
      fd = norm(lerp3(front, fdn, sure));
      t = add(ankle, add(mul(fd, 0.15), mul(shinDir, 0.06)));
      // Near the floor the foot stands flat on it, whatever the shin does, rather than digging its toes in.
      const ground = surfaceAt(bx, ankle);
      const flatW = smooth(0.2, 0.1, ankle[1] - ground);
      let h: V3 = [hint[0], 0, hint[2]];
      if (len(h) < 0.2) h = [P.f[0], 0, P.f[2]];
      if (flatW > 0 && len(h) > 1e-4) {
        h = norm(h);
        const drop = Math.max(0, ankle[1] - ground - 0.021);
        const reach = Math.sqrt(Math.max(0, FOOT_TOE * FOOT_TOE - Math.min(drop, FOOT_TOE) ** 2));
        const flatToe: V3 = [ankle[0] + h[0] * reach, ankle[1] - Math.min(drop, FOOT_TOE), ankle[2] + h[2] * reach];
        t = add(ankle, mul(norm(lerp3(sub(t, ankle), sub(flatToe, ankle), flatW)), FOOT_TOE));
      }
    }
    // Toes never go through the floor: tip the foot up about the ankle until the toe, and the tips of the toes
    // a little further on, clear it.
    // (A step under the toe counts whenever the ankle is above it, even if the toe has already dipped below its top.)
    const g = Math.max(surfaceAt(bx, [t[0], Math.max(t[1], ankle[1]), t[2]]), surfaceAt(bx, ankle));
    const lowY = Math.max(g + 0.014 - ankle[1], (g + 0.006 - ankle[1]) / 1.2);
    if (t[1] - ankle[1] < lowY && ankle[1] > g + 0.014) {
      const d = sub(t, ankle);
      const L = len(d);
      const hz = Math.hypot(d[0], d[2]) || 1e-6;
      const dy = Math.max(-L, lowY);
      const hr = Math.sqrt(Math.max(0, L * L - dy * dy));
      t = [ankle[0] + (d[0] / hz) * hr, ankle[1] + dy, ankle[2] + (d[2] / hz) * hr];
    }
    toe.push(t);
    // Heel: behind the ankle and toward the sole, in the foot's own plane.
    const a = norm(sub(t, ankle));
    let side = cross(shinDir, a);
    if (len(side) < 1e-4) side = P.l;
    let sole = cross(a, norm(side));
    // The sole faces away from the knee's front, judged about the knee's own axis, which stays clear even when the
    // toes point straight on along the shin (then the foot's plane is unclear and the heel would flip about).
    let hinge = cross(shinDir, kneeDir);
    if (len(hinge) < 1e-4) hinge = P.l;
    const ref = cross(a, norm(hinge));
    if (dot(sole, len(ref) > 0.2 ? ref : shinDir) < 0) sole = mul(sole, -1);
    const sure = smooth(0.1, 0.35, len(side));
    if (sure < 1 && len(ref) > 1e-4) sole = norm(lerp3(norm(ref), sole, sure));
    heel.push(add(ankle, add(mul(a, -0.0177), mul(norm(sole), 0.077))));
  });

  // Hands pressing on the floor lie flat on it, palm down, fingers toward the head.
  const flat: [number, number] = [0, 0];
  const hand = arms.map(([elbow, wrist], i) => {
    const fore = norm(sub(wrist, elbow));
    let dir = fore;
    if (p.wr) {
      let axis = cross(norm(sub(elbow, shoulder[i])), fore);
      axis = len(axis) < 1e-3 ? C.l : norm(axis);
      const a = p.wr * D;
      dir = norm(add(mul(fore, Math.cos(a)), mul(cross(axis, fore), Math.sin(a))));
    }
    const w = smooth(0.15, 0.09, wrist[1] - surfaceAt(bx, wrist)) * smooth(-0.15, -0.45, fore[1]);
    flat[i] = w;
    if (w <= 0) return dir;
    let h: V3 = [fore[0], 0, fore[2]];
    const toHead: V3 = [C.u[0], 0, C.u[2]];
    // Mostly toward the head; the forearm's lean adds a little.
    h = add(mul(len(toHead) > 0.2 ? norm(toHead) : [P.f[0], 0, P.f[2]], 1), mul(h, 0.5));
    h[1] = 0;
    if (len(h) < 1e-4) return dir;
    // Tipped up a little, so the heel of the hand and the curled fingertips both rest on the floor.
    h = norm(add(norm(h), [0, 0.38, 0]));
    return norm(lerp3(dir, h, w));
  }) as [V3, V3];

  return {
    P,
    C,
    L1,
    hand,
    head,
    neckTop,
    shoulder,
    elbow: [arms[0][0], arms[1][0]],
    wrist: [arms[0][1], arms[1][1]],
    hip,
    knee: [legs[0][0], legs[1][0]],
    ankle: [legs[0][1], legs[1][1]],
    toe: toe as [V3, V3],
    heel: heel as [V3, V3],
    elbowDir: [arms[0][2], arms[1][2]],
    kneeDir: [legs[0][2], legs[1][2]],
    flat,
  };
}

/**
 * How far the body reaches below the floor (positive) or stays above it (negative) for a set of joints:
 * the lowest point of the trunk, head, limbs, hands and feet, each with its own thickness.
 */
export function lowestPoint(J: Joints): number {
  let lo = Infinity;
  const at = (y: number) => {
    if (y < lo) lo = y;
  };
  // Trunk: an oval tube from the hips to the chest. The lowest point of an oval with half-axes a (sideways)
  // and b (front or back) is sqrt((a l.y)^2 + (b f.y)^2) below its centre.
  const tube = (p: V3, q: V3, F: Frame, a: number, front: number, back: number) => {
    const b = F.f[1] > 0 ? back : front;
    const r = Math.hypot(a * F.l[1], b * F.f[1]);
    at(Math.min(p[1], q[1]) - r);
  };
  tube(add(J.P.o, mul(J.P.u, -0.07)), J.L1, J.P, 0.15, 0.095, 0.11);
  tube(J.L1, add(J.C.o, mul(J.C.u, -0.06)), J.C, 0.15, 0.15, 0.11);
  at(J.head[1] - FLOOR.head);
  for (let i = 0; i < 2; i++) {
    at(J.hip[i][1] - 0.075);
    at(J.knee[i][1] - FLOOR.knee);
    at(J.ankle[i][1] - FLOOR.ankleMin);
    at(J.elbow[i][1] - FLOOR.elbow);
    at(J.shoulder[i][1] - 0.06);
    at(J.heel[i][1] - 0.008);
    at(J.toe[i][1] - 0.014);
    at(lerp3(J.heel[i], J.toe[i], 0.7)[1] - 0.012);
    // A flat hand rests on its palm; otherwise its fingertips reach about 0.17 m past the wrist.
    const tip = add(J.wrist[i], mul(J.hand[i], 0.16));
    at(J.wrist[i][1] - 0.03);
    at(tip[1] - (J.flat[i] > 0.5 ? 0.02 : 0.01));
  }
  return lo;
}

function shift(J: Joints, dy: number): Joints {
  if (!dy) return J;
  const up = (v: V3): V3 => [v[0], v[1] + dy, v[2]];
  const two = (v: [V3, V3]): [V3, V3] => [up(v[0]), up(v[1])];
  return {
    ...J,
    P: { ...J.P, o: up(J.P.o) },
    C: { ...J.C, o: up(J.C.o) },
    L1: up(J.L1),
    head: up(J.head),
    neckTop: up(J.neckTop),
    shoulder: two(J.shoulder),
    elbow: two(J.elbow),
    wrist: two(J.wrist),
    hip: two(J.hip),
    knee: two(J.knee),
    ankle: two(J.ankle),
    toe: two(J.toe),
    heel: two(J.heel),
  };
}

/**
 * Whether a motion stands, kneels or lies on the floor the whole time. Those are kept touching the floor every frame;
 * the rest (hanging, sitting on a bench, jumping) are only lifted when they would go through it.
 */
const grounded = new WeakMap<Motion, boolean>();
export function isGrounded(m: Motion): boolean {
  let g = grounded.get(m);
  if (g === undefined) {
    g = boxes(m.box).length === 0 && m.keys.every((k) => lowestPoint(solve(fill(k.pose), m.foot, [])) < 0.04);
    grounded.set(m, g);
  }
  return g;
}

// ---------- timeline ----------
/** Minimum-jerk timing, the smooth speed-up and slow-down of a practised human movement. */
const ease = (t: number) => t * t * t * (10 - 15 * t + 6 * t * t);

export function cycleLength(m: Motion) {
  return m.keys.reduce((s, k) => s + (k.hold ?? 0) + k.move, 0);
}

/** Joint positions at time t (seconds), looping, with the body resting on the floor. */
export function jointsAt(m: Motion, t: number): Joints {
  const J = rawJointsAt(m, t);
  const lo = lowestPoint(J);
  return shift(J, isGrounded(m) ? -lo : Math.max(0, -lo));
}

/**
 * A foot moving to a new spot lifts and swings over rather than sliding along the floor or through a step:
 * higher for a longer stride, and higher still when it steps up or down.
 */
function swing(a: Target, b: Target, e: number): number {
  if (!Array.isArray(a) || !Array.isArray(b)) return 0;
  const d = Math.hypot(b[0] - a[0], b[2] - a[2]);
  if (d < 0.08) return 0;
  const h = Math.min(0.12, 0.3 * d) + 0.3 * Math.abs(b[1] - a[1]);
  return 4 * e * (1 - e) * h;
}

/**
 * The two poses a move goes between. When only one of them places a toe, the other gets the toe where its foot
 * would point on its own, so the foot turns over smoothly instead of flicking at the start or end of the move.
 */
const toeCache = new WeakMap<Motion, [Full, Full][]>();
function toeEnds(m: Motion, full: Full[], i: number, bx: Box[]): [Full, Full] {
  let c = toeCache.get(m);
  if (!c) {
    c = full.map((a, j) => {
      const b = full[(j + 1) % full.length];
      const auto = (q: Full) => solve(q, m.foot, bx, straightLimbs(m, full)).toe;
      let a2 = a;
      let b2 = b;
      ([["tL", 0], ["tR", 1]] as const).forEach(([k, s]) => {
        if (a[k] && !b[k]) b2 = { ...b2, [k]: auto(b)[s] };
        else if (!a[k] && b[k]) a2 = { ...a2, [k]: auto(a)[s] };
      });
      return [a2, b2] as [Full, Full];
    });
    toeCache.set(m, c);
  }
  return c[i];
}

function rawJointsAt(m: Motion, t: number): Joints {
  const full = m.keys.map((k) => fill(k.pose));
  const bx = boxes(m.box);
  const st = straightLimbs(m, full);
  const total = cycleLength(m);
  let x = ((t % total) + total) % total;
  for (let i = 0; i < m.keys.length; i++) {
    const k = m.keys[i];
    const h = k.hold ?? 0;
    if (x < h) return solve(full[i], m.foot, bx, st);
    x -= h;
    if (x < k.move || i === m.keys.length - 1) {
      const [from, next] = toeEnds(m, full, i, bx);
      const e = ease(Math.min(1, x / k.move));
      const p = lerpPose(from, next, e);
      // Only a standing body steps; in a plank or on all fours the foot slides or the knee drives instead.
      // Decided once for the whole move, so the step arc never switches on or off half way.
      for (const f of Math.max(from.pel[1], next.pel[1]) > 0.7 ? (["fL", "fR"] as const) : []) {
        const a = from[f];
        const b = next[f];
        const up = swing(a, b, e);
        if (up && Array.isArray(a) && Array.isArray(b)) {
          // Stepping up onto something the foot rises first and then travels over; stepping down it travels out
          // first and then drops, so the toes clear the edge instead of cutting through it.
          const u = Math.min(1, x / k.move);
          const dy = b[1] - a[1];
          // Only for a real step: the foot stands on the floor, a step or a box at both ends.
          const planted = (v: V3) => v[1] - surfaceAt(bx, v) < 0.12;
          const w = planted(a) && planted(b) ? smooth(0.04, 0.12, Math.abs(dy)) : 0;
          const ev = dy > 0 ? ease(Math.min(1, u / 0.7)) : ease(Math.max(0, (u - 0.3) / 0.7));
          const eh = dy > 0 ? ease(Math.max(0, (u - 0.2) / 0.8)) : ease(Math.min(1, u / 0.8));
          const he = lerp(e, eh, w);
          const ve = lerp(e, ev, w);
          p[f] = [lerp(a[0], b[0], he), lerp(a[1], b[1], ve) + up, lerp(a[2], b[2], he)];
        } else if (up) {
          const v = p[f] as V3;
          p[f] = [v[0], v[1] + up, v[2]];
        }
      }
      return solve(p, m.foot, bx, st);
    }
    x -= k.move;
  }
  return solve(full[0], m.foot, bx, st);
}

/** A good still frame: the pose half way through the first move. */
export function stillTime(m: Motion) {
  const k = m.keys[0];
  return (k.hold ?? 0) + k.move;
}

// ---------- effort and heat ----------
/** How hard the worked muscles on each side are working at time t, 0 to 1. */
export function effortAt(m: Motion, t: number): [number, number] {
  const total = cycleLength(m);
  const keyEffort = (i: number): [number, number] => {
    const e = m.keys[i].effort ?? (i === 0 ? 0 : 1);
    return typeof e === "number" ? [e, e] : e;
  };
  let x = ((t % total) + total) % total;
  let e: [number, number] = keyEffort(0);
  for (let i = 0; i < m.keys.length; i++) {
    const k = m.keys[i];
    const h = k.hold ?? 0;
    if (x < h) {
      e = keyEffort(i);
      break;
    }
    x -= h;
    if (x < k.move || i === m.keys.length - 1) {
      const a = keyEffort(i);
      const b = keyEffort((i + 1) % m.keys.length);
      const f = ease(Math.min(1, x / k.move));
      e = [lerp(a[0], b[0], f), lerp(a[1], b[1], f)];
      break;
    }
    x -= k.move;
  }
  const rest = m.rest ?? 0;
  const out: [number, number] = [rest + (1 - rest) * e[0], rest + (1 - rest) * e[1]];
  if (m.side === "L") out[1] = 0;
  if (m.side === "R") out[0] = 0;
  return out;
}

/** Muscles warm up quickly while they work and cool down more slowly as they relax. */
const WARM_UP = 0.3;
const COOL_DOWN = 0.9;

/**
 * Heat of the worked muscles over the loop, per side, 0 (relaxed) to 1 (working hard).
 * It trails the effort a little, so a muscle keeps some warmth after a hard part.
 */
export function heatTrack(m: Motion): (t: number) => [number, number] {
  const total = cycleLength(m);
  const n = Math.max(60, Math.ceil(total * 30));
  const dt = total / n;
  const table = new Float32Array(n * 2);
  const h = effortAt(m, 0);
  // Run the loop a few times so the start of the stored loop matches its end.
  for (let lap = 0; lap < 4; lap++) {
    for (let i = 0; i < n; i++) {
      const e = effortAt(m, i * dt);
      for (let s = 0; s < 2; s++) {
        const tau = e[s] > h[s] ? WARM_UP : COOL_DOWN;
        h[s] += (e[s] - h[s]) * (1 - Math.exp(-dt / tau));
        if (lap === 3) table[i * 2 + s] = h[s];
      }
    }
  }
  return (t: number) => {
    const x = ((((t % total) + total) % total) / dt) % n;
    const i = Math.floor(x);
    const j = (i + 1) % n;
    const f = x - i;
    return [lerp(table[i * 2], table[j * 2], f), lerp(table[i * 2 + 1], table[j * 2 + 1], f)];
  };
}

// ---------- drawing primitives ----------
export type Paint = "body" | "skin" | "db" | "band" | "frame" | "cable";
/** Which hand a prop moves with: 0 left, 1 right, 2 both (the middle of a bar held in both hands). */
export type HandTag = 0 | 1 | 2;
export type Prim =
  /** zb moves it back or forward in the draw order, in metres. ha and hb: the hand each end is held in, if any. */
  | { k: "line"; a: V3; b: V3; w: number; paint: Paint; zb?: number; ha?: HandTag; hb?: HandTag }
  | { k: "ball"; c: V3; r: number; paint: Paint; h?: HandTag }
  /** A flat round plate centred on c, facing n. */
  | { k: "disc"; c: V3; n: V3; r: number; paint: Paint; h?: HandTag }
  /** A solid made of convex parts, drawn as one shape with one outline: each part is the hull of its points. */
  | { k: "hull"; parts: V3[][]; paint: Paint; zb: number }
  /** A muscle belly from a to b, widest in the middle. s is the side, 0 left, 1 right. */
  | { k: "mus"; a: V3; b: V3; w: number; id?: MuscleId; s: 0 | 1; n?: V3; zb?: number }
  /** A broad muscle lying on the body: its outline, which way it faces, fibre lines, and a lift in the draw order. */
  | { k: "pat"; pts: V3[]; n: V3; id?: MuscleId; s: 0 | 1; fib: [V3, V3][]; zb: number };

/** Point on a limb segment: t along it, then `fo` toward `front` and `lo` toward `out`, both made square to the limb. */
function limb(a: V3, b: V3, front: V3, out: V3) {
  const ax = norm(sub(b, a));
  let f = sub(front, mul(ax, dot(front, ax)));
  if (len(f) < 1e-4) f = Math.abs(ax[1]) < 0.9 ? cross(ax, [0, 1, 0]) : cross(ax, [1, 0, 0]);
  f = norm(f);
  let l = cross(ax, f);
  if (dot(l, out) < 0) l = mul(l, -1);
  return (t: number, fo = 0, lo = 0): V3 => add(lerp3(a, b, t), add(mul(f, fo), mul(l, lo)));
}

/** A point beside a limb axis, pushed `r` toward `dir` (made square to the limb). */
function beside(p: V3, axis: V3, dir: V3, r: number): V3 {
  const ax = norm(axis);
  const d = sub(dir, mul(ax, dot(dir, ax)));
  return len(d) < 1e-4 ? p : add(p, mul(norm(d), r));
}

/** Directions spread over a sphere, for rounding off joints in a hull. */
const BALL: V3[] = (() => {
  const out: V3[] = [];
  for (let i = 0; i < 4; i++) {
    const y = -0.75 + i * 0.5;
    const r = Math.sqrt(1 - y * y);
    for (let k = 0; k < 8; k++) out.push([r * Math.cos((k + i * 0.5) * (Math.PI / 4)), y, r * Math.sin((k + i * 0.5) * (Math.PI / 4))]);
  }
  out.push([0, 1, 0], [0, -1, 0]);
  return out;
})();

/** Builds the shapes for one moment of a motion. */
export function primsAt(m: Motion, t: number): Prim[] {
  const J = jointsAt(m, t);
  const out: Prim[] = [];
  const holding = holdsAt(m, J).map(Boolean);
  const line = (a: V3, b: V3, w: number, paint: Paint = "body") => out.push({ k: "line", a, b, w, paint });
  /**
   * A spindle-shaped belly from a to b, w wide at its fullest. `core` is the point on the bone under it, for shading;
   * `zb` lifts it in the draw order. On a limb, its distance from the bone plus half its width stays within
   * a few millimetres of the limb's own radius, so the belly lies on the limb rather than hanging off it.
   */
  const mus = (a: V3, b: V3, w: number, s: 0 | 1, id?: MuscleId, core?: V3, zb = 0) =>
    out.push({ k: "mus", a, b, w, id, s, n: core ? norm(sub(lerp3(a, b, 0.5), core)) : undefined, zb });
  /** A broad muscle lying on the body, given by its outline. `zb` lifts it in the draw order. */
  const pat = (pts: V3[], n: V3, s: 0 | 1, id: MuscleId, fib: [V3, V3][] = [], zb = 0) =>
    out.push({ k: "pat", pts, n, s, id, fib, zb });

  const N = J.C.o;
  const ch = (v: V3, s = 1): V3 => inFrame(J.C, [v[0] * s, v[1], v[2]]);
  const pel = (v: V3, s = 1): V3 => inFrame(J.P, [v[0] * s, v[1], v[2]]);

  // The trunk's surface, as an oval tube around the spine. th is the angle round it:
  // 0 is the front midline, PI/2 the side, PI the back midline. y is height in the frame.
  // The chest frame's origin is the spine at the base of the neck, so the chest's front is about +0.18
  // and its back about -0.04 along C.f. The pelvis frame's origin is the centre of the hip joints.
  const oval = (F: Frame, ys: number[], wide: number[], front: number[], back: number[], mid: number) => {
    const at = (y: number, v: number[]) => {
      if (y >= ys[0]) return v[0];
      for (let i = 1; i < ys.length; i++) {
        if (y >= ys[i]) return lerp(v[i - 1], v[i], (ys[i - 1] - y) / (ys[i - 1] - ys[i]));
      }
      return v[v.length - 1];
    };
    const normalAt = (th: number, y: number, s: number): V3 => {
      const a = at(y, wide);
      const b = Math.cos(th) >= 0 ? at(y, front) : at(y, back);
      return dirInFrame(F, norm([(s * Math.sin(th)) / a, 0, Math.cos(th) / b]));
    };
    const point = (th: number, y: number, s: number, lift = 0.003): V3 => {
      const a = at(y, wide);
      const b = Math.cos(th) >= 0 ? at(y, front) : at(y, back);
      return add(inFrame(F, [s * a * Math.sin(th), y, mid + b * Math.cos(th)]), mul(normalAt(th, y, s), lift));
    };
    return { point, normalAt };
  };
  const chest = oval(J.C, [0.02, -0.1, -0.22, -0.32, -0.46], [0.15, 0.17, 0.16, 0.135, 0.13], [0.09, 0.112, 0.108, 0.098, 0.095], [0.09, 0.105, 0.1, 0.09, 0.09], 0.07);
  const hips = oval(J.P, [0.16, 0.06, -0.04, -0.14], [0.135, 0.15, 0.16, 0.15], [0.09, 0.095, 0.09, 0.08], [0.09, 0.11, 0.125, 0.11], 0.02);
  const BK = Math.PI;

  // Trunk underneath the muscles: the same ovals the broad muscles lie on, so they never stick out past it.
  // The rib cage, the waist and the pelvis are each convex, and drawn as one shape.
  const ring = (o: typeof chest, y: number) => Array.from({ length: 18 }, (_, k) => o.point((k / 18) * 2 * Math.PI, y, 1, 0));
  // A ring of the given half-width and depth, centred `fz` in front of the frame's origin.
  const ellipse = (F: Frame, y: number, a: number, fz: number, b: number) =>
    Array.from({ length: 14 }, (_, k): V3 => {
      const th = (k / 14) * 2 * Math.PI;
      return inFrame(F, [a * Math.sin(th), y, fz + b * Math.cos(th)]);
    });
  out.push({
    k: "hull",
    parts: [
      // The rib cage, with the trapezius sloping up from the shoulders to the neck.
      // The shoulder joints are part of it, so the shoulders round off into the arms instead of ending in a bar.
      [-0.04, -0.1, -0.22, -0.32, -0.46]
        .flatMap((y) => ring(chest, y))
        .concat(ellipse(J.C, 0.01, 0.13, 0.06, 0.08), ellipse(J.C, 0.075, 0.075, 0.035, 0.05))
        .concat(J.shoulder.flatMap((c) => BALL.map((d) => add(c, mul(d, 0.05))))),
      // The waist reaches well into both, so muscles running from ribs to pelvis stay on it as the trunk bends.
      [-0.3, -0.38, -0.46].flatMap((y) => ring(chest, y)).concat([0.16, 0.06, -0.04].flatMap((y) => ring(hips, y))),
      // The pelvis, rounding in under the buttocks.
      [0.16, 0.06, -0.04, -0.12].flatMap((y) => ring(hips, y)).concat(ellipse(J.P, -0.17, 0.1, 0.0, 0.08)),
    ],
    paint: "body",
    zb: -0.05,
  });

  // Neck and head. The neck is always drawn behind the head and the trapezius.
  out.push({ k: "line", a: add(N, mul(J.C.f, 0.03)), b: J.neckTop, w: 0.085, paint: "skin", zb: -0.15 });
  out.push({ k: "ball", c: J.head, r: BODY.skull * 0.88, paint: "skin" });

  for (let i = 0; i < 2; i++) {
    const side = (i === 0 ? 1 : -1) as 1 | -1;
    const si = i as 0 | 1;
    const sh = J.shoulder[i];
    const el = J.elbow[i];
    const wr = J.wrist[i];
    const outC = mul(J.C.l, side);
    const outP = mul(J.P.l, side);
    // The elbow points to the back of the arm; the knee points to the front of the leg.
    const upper = limb(sh, el, J.elbowDir[i], outC);
    const fore = limb(el, wr, J.elbowDir[i], outC);
    const thigh = limb(J.hip[i], J.knee[i], J.kneeDir[i], outP);
    const shin = limb(J.knee[i], J.ankle[i], J.kneeDir[i], outP);
    const armAxis = sub(el, sh);
    const T = (th: number, y: number, lift?: number) => chest.point(th, y, side, lift);
    const TN = (th: number, y: number) => chest.normalAt(th, y, side);
    const H = (th: number, y: number, lift?: number) => hips.point(th, y, side, lift);
    const HN = (th: number, y: number) => hips.normalAt(th, y, side);

    // Limbs underneath. Radii: upper arm 0.045, forearm 0.034, thigh 0.066, shin 0.042.
    line(sh, el, 0.09);
    line(el, wr, 0.068);
    line(J.hip[i], J.knee[i], 0.132);
    line(J.knee[i], J.ankle[i], 0.084);

    // Hands and feet. A hand holding something is a short fist round it.
    const held = holding[i];
    line(wr, add(wr, mul(J.hand[i], held ? 0.07 : 0.09)), held ? 0.066 : 0.055, "skin");
    line(J.heel[i], J.toe[i], 0.05, "skin");
    line(J.ankle[i], J.heel[i], 0.05, "skin");

    // Chest: a fan from the collarbone and breastbone, gathering into a tendon at the front of the armpit.
    // Front of the armpit: part way from the chest's edge to the arm, so it follows the arm without leaving the body.
    const apF = lerp3(T(1.12, -0.07, 0.005), beside(lerp3(sh, el, 0.18), armAxis, J.C.f, 0.025), 0.4);
    pat(
      [T(0.04, -0.03), T(0.42, -0.01), T(0.85, -0.03), apF, T(1.02, -0.16), T(0.75, -0.235), T(0.4, -0.25), T(0.06, -0.21)],
      TN(0.45, -0.12),
      si,
      "chest",
      [T(0.05, -0.05), T(0.05, -0.11), T(0.07, -0.17), T(0.25, -0.22), T(0.45, -0.02)].map((p) => [p, apF] as [V3, V3]),
      0.01,
    );

    // Shoulder caps: front, side and rear heads over the joint, meeting in one tendon partway down the arm.
    // Points are [along the upper arm, angle round it (0 front, 90 outside, 180 back), distance from the bone].
    // "Front" here follows the chest, not the elbow: it turns up as the arm reaches forward and down as it goes back.
    const armDir = norm(armAxis);
    // Likewise its outside turns up as the arm lifts out to the side.
    const shoulderCap = limb(sh, el, add(J.C.f, mul(J.C.u, dot(armDir, J.C.f))), add(outC, mul(J.C.u, Math.max(0, dot(armDir, outC)))));
    const cap = (t: number, deg: number, r: number) => shoulderCap(t, r * Math.cos(deg * D), r * Math.sin(deg * D));
    // Round bellies, so each head stays visible as a bulge from any side.
    mus(cap(-0.02, 30, 0.03), cap(0.42, 70, 0.024), 0.064, si, "front-delts", shoulderCap(0.18), 0.06);
    mus(cap(-0.03, 90, 0.03), cap(0.44, 90, 0.025), 0.064, si, "side-delts", shoulderCap(0.18), 0.06);
    mus(cap(-0.02, 150, 0.03), cap(0.42, 110, 0.024), 0.064, si, "rear-delts", shoulderCap(0.18), 0.06);

    // Upper arm and forearm.
    mus(upper(0.24, -0.022), upper(0.9, -0.018), 0.056, si, "biceps", upper(0.55));
    mus(upper(0.14, 0.022), upper(0.92, 0.018), 0.06, si, "triceps", upper(0.5));
    mus(fore(0.04, -0.012, -0.008), fore(0.68, -0.008), 0.044, si, "forearms", fore(0.35));
    mus(fore(0.02, 0.01, 0.01), fore(0.62, 0.008, 0.006), 0.042, si, "forearms", fore(0.32));

    // Trapezius: the upper part slopes from the skull to the shoulder tip; the rest is a kite down the spine.
    const back = (v: V3) => ch(v, side);
    pat(
      [back([0.0, 0.1, 0.0]), back([0.035, 0.1, 0.004]), back([0.08, 0.035, 0.03]), back([0.155, 0.005, 0.04]), back([0.18, -0.025, 0.005]), T(BK - 0.95, -0.01, 0.005), T(BK - 0.45, -0.015, 0.005), T(BK, -0.005, 0.005)],
      dirInFrame(J.C, norm([side * 0.25, 0.65, -0.72])),
      si,
      "traps",
      [[back([0.02, 0.08, 0.0]), back([0.15, -0.005, 0.03])], [back([0.0, 0.03, -0.02]), back([0.16, -0.02, 0.01])]],
      0.012,
    );
    pat(
      [T(BK, -0.015, 0.005), T(BK - 0.45, -0.025, 0.005), T(BK - 1.0, -0.035, 0.005), T(BK - 0.62, -0.15, 0.005), T(BK - 0.28, -0.3, 0.005), T(BK, -0.43, 0.005)],
      TN(BK - 0.4, -0.18),
      si,
      "traps",
      [[T(BK, -0.08), T(BK - 0.9, -0.06)], [T(BK, -0.2), T(BK - 0.75, -0.1)], [T(BK, -0.36), T(BK - 0.6, -0.14)]],
      0.012,
    );

    // Upper back: the muscles over the shoulder blade, partly under the trapezius.
    pat(
      [T(BK - 0.25, -0.08), T(BK - 1.12, -0.08), T(BK - 1.28, -0.17), T(BK - 0.95, -0.255), T(BK - 0.28, -0.24)],
      TN(BK - 0.7, -0.16),
      si,
      "upper-back",
      [[T(BK - 0.3, -0.12), T(BK - 1.1, -0.11)], [T(BK - 0.3, -0.2), T(BK - 1.15, -0.18)]],
      0.004,
    );

    // Lats: a wide wing from the armpit, round the side and down to the lower back.
    const apB = lerp3(T(BK - 1.18, -0.1, 0.005), beside(lerp3(sh, el, 0.14), armAxis, mul(J.C.f, -1), 0.025), 0.4);
    pat(
      [apB, T(BK - 1.05, -0.17), T(BK - 0.42, -0.27), T(BK - 0.08, -0.43), H(BK - 0.12, 0.12), H(BK - 0.85, 0.14), T(1.66, -0.37), T(1.52, -0.21), T(1.56, -0.11)],
      TN(BK - 0.9, -0.28),
      si,
      "lats",
      [T(BK - 0.35, -0.3), T(BK - 0.15, -0.4), H(BK - 0.5, 0.13), T(1.7, -0.3)].map((p) => [p, apB] as [V3, V3]),
      0.004,
    );

    // Lower back: the long columns either side of the spine.
    pat(
      [T(BK - 0.04, -0.24, 0.005), T(BK - 0.3, -0.26, 0.005), T(BK - 0.36, -0.42, 0.005), H(BK - 0.38, 0.1, 0.005), H(BK - 0.28, 0.0, 0.005), H(BK - 0.04, -0.02, 0.005)],
      TN(BK - 0.2, -0.36),
      si,
      "lower-back",
      [[T(BK - 0.17, -0.26), H(BK - 0.17, 0.0)]],
      0.008,
    );

    // Abs: three blocks on each side of the midline, then a longer one down to the pubic bone.
    for (const [y0, y1] of [[-0.205, -0.28], [-0.29, -0.365], [-0.375, -0.45]]) {
      const ym = (y0 + y1) / 2;
      pat(
        [T(0.035, y0 - 0.006, 0.005), T(0.2, y0, 0.005), T(0.37, y0 - 0.004, 0.005), T(0.41, ym, 0.005), T(0.37, y1 + 0.004, 0.005), T(0.2, y1, 0.005), T(0.035, y1 + 0.006, 0.005)],
        TN(0.22, ym),
        si,
        "abs",
        [],
        0.006,
      );
    }
    pat(
      [T(0.035, -0.462, 0.005), T(0.37, -0.462, 0.005), H(0.34, 0.07, 0.005), H(0.15, -0.02, 0.005), H(0.035, -0.035, 0.005)],
      HN(0.15, 0.05),
      si,
      "abs",
      [],
      0.006,
    );

    // Obliques: down and forward from the lower ribs to the hip bone and the edge of the abs.
    pat(
      [T(0.62, -0.2), T(1.05, -0.17), T(1.45, -0.25), H(1.4, 0.12), H(0.95, 0.11), H(0.5, 0.04), T(0.44, -0.43), T(0.44, -0.3)],
      TN(0.95, -0.34),
      si,
      "obliques",
      [[T(1.0, -0.19), T(0.5, -0.33)], [T(1.35, -0.27), T(0.46, -0.44)], [T(1.42, -0.36), H(0.58, 0.05)]],
      0.002,
    );

    // Hips: the big glute over the buttock, the outer glute above it at the side.
    // Where the glute wraps round toward the thigh bone, kept on the hip so it can't swing off the body.
    const gIns = H(BK - 1.45, -0.13, 0.005);
    pat(
      [H(BK - 0.04, 0.12, 0.005), H(BK - 0.75, 0.13, 0.005), H(BK - 1.3, 0.03, 0.005), gIns, H(BK - 0.95, -0.12, 0.005), H(BK - 0.4, -0.15, 0.005), H(BK - 0.04, -0.09, 0.005)],
      HN(BK - 0.55, -0.01),
      si,
      "glutes",
      [H(BK - 0.08, 0.08), H(BK - 0.1, 0.0), H(BK - 0.25, -0.08), H(BK - 0.5, 0.12)].map((p) => [p, gIns] as [V3, V3]),
      0.01,
    );
    const gMed = H(1.62, -0.06);
    pat(
      [H(BK - 0.8, 0.16), H(1.45, 0.15), H(1.3, 0.07), gMed, H(BK - 1.25, 0.04)],
      HN(BK - 1.4, 0.1),
      si,
      "glute-med",
      [[H(BK - 1.0, 0.14), gMed], [H(1.5, 0.13), gMed]],
      0.002,
    );
    mus(H(0.42, 0.06), thigh(0.22, 0.03, -0.01), 0.045, si, "hip-flexors", pel([0.06, 0.05, 0.0], side));

    // Thigh: three quad heads in front, hamstrings behind, inner thigh between.
    mus(thigh(0.1, 0.032), thigh(0.94, 0.026), 0.072, si, "quads", thigh(0.5));
    mus(thigh(0.22, 0.008, 0.034), thigh(0.9, 0.008, 0.028), 0.066, si, "quads", thigh(0.55));
    mus(thigh(0.55, 0.018, -0.03), thigh(0.95, 0.014, -0.024), 0.06, si, "quads", thigh(0.75));
    mus(thigh(0.04, 0.0, -0.034), thigh(0.6, 0, -0.03), 0.064, si, "adductors", thigh(0.3));
    mus(thigh(0.1, -0.03, 0.016), thigh(0.93, -0.026, 0.016), 0.056, si, "hamstrings", thigh(0.5));
    mus(thigh(0.1, -0.03, -0.016), thigh(0.93, -0.026, -0.016), 0.056, si, "hamstrings", thigh(0.5));

    // Lower leg: two calf heads behind, the shin muscle in front.
    mus(shin(0.04, -0.026, 0.012), shin(0.6, -0.022, 0.008), 0.054, si, "calves", shin(0.3));
    mus(shin(0.04, -0.026, -0.012), shin(0.55, -0.022, -0.008), 0.05, si, "calves", shin(0.3));
    mus(shin(0.08, 0.016, 0.01), shin(0.85, 0.014, 0.008), 0.034, si, undefined, shin(0.45));
  }

  addProps(out, m, J);
  return out;
}

/** The props for one moment (dumbbells, bars, bands, machines), without the body. */
export function propsAt(m: Motion, t: number): Prim[] {
  const out: Prim[] = [];
  addProps(out, m, jointsAt(m, t));
  return out;
}

function addProps(out: Prim[], m: Motion, J: Joints) {
  if (m.db) addDumbbells(out, m.db, J);
  const anchor = (a: Anchor): V3 => {
    switch (a) {
      case "handL":
        return J.wrist[0];
      case "handR":
        return J.wrist[1];
      case "hands":
        return lerp3(add(J.wrist[0], mul(J.hand[0], 0.045)), add(J.wrist[1], mul(J.hand[1], 0.045)), 0.5);
      case "ankleL":
        return J.ankle[0];
      case "ankleR":
        return J.ankle[1];
      case "toeL":
        return lerp3(J.ankle[0], J.toe[0], 0.7);
      case "toeR":
        return lerp3(J.ankle[1], J.toe[1], 0.7);
      case "hips":
        return J.P.o;
    }
  };
  for (const [a, b] of m.bands ?? []) out.push({ k: "line", a: anchor(a), b: anchor(b), w: 0.022, paint: "band", ha: handOf(a), hb: handOf(b) });
  if (m.bar) addBar(out, m.bar, J);
  const gearPt = (g: GearPt): V3 =>
    typeof g === "string" ? anchor(g) : typeof g[0] === "string" ? add(anchor(g[0]), g[1] as V3) : (g as V3);
  for (const g of m.gear ?? []) {
    const paint: Paint = g.kind === "cable" ? "cable" : g.kind === "metal" ? "db" : "frame";
    out.push({ k: "line", a: gearPt(g.a), b: gearPt(g.b), w: g.w ?? (g.kind === "cable" ? 0.008 : 0.045), paint, ha: gearHand(g.a), hb: gearHand(g.b) });
  }
  if (m.ankleBand) {
    const fwd = norm(sub(J.toe[0], J.heel[0]));
    for (const s of [1, -1]) {
      const o = mul(fwd, 0.035 * s);
      out.push({ k: "line", a: add(J.ankle[0], o), b: add(J.ankle[1], o), w: 0.02, paint: "band" });
    }
  }
}

/** Where a hand holds things: the middle of the grip, a little past the wrist. */
export const gripPoint = (J: Joints, i: number): V3 => add(J.wrist[i], mul(J.hand[i], 0.045));

const handOf = (a: Anchor): HandTag | undefined => (a === "handL" ? 0 : a === "handR" ? 1 : a === "hands" ? 2 : undefined);
const gearHand = (g: GearPt): HandTag | undefined =>
  typeof g === "string" ? handOf(g) : typeof g[0] === "string" ? handOf(g[0] as Anchor) : undefined;

/** The dumbbell's handle direction in each hand. */
function dumbbellAxis(db: Dumbbell, J: Joints, i: number): V3 {
  if (db.axis) {
    const s = spec(db.axis);
    return norm(s.kind === "w" ? s.v : dirInFrame(s.kind === "c" ? J.C : J.P, s.v));
  }
  const fore = J.hand[i];
  const ref = db.grip === "x" ? J.C.l : db.grip === "f" ? J.C.f : db.grip === "u" ? J.C.u : null;
  if (!ref) {
    const a = cross(fore, J.C.l);
    return norm(len(a) < 1e-3 ? J.C.f : a);
  }
  const a = sub(ref, mul(fore, dot(ref, fore)));
  return norm(len(a) < 1e-3 ? J.C.f : a);
}

/** A kettlebell's handle direction: across the hand, as near the chest's left-right as it can be. */
function kettleAxis(along: V3, J: Joints): V3 {
  const d = norm(along);
  const a = sub(J.C.l, mul(d, dot(J.C.l, d)));
  return len(a) < 1e-3 ? J.C.l : norm(a);
}

function addDumbbells(out: Prim[], db: Dumbbell, J: Joints) {
  // A dumbbell sized like a real one, so it reads at phone size: a thick handle a hand's width and a bit,
  // and round heads wider than the wrist.
  const bar = (c: V3, axis: V3, h?: HandTag) => {
    const a = norm(axis);
    out.push({ k: "line", a: add(c, mul(a, -0.07)), b: add(c, mul(a, 0.07)), w: 0.03, paint: "db", ha: h, hb: h });
    for (const s of [1, -1]) {
      out.push({ k: "line", a: add(c, mul(a, s * 0.068)), b: add(c, mul(a, s * 0.128)), w: 0.105, paint: "db", ha: h, hb: h });
    }
  };
  const inHand = (i: number) => gripPoint(J, i);
  if (db.bell) {
    // A kettlebell: a handle across the grip and a round bell below it.
    const kettle = (c: V3, along: V3, h: HandTag) => {
      const d = norm(along);
      const a = kettleAxis(along, J);
      for (const s of [1, -1]) out.push({ k: "line", a: add(c, mul(a, s * 0.065)), b: add(add(c, mul(a, s * 0.065)), mul(d, 0.075)), w: 0.024, paint: "db", ha: h, hb: h });
      out.push({ k: "line", a: add(c, mul(a, -0.065)), b: add(c, mul(a, 0.065)), w: 0.026, paint: "db", ha: h, hb: h });
      out.push({ k: "ball", c: add(c, mul(d, 0.14)), r: 0.095, paint: "db", h });
    };
    const dir = (i: number): V3 => (db.bell === "down" ? [0, -1, 0] : J.hand[i]);
    if (db.at === "both" || db.at === "L") kettle(inHand(0), dir(0), 0);
    if (db.at === "both" || db.at === "R") kettle(inHand(1), dir(1), 1);
    if (db.at === "one") kettle(lerp3(inHand(0), inHand(1), 0.5), db.bell === "down" ? [0, -1, 0] : norm(add(J.hand[0], J.hand[1])), 2);
    return;
  }
  if (db.at === "both" || db.at === "L") bar(inHand(0), dumbbellAxis(db, J, 0), 0);
  if (db.at === "both" || db.at === "R") bar(inHand(1), dumbbellAxis(db, J, 1), 1);
  if (db.at === "one") bar(lerp3(inHand(0), inHand(1), 0.5), db.axis ? dumbbellAxis(db, J, 0) : J.C.l, 2);
  if (db.at === "hips") bar(inFrame(J.P, [0, 0.03, 0.15]), J.P.l);
}

/** A straight bar through both hands, with weight plates near the ends when it is a barbell. */
function addBar(out: Prim[], bar: Bar, J: Joints) {
  const a = gripPoint(J, 0);
  const b = gripPoint(J, 1);
  const c = lerp3(a, b, 0.5);
  const ax = len(sub(a, b)) < 1e-3 ? J.C.l : norm(sub(a, b));
  const at = (d: number) => add(c, mul(ax, d));
  out.push({ k: "line", a: at(-bar.half), b: at(bar.half), w: 0.03, paint: "db", ha: 2, hb: 2 });
  if (!bar.plates) return;
  for (const s of [1, -1]) {
    // Two plates a little apart so they read as thick from the front, and a collar inside them.
    for (const d of [bar.half - 0.2, bar.half - 0.14]) out.push({ k: "disc", c: at(s * d), n: ax, r: 0.19, paint: "db", h: 2 });
    out.push({ k: "line", a: at(s * (bar.half - 0.24)), b: at(s * (bar.half - 0.22)), w: 0.06, paint: "db", ha: 2, hb: 2 });
  }
}

/**
 * What a hand holds: a handle or bar to close round. axis is the handle's direction when it has one the hand should
 * line up with (a dumbbell, kettlebell or bar); null for a cable handle, band or rope, where the hand just closes.
 */
export type Hold = { axis: V3 | null; firm: number };

/** Nearest point to p on the segment a-b. */
function nearestOn(p: V3, a: V3, b: V3): V3 {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  if (l2 < 1e-9) return a;
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2));
  return add(a, mul(ab, t));
}

/** What each hand holds in this moment, if anything. Hands flat on the floor hold nothing. */
export function holdsAt(m: Motion, J: Joints): [Hold | null, Hold | null] {
  const out: [Hold | null, Hold | null] = [null, null];
  const set = (i: number, h: Hold) => {
    if (J.flat[i] > 0.5) return;
    const cur = out[i];
    if (!cur || (!cur.axis && h.axis)) out[i] = h;
  };
  const db = m.db;
  if (db) {
    for (const i of [0, 1]) {
      const mine = db.at === "both" || db.at === (i === 0 ? "L" : "R");
      if (!mine && db.at !== "one") continue;
      if (db.bell) set(i, { axis: db.at === "one" ? null : kettleAxis(db.bell === "down" ? [0, -1, 0] : J.hand[i], J), firm: 1 });
      else set(i, { axis: db.at === "one" ? null : dumbbellAxis(db, J, i), firm: 1 });
    }
  }
  if (m.bar) {
    const ax = norm(sub(gripPoint(J, 0), gripPoint(J, 1)));
    set(0, { axis: ax, firm: 1 });
    set(1, { axis: ax, firm: 1 });
  }
  const anchored = (a: Anchor) => {
    if (a === "handL" || a === "hands") set(0, { axis: null, firm: 0.85 });
    if (a === "handR" || a === "hands") set(1, { axis: null, firm: 0.85 });
  };
  for (const [a, b] of m.bands ?? []) {
    anchored(a);
    anchored(b);
  }
  for (const g of m.gear ?? []) {
    for (const e of [g.a, g.b]) {
      const a = typeof e === "string" ? e : typeof e[0] === "string" ? (e[0] as Anchor) : null;
      if (a) anchored(a);
    }
    // A fixed handle or bar (a pull-up bar, dip bars, machine handles) that a hand is on.
    if (g.kind !== "metal" || typeof g.a === "string" || typeof g.b === "string") continue;
    if (typeof g.a[0] === "string" || typeof g.b[0] === "string") continue;
    const a = g.a as V3;
    const b = g.b as V3;
    for (const i of [0, 1]) {
      const p = gripPoint(J, i);
      if (len(sub(nearestOn(p, a, b), p)) < 0.13) set(i, { axis: norm(sub(b, a)), firm: 1 });
    }
  }
  return out;
}

/** Points round a disc, for drawing and framing it. */
function discPoints(c: V3, n: V3, r: number, steps = 18): V3[] {
  const nn = norm(n);
  let u = cross(nn, [0, 1, 0]);
  if (len(u) < 1e-3) u = cross(nn, [1, 0, 0]);
  u = norm(u);
  const v = cross(nn, u);
  const pts: V3[] = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * 2 * Math.PI;
    pts.push(add(c, add(mul(u, Math.cos(a) * r), mul(v, Math.sin(a) * r))));
  }
  return pts;
}

export const boxes = (b: Motion["box"]): Box[] => (!b ? [] : Array.isArray(b[0]) ? (b as Box[]) : [b as Box]);

// ---------- camera ----------
/** zoom 1 fits the whole move; panX/panY shift the zoomed picture in CSS pixels. */
export type View = { yaw: number; pitch: number; zoom?: number; panX?: number; panY?: number };
export type Fit = { centre: V3; across: number; half: number };

/** Centre and extent that hold every pose of the motion, so it never leaves the frame when turned. */
export function fitMotion(m: Motion): Fit {
  const pts: V3[] = [];
  const total = cycleLength(m);
  for (let i = 0; i < 24; i++) {
    for (const p of primsAt(m, (i / 24) * total)) {
      if (p.k === "pat") pts.push(...p.pts);
      else if (p.k === "disc") pts.push(...discPoints(p.c, p.n, p.r, 8));
      else if (p.k === "hull") for (const part of p.parts) pts.push(...part);
      else if (p.k !== "ball") pts.push(p.a, p.b);
      else pts.push(add(p.c, [0, p.r, 0]), add(p.c, [0, -p.r, 0]));
    }
  }
  const lo: V3 = [Infinity, 0, Infinity];
  const hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (const p of pts) for (let i = 0; i < 3; i++) (lo[i] = Math.min(lo[i], p[i])), (hi[i] = Math.max(hi[i], p[i]));
  const centre = mul(add(lo, hi), 0.5);
  let across = 0;
  for (const p of pts) across = Math.max(across, Math.hypot(p[0] - centre[0], p[2] - centre[2]));
  return { centre, across: across + 0.05, half: (hi[1] - lo[1]) / 2 + 0.05 };
}

export type Colors = {
  /** Head, hands and feet. */
  skin: string;
  /** The body under the muscles. */
  body: string;
  /** Muscles this exercise doesn't work. */
  muscle: string;
  /** Thin line around each muscle. */
  seam: string;
  outline: string;
  db: string;
  band: string;
  floor: string;
  mat: string;
};

/**
 * Colour for a worked muscle: cool blue when relaxed, through violet, to red-orange at full effort.
 * The same ramp is used for the key under the figure.
 */
export function heatColor(heat: number, helper = false): string {
  const [hue, sat, light] = heatHsl(heat, helper);
  return `hsl(${hue.toFixed(0)} ${sat.toFixed(0)}% ${light.toFixed(0)}%)`;
}

/** The same colour as hue in degrees, saturation and lightness in percent. */
export function heatHsl(heat: number, helper = false): [number, number, number] {
  const h = Math.max(0, Math.min(1, heat));
  return [(215 + 157 * h) % 360, 70 + 14 * h, 60 - 9 * h + (helper ? 7 : 0)];
}

/** How much less helper muscles heat up than the main ones. */
export const HELPER = 0.55;

/**
 * Draws one frame. w and h are CSS pixels; the context is already scaled for the device.
 * `work` says which muscles this exercise uses and `heat` how warm they are right now, per side.
 */
export function draw(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  m: Motion,
  t: number,
  view: View,
  fit: Fit,
  col: Colors,
  work?: MuscleWork,
  heat: [number, number] = [0, 0],
) {
  const yaw = view.yaw * D;
  const pitch = view.pitch * D;
  const dist = 5;
  // Fit the turning figure: its width is at most twice the reach from the centre line,
  // and tilting the camera adds a little of that reach to the height.
  const sp = Math.abs(Math.sin(pitch));
  const tall = fit.half * Math.cos(pitch) + fit.across * sp;
  const near = dist - fit.across;
  const scale = Math.min((w / 2) * 0.98 / fit.across, (h / 2) * 0.97 / tall) * near * (view.zoom ?? 1);
  const cx = w / 2 + (view.panX ?? 0);
  const cy = h / 2 + (view.panY ?? 0);
  const project = (p: V3): [number, number, number, number] => {
    let v = sub(p, fit.centre);
    v = rotY(v, -yaw);
    v = rotX(v, pitch);
    const s = scale / (dist - v[2]);
    return [cx + v[0] * s, cy - v[1] * s, v[2], s];
  };

  ctx.clearRect(0, 0, w, h);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Floor grid around the figure.
  const g = 0.35;
  const n = 4;
  const gx = Math.round(fit.centre[0] / g) * g;
  const gz = Math.round(fit.centre[2] / g) * g;
  ctx.strokeStyle = col.floor;
  ctx.lineWidth = 1;
  for (let i = -n; i <= n; i++) {
    for (const [a, b] of [
      [[gx + i * g, 0, gz - n * g], [gx + i * g, 0, gz + n * g]],
      [[gx - n * g, 0, gz + i * g], [gx + n * g, 0, gz + i * g]],
    ] as [V3, V3][]) {
      const A = project(a);
      const B = project(b);
      ctx.globalAlpha = 0.9 - (Math.abs(i) / n) * 0.6;
      ctx.beginPath();
      ctx.moveTo(A[0], A[1]);
      ctx.lineTo(B[0], B[1]);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  if (m.mat) {
    const [x, z, mw, ml] = m.mat;
    const corners = [
      [x - mw / 2, 0.002, z - ml / 2],
      [x + mw / 2, 0.002, z - ml / 2],
      [x + mw / 2, 0.002, z + ml / 2],
      [x - mw / 2, 0.002, z + ml / 2],
    ].map((c) => project(c as V3));
    ctx.fillStyle = col.mat;
    ctx.beginPath();
    corners.forEach((c, i) => (i ? ctx.lineTo(c[0], c[1]) : ctx.moveTo(c[0], c[1])));
    ctx.closePath();
    ctx.fill();
  }

  // Steps, benches and seats, farthest first.
  const byDepth = boxes(m.box)
    .map((b) => ({ b, z: project([b[0], b[1], b[2]])[2] }))
    .sort((a, b) => a.z - b.z);
  for (const { b: bx } of byDepth) {
    const [x, y, z, bw, bh, bd] = bx;
    const c = (i: number, j: number, k: number) => project([x + (i - 0.5) * bw, y + (j - 0.5) * bh, z + (k - 0.5) * bd]);
    const faces: [number, number, number][][] = [
      [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]],
      [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
      [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]],
      [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]],
      [[1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0]],
    ];
    const drawn = faces
      .map((f) => ({ pts: f.map(([i, j, k]) => c(i, j, k)) }))
      .sort((a, b) => a.pts.reduce((s, q) => s + q[2], 0) - b.pts.reduce((s, q) => s + q[2], 0));
    for (const f of drawn) {
      ctx.beginPath();
      f.pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
      ctx.closePath();
      ctx.fillStyle = col.mat;
      ctx.fill();
      ctx.strokeStyle = col.outline;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  // Turns a direction into camera space, where +z points at the viewer.
  const turnDir = (v: V3): V3 => rotX(rotY(v, -yaw), pitch);
  const all = primsAt(m, t);
  // Broad muscles lie on the trunk's surface: one that faces us is never behind the trunk.
  let trunkZ = -Infinity;
  for (const p of all) {
    if (p.k !== "hull") continue;
    const pts = p.parts.flat().map(project);
    trunkZ = pts.reduce((sum, q) => sum + q[2], 0) / pts.length + p.zb;
  }
  const prims = all.map((p) => {
    if (p.k === "pat") {
      const pts = p.pts.map(project);
      const z = pts.reduce((sum, q) => sum + q[2], 0) / pts.length;
      // Only lift it over the trunk when it plainly faces us; one seen edge-on keeps its own depth.
      const facing = turnDir(p.n)[2] > 0.15;
      return { p, a: pts[0], b: pts[0], pts, z: (facing ? Math.max(z, trunkZ + 0.001) : z) + p.zb };
    }
    if (p.k === "hull") {
      const pts = p.parts.flat().map(project);
      const z = pts.reduce((sum, q) => sum + q[2], 0) / pts.length;
      return { p, a: pts[0], b: pts[0], pts: undefined, z: z + p.zb };
    }
    if (p.k === "disc") {
      const pts = discPoints(p.c, p.n, p.r).map(project);
      const c = project(p.c);
      return { p, a: c, b: c, pts, z: c[2] };
    }
    if (p.k !== "ball") {
      const a = project(p.a);
      const b = project(p.b);
      return { p, a, b, pts: undefined, z: (a[2] + b[2]) / 2 + (p.zb ?? 0) };
    }
    const c = project(p.c);
    return { p, a: c, b: c, pts: undefined, z: c[2] };
  });

  // Soft shadow under the body.
  ctx.fillStyle = col.floor;
  ctx.globalAlpha = 0.5;
  const shadowAt = (x: number, z: number) => {
    const s = project([x, 0, z]);
    ctx.beginPath();
    ctx.ellipse(s[0], s[1], 0.05 * s[3], 0.02 * s[3], 0, 0, 2 * Math.PI);
    ctx.fill();
  };
  for (const q of prims) {
    if (q.p.k === "hull") {
      for (const part of q.p.parts) {
        const c = mul(part.reduce((s, v) => add(s, v), [0, 0, 0] as V3), 1 / part.length);
        shadowAt(c[0], c[2]);
      }
    }
    if (q.p.k !== "line" || q.p.paint !== "body") continue;
    shadowAt((q.p.a[0] + q.p.b[0]) / 2, (q.p.a[2] + q.p.b[2]) / 2);
  }
  ctx.globalAlpha = 1;

  const role = (id: MuscleId | undefined) =>
    !id || !work ? null : work.main.includes(id) ? "main" : work.also.includes(id) ? "also" : null;

  /** Gear colours: frames and pads like the mat, cables in the outline colour. */
  const paint = (k: Paint) => (k === "frame" ? col.mat : k === "cable" ? col.outline : col[k]);

  prims.sort((x, y) => x.z - y.z);
  for (const q of prims) {
    const p = q.p;
    if (p.k === "disc") {
      ctx.beginPath();
      q.pts!.forEach((c, i) => (i ? ctx.lineTo(c[0], c[1]) : ctx.moveTo(c[0], c[1])));
      ctx.closePath();
      ctx.fillStyle = paint(p.paint);
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = col.outline;
      ctx.stroke();
      continue;
    }
    if (p.k === "ball") {
      const r = p.r * q.a[3];
      ctx.beginPath();
      ctx.arc(q.a[0], q.a[1], r, 0, 2 * Math.PI);
      ctx.fillStyle = paint(p.paint);
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = col.outline;
      ctx.stroke();
      continue;
    }
    if (p.k === "hull") {
      // Outline every part first, then fill them all, so the parts join without seams.
      const shapes = p.parts.map((part) => hull2d(part.map(project)));
      ctx.beginPath();
      for (const sh of shapes) {
        sh.forEach((v, i) => (i ? ctx.lineTo(v[0], v[1]) : ctx.moveTo(v[0], v[1])));
        ctx.closePath();
      }
      ctx.strokeStyle = col.outline;
      ctx.lineWidth = 2.4;
      ctx.stroke();
      for (const sh of shapes) {
        ctx.beginPath();
        sh.forEach((v, i) => (i ? ctx.lineTo(v[0], v[1]) : ctx.moveTo(v[0], v[1])));
        ctx.closePath();
        ctx.fillStyle = paint(p.paint);
        ctx.fill();
        // A hairline in the fill colour hides the joins where parts overlap.
        ctx.strokeStyle = paint(p.paint);
        ctx.lineWidth = 0.6;
        ctx.stroke();
      }
      continue;
    }
    if (p.k === "mus" || p.k === "pat") {
      const idle = (m.side === "L" && p.s === 1) || (m.side === "R" && p.s === 0);
      const r = idle ? null : role(p.id);
      const n = p.n ? turnDir(p.n) : null;
      // Broad muscles facing away are hidden behind the body anyway.
      if (p.k === "pat" && n && n[2] < -0.2) continue;
      const look: Look = {
        fill: r === "main" ? heatColor(heat[p.s]) : r === "also" ? heatColor(heat[p.s] * HELPER, true) : col.muscle,
        under: r === "also" ? col.muscle : null,
        seam: r === "main" ? MAIN_SEAM : col.seam,
        seamWidth: r === "main" ? 1.4 : 1,
        light: n ? Math.max(0, dot(n, LIGHT)) : 0.6,
      };
      if (p.k === "mus") spindle(ctx, q.a, q.b, p.w, look);
      else patch(ctx, q.pts!, p.fib.map(([a, b]) => [project(a), project(b)]), look);
      continue;
    }
    const wpx = Math.max(1.2, p.w * ((q.a[3] + q.b[3]) / 2));
    ctx.beginPath();
    ctx.moveTo(q.a[0], q.a[1]);
    ctx.lineTo(q.b[0], q.b[1]);
    if (p.paint !== "band" && p.paint !== "cable") {
      ctx.strokeStyle = col.outline;
      ctx.lineWidth = wpx + 2.4;
      ctx.stroke();
    }
    ctx.strokeStyle = paint(p.paint);
    ctx.lineWidth = wpx;
    ctx.stroke();
  }
}

type Projected = [number, number, number, number];

/** Convex outline of points on screen, in order round it. */
function hull2d(ps: Projected[]): [number, number][] {
  const v = ps.map((p) => [p[0], p[1]] as [number, number]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o: [number, number], a: [number, number], b: [number, number]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [];
  for (const p of v) {
    while (lower.length >= 2 && turn(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: [number, number][] = [];
  for (let i = v.length - 1; i >= 0; i--) {
    const p = v[i];
    while (upper.length >= 2 && turn(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/** How one muscle is painted. */
type Look = {
  fill: string;
  /** Painted first when the fill is see-through, so helper muscles read as a lighter wash of the working colour. */
  under: string | null;
  seam: string;
  seamWidth: number;
  /** 0 when the muscle faces away from the light, 1 when it faces it. */
  light: number;
};

/** Light from the upper left, in front of the viewer, in camera space. */
const LIGHT: V3 = norm([-0.45, 0.6, 0.66]);
/** Screen direction the light comes from (screen y points down). */
const LIGHT_2D: [number, number] = (() => {
  const l = Math.hypot(LIGHT[0], LIGHT[1]);
  return [LIGHT[0] / l, -LIGHT[1] / l];
})();
const MAIN_SEAM = "rgba(90, 12, 30, 0.8)";
const SHADE = "20, 8, 30";

/** Fills the current path with the muscle colour, then a soft light-to-shadow wash across it. */
function paintMuscle(ctx: CanvasRenderingContext2D, look: Look, cx: number, cy: number, r: number) {
  if (look.under) {
    ctx.fillStyle = look.under;
    ctx.fill();
    ctx.globalAlpha = 0.72;
  }
  ctx.fillStyle = look.fill;
  ctx.fill();
  ctx.globalAlpha = 1;
  // Round it off: lit on the side facing the light, shaded on the far side,
  // and darker overall when the whole muscle faces away.
  const g = ctx.createLinearGradient(cx + LIGHT_2D[0] * r, cy + LIGHT_2D[1] * r, cx - LIGHT_2D[0] * r, cy - LIGHT_2D[1] * r);
  const dim = 0.2 * (1 - look.light);
  g.addColorStop(0, `rgba(255, 255, 255, ${(0.3 * look.light).toFixed(3)})`);
  g.addColorStop(0.5, `rgba(${SHADE}, ${dim.toFixed(3)})`);
  g.addColorStop(1, `rgba(${SHADE}, ${(dim + 0.18).toFixed(3)})`);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = look.seam;
  ctx.lineWidth = look.seamWidth;
  ctx.stroke();
}

/** Faint strands along the muscle, the way its fibres run. */
function fibres(ctx: CanvasRenderingContext2D, lines: [number, number, number, number][]) {
  ctx.beginPath();
  for (const [x0, y0, x1, y1] of lines) {
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
  }
  ctx.strokeStyle = `rgba(${SHADE}, 0.16)`;
  ctx.lineWidth = 0.8;
  ctx.stroke();
}

/** A muscle belly: pointed at the tendons, fullest a little above the middle, shaded round. */
function spindle(ctx: CanvasRenderingContext2D, a: Projected, b: Projected, w: number, look: Look) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = Math.hypot(dx, dy);
  const half = (w * (a[3] + b[3])) / 4;
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  if (l < half * 0.9) {
    // Seen end on: a round bulge.
    ctx.beginPath();
    ctx.arc(mx, my, Math.max(half, l / 2), 0, 2 * Math.PI);
    paintMuscle(ctx, look, mx, my, Math.max(half, l / 2));
    return;
  }
  const nx = -dy / l;
  const ny = dx / l;
  const STEPS = 10;
  // Tendon at each end, the belly swelling toward the upper part.
  const width = (u: number) => half * (0.1 + 0.9 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.85)), 0.75));
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  for (let i = 1; i < STEPS; i++) {
    const u = i / STEPS;
    const r = width(u);
    ctx.lineTo(a[0] + dx * u + nx * r, a[1] + dy * u + ny * r);
  }
  ctx.lineTo(b[0], b[1]);
  for (let i = STEPS - 1; i > 0; i--) {
    const u = i / STEPS;
    const r = width(u);
    ctx.lineTo(a[0] + dx * u - nx * r, a[1] + dy * u - ny * r);
  }
  ctx.closePath();
  paintMuscle(ctx, look, mx, my, half);
  if (half > 3) {
    const lines: [number, number, number, number][] = [];
    for (const k of [-0.45, 0, 0.45]) {
      lines.push([a[0] + dx * 0.15 + nx * half * k * 0.5, a[1] + dy * 0.15 + ny * half * k * 0.5, a[0] + dx * 0.85 + nx * half * k * 0.5, a[1] + dy * 0.85 + ny * half * k * 0.5]);
    }
    fibres(ctx, lines);
  }
}

/** A broad, flat muscle: a smooth outline through its points, shaded, with its fibres. */
function patch(ctx: CanvasRenderingContext2D, pts: Projected[], fib: [Projected, Projected][], look: Look) {
  const n = pts.length;
  let cx = 0;
  let cy = 0;
  for (const p of pts) {
    cx += p[0] / n;
    cy += p[1] / n;
  }
  let r = 0;
  for (const p of pts) r = Math.max(r, Math.hypot(p[0] - cx, p[1] - cy));
  if (r < 0.5) return;
  // Curve through the midpoints of the outline, using each corner as the control point.
  const mid = (i: number) => {
    const p = pts[i % n];
    const q = pts[(i + 1) % n];
    return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  };
  ctx.beginPath();
  const m0 = mid(n - 1);
  ctx.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) {
    const m1 = mid(i);
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], m1[0], m1[1]);
  }
  ctx.closePath();
  paintMuscle(ctx, look, cx, cy, r);
  if (fib.length && r > 6) {
    // Keep the strands inside the muscle: start and stop them short of the ends.
    fibres(
      ctx,
      fib.map(([a, b]) => [lerp(a[0], b[0], 0.12), lerp(a[1], b[1], 0.12), lerp(a[0], b[0], 0.8), lerp(a[1], b[1], 0.8)]),
    );
  }
}
