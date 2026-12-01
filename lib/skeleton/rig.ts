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
};

export type Anchor = "handL" | "handR" | "ankleL" | "ankleR" | "toeL" | "toeR" | "hips";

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
  /** A step or bench: centre [x, y, z] and size [width, height, depth]. */
  box?: [number, number, number, number, number, number];
  /** Effort that never goes away, for holds like a plank. 0 to 1. */
  rest?: number;
  /** Only this side's muscles work, for one-arm or one-leg moves. */
  side?: "L" | "R";
};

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

function lerpTarget(a: Target, b: Target, t: number, pa: Full, pb: Full): Target {
  const sa = spec(a);
  const sb = spec(b);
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
    hL: lerpTarget(a.hL, b.hL, t, a, b),
    hR: lerpTarget(a.hR, b.hR, t, a, b),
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

/** Two-bone IK: returns the middle joint, the (reachable) end point and the way the middle joint points. */
function ik(root: V3, target: V3, a: number, b: number, pole: V3): [V3, V3, V3] {
  const d0 = sub(target, root);
  const n = norm(d0);
  const d = Math.min(Math.max(len(d0), Math.abs(a - b) + 1e-3), a + b - 1e-4);
  const cosA = (a * a + d * d - b * b) / (2 * a * d);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  let p = sub(pole, mul(n, dot(pole, n)));
  if (len(p) < 1e-6) p = Math.abs(n[1]) < 0.9 ? cross(n, [0, 1, 0]) : cross(n, [1, 0, 0]);
  p = norm(p);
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
};

function solve(p: Full, footHint?: V3): Joints {
  const { P, L1, C } = frames(p);
  const N = C.o;
  const hd = p.head * D;
  const headDir = add(mul(C.u, Math.cos(hd)), mul(C.f, Math.sin(hd)));
  const neckTop = add(N, mul(headDir, BODY.neck));
  const head = add(add(neckTop, mul(headDir, BODY.skull * 0.95)), mul(C.f, 0.02));

  const sides = [1, -1] as const;
  const shoulder = sides.map((s) => add(N, add(mul(C.l, s * BODY.shoulderHalf), mul(C.u, -BODY.shoulderDrop)))) as [V3, V3];
  const hands = [p.hL, p.hR].map((t) => toWorld(t, p));
  const poles = [p.eL, p.eR].map((v) => dirInFrame(C, v));
  const arms = sides.map((_, i) => ik(shoulder[i], hands[i], BODY.upperArm, BODY.forearm, poles[i]));

  const hip = sides.map((s) => add(p.pel, mul(P.l, s * BODY.hipHalf))) as [V3, V3];
  const feet = [p.fL, p.fR].map((t) => toWorld(t, p));
  const kpoles = [p.kL, p.kR].map((v) => dirInFrame(P, v));
  const legs = sides.map((_, i) => ik(hip[i], feet[i], BODY.thigh, BODY.shin, kpoles[i]));

  const toes = [p.tL, p.tR];
  const toe: V3[] = [];
  const heel: V3[] = [];
  legs.forEach(([knee, ankle], i) => {
    const shinDir = norm(sub(ankle, knee));
    let fd: V3;
    const given = toes[i];
    if (given) {
      fd = norm(sub(given, ankle));
      toe.push(given);
    } else {
      const hint = footHint ?? P.f;
      fd = sub(hint, mul(shinDir, dot(hint, shinDir)));
      fd = len(fd) < 1e-4 ? P.f : norm(fd);
      toe.push(add(ankle, add(mul(fd, 0.15), mul(shinDir, 0.06))));
    }
    heel.push(add(ankle, add(mul(fd, -0.045), mul(shinDir, 0.065))));
  });

  const hand = arms.map(([elbow, wrist], i) => {
    const fore = norm(sub(wrist, elbow));
    if (!p.wr) return fore;
    let axis = cross(norm(sub(elbow, shoulder[i])), fore);
    axis = len(axis) < 1e-3 ? C.l : norm(axis);
    const a = p.wr * D;
    return norm(add(mul(fore, Math.cos(a)), mul(cross(axis, fore), Math.sin(a))));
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
  };
}

// ---------- timeline ----------
const ease = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * t);

export function cycleLength(m: Motion) {
  return m.keys.reduce((s, k) => s + (k.hold ?? 0) + k.move, 0);
}

/** Joint positions at time t (seconds), looping. */
export function jointsAt(m: Motion, t: number): Joints {
  const full = m.keys.map((k) => fill(k.pose));
  const total = cycleLength(m);
  let x = ((t % total) + total) % total;
  for (let i = 0; i < m.keys.length; i++) {
    const k = m.keys[i];
    const h = k.hold ?? 0;
    if (x < h) return solve(full[i], m.foot);
    x -= h;
    if (x < k.move || i === m.keys.length - 1) {
      const next = full[(i + 1) % full.length];
      return solve(lerpPose(full[i], next, ease(Math.min(1, x / k.move))), m.foot);
    }
    x -= k.move;
  }
  return solve(full[0], m.foot);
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
export type Paint = "body" | "skin" | "db" | "band";
export type Prim =
  | { k: "line"; a: V3; b: V3; w: number; paint: Paint }
  | { k: "ball"; c: V3; r: number; paint: Paint }
  /** A muscle belly from a to b, widest in the middle. s is the side, 0 left, 1 right. */
  | { k: "mus"; a: V3; b: V3; w: number; id?: MuscleId; s: 0 | 1 };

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

/** Builds the shapes for one moment of a motion. */
export function primsAt(m: Motion, t: number): Prim[] {
  const J = jointsAt(m, t);
  const out: Prim[] = [];
  const line = (a: V3, b: V3, w: number, paint: Paint = "body") => out.push({ k: "line", a, b, w, paint });
  const mus = (a: V3, b: V3, w: number, s: 0 | 1, id?: MuscleId) => out.push({ k: "mus", a, b, w: w * 1.22, id, s });

  const N = J.C.o;
  // Trunk underneath the muscles. The chest frame's origin is the spine at the base of the neck,
  // so the body's front is about +0.17 and its back about -0.03 along C.f.
  const ch = (v: V3, s = 1): V3 => inFrame(J.C, [v[0] * s, v[1], v[2]]);
  const pel = (v: V3, s = 1): V3 => inFrame(J.P, [v[0] * s, v[1], v[2]]);
  line(pel([0, 0.05, 0.035]), ch([0, -0.32, 0.07]), 0.23);
  line(ch([0, -0.3, 0.07]), ch([0, -0.08, 0.07]), 0.27);
  line(J.hip[0], J.hip[1], 0.17);
  line(J.shoulder[0], J.shoulder[1], 0.1);

  // Neck and head.
  line(N, J.neckTop, 0.085, "skin");
  out.push({ k: "ball", c: J.head, r: BODY.skull * 0.88, paint: "skin" });
  const jaw = add(add(J.head, mul(J.C.f, 0.045)), mul(J.C.u, -0.06));
  out.push({ k: "ball", c: jaw, r: 0.045, paint: "skin" });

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

    // Limbs underneath.
    line(sh, el, 0.08);
    line(el, wr, 0.06);
    line(J.hip[i], J.knee[i], 0.11);
    line(J.knee[i], J.ankle[i], 0.075);

    // Hands and feet.
    line(wr, add(wr, mul(J.hand[i], 0.09)), 0.055, "skin");
    line(J.heel[i], J.toe[i], 0.05, "skin");
    line(J.ankle[i], J.heel[i], 0.05, "skin");

    // Chest: two fans from the breastbone to the front of the armpit.
    const armpitFront = beside(lerp3(sh, el, 0.16), armAxis, J.C.f, 0.035);
    mus(ch([0.035, -0.07, 0.17], side), armpitFront, 0.095, si, "chest");
    mus(ch([0.045, -0.19, 0.165], side), armpitFront, 0.09, si, "chest");

    // Shoulder caps: front, side and rear heads.
    const capTop = add(sh, mul(J.C.u, 0.03));
    const delt = lerp3(sh, el, 0.42);
    mus(add(capTop, mul(J.C.f, 0.045)), beside(delt, armAxis, J.C.f, 0.03), 0.075, si, "front-delts");
    mus(add(capTop, mul(outC, 0.04)), beside(delt, armAxis, outC, 0.035), 0.075, si, "side-delts");
    mus(add(capTop, mul(J.C.f, -0.045)), beside(delt, armAxis, mul(J.C.f, -1), 0.03), 0.075, si, "rear-delts");

    // Upper arm and forearm.
    mus(upper(0.22, -0.032), upper(0.9, -0.026), 0.085, si, "biceps");
    mus(upper(0.12, 0.034), upper(0.92, 0.026), 0.09, si, "triceps");
    mus(fore(0.04, -0.02, -0.01), fore(0.7, -0.012), 0.07, si, "forearms");
    mus(fore(0.0, 0.018, 0.016), fore(0.64, 0.012, 0.01), 0.066, si, "forearms");

    // Back.
    mus(ch([0.03, 0.075, 0.0], side), ch([0.17, -0.02, 0.03], side), 0.08, si, "traps");
    mus(ch([0.035, -0.09, -0.035], side), ch([0.028, -0.3, -0.03], side), 0.055, si, "traps");
    mus(ch([0.03, -0.07, -0.03], side), ch([0.125, -0.17, -0.02], side), 0.085, si, "upper-back");
    const armpitBack = beside(lerp3(sh, el, 0.12), armAxis, mul(J.C.f, -1), 0.03);
    mus(armpitBack, ch([0.075, -0.4, 0.0], side), 0.13, si, "lats");
    mus(ch([0.04, -0.28, -0.025], side), pel([0.04, 0.08, -0.04], side), 0.065, si, "lower-back");

    // Belly: three blocks of abs, and the obliques on the side.
    const abs = [ch([0.045, -0.22, 0.165], side), ch([0.045, -0.31, 0.16], side), ch([0.045, -0.4, 0.145], side), pel([0.045, 0.04, 0.11], side)];
    for (let k = 0; k < 3; k++) mus(abs[k], abs[k + 1], 0.072, si, "abs");
    mus(ch([0.13, -0.27, 0.12], side), pel([0.12, 0.1, 0.06], side), 0.085, si, "obliques");

    // Hips.
    mus(pel([0.08, 0.06, -0.06], side), pel([0.1, -0.1, -0.045], side), 0.16, si, "glutes");
    mus(pel([0.135, 0.11, 0], side), pel([0.15, -0.01, -0.005], side), 0.09, si, "glute-med");
    mus(pel([0.06, 0.1, 0.08], side), thigh(0.22, 0.035, -0.01), 0.05, si, "hip-flexors");

    // Thigh: three quad heads in front, hamstrings behind, inner thigh between.
    mus(thigh(0.08, 0.038), thigh(0.94, 0.03), 0.1, si, "quads");
    mus(thigh(0.25, 0.012, 0.042), thigh(0.9, 0.012, 0.035), 0.075, si, "quads");
    mus(thigh(0.55, 0.026, -0.036), thigh(0.95, 0.02, -0.03), 0.068, si, "quads");
    mus(pel([0.04, -0.02, 0.03], side), thigh(0.6, 0, -0.04), 0.085, si, "adductors");
    mus(thigh(0.1, -0.036, 0.018), thigh(0.93, -0.03, 0.02), 0.075, si, "hamstrings");
    mus(thigh(0.1, -0.036, -0.018), thigh(0.93, -0.03, -0.02), 0.075, si, "hamstrings");

    // Lower leg: two calf heads behind, the shin muscle in front.
    mus(shin(0.04, -0.035, 0.016), shin(0.6, -0.03, 0.01), 0.085, si, "calves");
    mus(shin(0.04, -0.035, -0.016), shin(0.55, -0.03, -0.01), 0.08, si, "calves");
    mus(shin(0.08, 0.022, 0.014), shin(0.85, 0.018, 0.01), 0.045, si);
  }

  // Props.
  if (m.db) addDumbbells(out, m.db, J);
  const anchor = (a: Anchor): V3 => {
    switch (a) {
      case "handL":
        return J.wrist[0];
      case "handR":
        return J.wrist[1];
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
  for (const [a, b] of m.bands ?? []) out.push({ k: "line", a: anchor(a), b: anchor(b), w: 0.022, paint: "band" });
  if (m.ankleBand) {
    const fwd = norm(sub(J.toe[0], J.heel[0]));
    for (const s of [1, -1]) {
      const o = mul(fwd, 0.035 * s);
      out.push({ k: "line", a: add(J.ankle[0], o), b: add(J.ankle[1], o), w: 0.02, paint: "band" });
    }
  }
  return out;
}

function addDumbbells(out: Prim[], db: Dumbbell, J: Joints) {
  const bar = (c: V3, axis: V3) => {
    const a = norm(axis);
    out.push({ k: "line", a: add(c, mul(a, -0.08)), b: add(c, mul(a, 0.08)), w: 0.022, paint: "db" });
    for (const s of [1, -1]) {
      out.push({ k: "line", a: add(c, mul(a, s * 0.08)), b: add(c, mul(a, s * 0.135)), w: 0.075, paint: "db" });
    }
  };
  const fixed = (c: V3) => {
    const s = spec(db.axis!);
    return s.kind === "w" ? s.v : dirInFrame(s.kind === "c" ? J.C : J.P, s.v);
  };
  const gripAxis = (i: number): V3 => {
    if (db.axis) return fixed(J.wrist[i]);
    const fore = J.hand[i];
    const ref = db.grip === "x" ? J.C.l : db.grip === "f" ? J.C.f : db.grip === "u" ? J.C.u : null;
    if (!ref) {
      const a = cross(fore, J.C.l);
      return len(a) < 1e-3 ? J.C.f : a;
    }
    const a = sub(ref, mul(fore, dot(ref, fore)));
    return len(a) < 1e-3 ? J.C.f : a;
  };
  const inHand = (i: number) => add(J.wrist[i], mul(J.hand[i], 0.045));
  if (db.at === "both" || db.at === "L") bar(inHand(0), gripAxis(0));
  if (db.at === "both" || db.at === "R") bar(inHand(1), gripAxis(1));
  if (db.at === "one") bar(lerp3(inHand(0), inHand(1), 0.5), db.axis ? fixed(J.wrist[0]) : J.C.l);
  if (db.at === "hips") bar(inFrame(J.P, [0, 0.03, 0.15]), J.P.l);
}

// ---------- camera ----------
export type View = { yaw: number; pitch: number };
export type Fit = { centre: V3; across: number; half: number };

/** Centre and extent that hold every pose of the motion, so it never leaves the frame when turned. */
export function fitMotion(m: Motion): Fit {
  const pts: V3[] = [];
  const total = cycleLength(m);
  for (let i = 0; i < 24; i++) {
    for (const p of primsAt(m, (i / 24) * total)) {
      if (p.k !== "ball") pts.push(p.a, p.b);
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
  const h = Math.max(0, Math.min(1, heat));
  const hue = (215 + 157 * h) % 360;
  const sat = 70 + 14 * h;
  const light = 60 - 9 * h + (helper ? 7 : 0);
  return `hsl(${hue.toFixed(0)} ${sat.toFixed(0)}% ${light.toFixed(0)}%)`;
}

/** How much less helper muscles heat up than the main ones. */
const HELPER = 0.55;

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
  const scale = Math.min((w / 2) * 0.98 / fit.across, (h / 2) * 0.97 / tall) * near;
  const cx = w / 2;
  const cy = h / 2;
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

  if (m.box) {
    const [x, y, z, bw, bh, bd] = m.box;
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

  const prims = primsAt(m, t).map((p) => {
    if (p.k !== "ball") {
      const a = project(p.a);
      const b = project(p.b);
      return { p, a, b, z: (a[2] + b[2]) / 2 };
    }
    const c = project(p.c);
    return { p, a: c, b: c, z: c[2] };
  });

  // Soft shadow under the body.
  ctx.fillStyle = col.floor;
  ctx.globalAlpha = 0.5;
  for (const q of prims) {
    if (q.p.k !== "line" || q.p.paint !== "body") continue;
    const s = project([(q.p.a[0] + q.p.b[0]) / 2, 0, (q.p.a[2] + q.p.b[2]) / 2]);
    ctx.beginPath();
    ctx.ellipse(s[0], s[1], 0.05 * s[3], 0.02 * s[3], 0, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const role = (id: MuscleId | undefined) =>
    !id || !work ? null : work.main.includes(id) ? "main" : work.also.includes(id) ? "also" : null;

  prims.sort((x, y) => x.z - y.z);
  for (const q of prims) {
    const p = q.p;
    if (p.k === "ball") {
      const r = p.r * q.a[3];
      ctx.beginPath();
      ctx.arc(q.a[0], q.a[1], r, 0, 2 * Math.PI);
      ctx.fillStyle = col[p.paint];
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = col.outline;
      ctx.stroke();
      continue;
    }
    if (p.k === "mus") {
      const idle = (m.side === "L" && p.s === 1) || (m.side === "R" && p.s === 0);
      const r = idle ? null : role(p.id);
      const fill = r === "main" ? heatColor(heat[p.s]) : r === "also" ? heatColor(heat[p.s] * HELPER, true) : col.muscle;
      spindle(ctx, q.a, q.b, p.w, fill, col.seam);
      continue;
    }
    const wpx = Math.max(1.2, p.w * ((q.a[3] + q.b[3]) / 2));
    ctx.beginPath();
    ctx.moveTo(q.a[0], q.a[1]);
    ctx.lineTo(q.b[0], q.b[1]);
    if (p.paint !== "band") {
      ctx.strokeStyle = col.outline;
      ctx.lineWidth = wpx + 2.4;
      ctx.stroke();
    }
    ctx.strokeStyle = col[p.paint];
    ctx.lineWidth = wpx;
    ctx.stroke();
  }
}

type Projected = [number, number, number, number];

/** A muscle belly: pointed at the tendons, full in the middle, with a faint fibre highlight. */
function spindle(ctx: CanvasRenderingContext2D, a: Projected, b: Projected, w: number, fill: string, outline: string) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = Math.hypot(dx, dy);
  const half = (w * (a[3] + b[3])) / 4;
  ctx.fillStyle = fill;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1;
  if (l < half * 0.9) {
    // Seen end on: a round bulge.
    ctx.beginPath();
    ctx.arc((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.max(half, l / 2), 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
    return;
  }
  const nx = -dy / l;
  const ny = dx / l;
  const STEPS = 8;
  const width = (u: number) => half * (0.12 + 0.88 * Math.pow(Math.sin(Math.PI * u), 0.7));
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
  ctx.fill();
  ctx.stroke();
  // Fibre highlight along the belly.
  if (half > 2.5) {
    ctx.beginPath();
    ctx.moveTo(a[0] + dx * 0.22 + nx * half * 0.3, a[1] + dy * 0.22 + ny * half * 0.3);
    ctx.lineTo(a[0] + dx * 0.78 + nx * half * 0.3, a[1] + dy * 0.78 + ny * half * 0.3);
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}
