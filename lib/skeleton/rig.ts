// A small pseudo-3D skeleton: poses are keyframed, solved with two-bone IK, projected
// with a simple perspective camera and drawn as depth-sorted strokes on a 2D canvas.
// No libraries, so it stays light on phones.
//
// World axes: +y is up, the figure faces +z by default, and its left side is +x.
// Units are metres. Angles in poses are degrees.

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

/** Two-bone IK: returns the middle joint and the (reachable) end point. */
function ik(root: V3, target: V3, a: number, b: number, pole: V3): [V3, V3] {
  const d0 = sub(target, root);
  const n = norm(d0);
  const d = Math.min(Math.max(len(d0), Math.abs(a - b) + 1e-3), a + b - 1e-4);
  const cosA = (a * a + d * d - b * b) / (2 * a * d);
  const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  let p = sub(pole, mul(n, dot(pole, n)));
  if (len(p) < 1e-6) p = Math.abs(n[1]) < 0.9 ? cross(n, [0, 1, 0]) : cross(n, [1, 0, 0]);
  p = norm(p);
  const mid = add(root, add(mul(n, a * cosA), mul(p, a * sinA)));
  return [mid, add(root, mul(n, d))];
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

// ---------- drawing primitives ----------
export type Paint = "bone" | "rib" | "db" | "band" | "joint";
export type Prim =
  | { k: "line"; a: V3; b: V3; w: number; paint: Paint }
  | { k: "ball"; c: V3; r: number; paint: Paint };

function loop(F: Frame, centre: V3, rx: number, rz: number, from: number, to: number, steps: number): V3[] {
  const pts: V3[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = lerp(from, to, i / steps);
    pts.push(inFrame(F, [centre[0] + Math.sin(a) * rx, centre[1], centre[2] + Math.cos(a) * rz]));
  }
  return pts;
}

function polyline(out: Prim[], pts: V3[], w: number, paint: Paint) {
  for (let i = 0; i < pts.length - 1; i++) out.push({ k: "line", a: pts[i], b: pts[i + 1], w, paint });
}

/** Builds the strokes for one moment of a motion. */
export function primsAt(m: Motion, t: number): Prim[] {
  const J = jointsAt(m, t);
  const out: Prim[] = [];
  const bone = (a: V3, b: V3, w = 0.045) => out.push({ k: "line", a, b, w, paint: "bone" });

  // Spine: lumbar and thoracic segments with a slight curve.
  const N = J.C.o;
  const mid = add(add(J.L1, mul(J.C.u, BODY.thorax * 0.5)), mul(J.C.f, -0.015));
  const spine = [J.P.o, J.L1, mid, N, J.neckTop];
  for (let i = 0; i < spine.length - 1; i++) {
    // Short vertebra-like pieces.
    const a = spine[i];
    const b = spine[i + 1];
    for (let j = 0; j < 3; j++) bone(lerp3(a, b, j / 3 + 0.03), lerp3(a, b, (j + 1) / 3 - 0.03), 0.036);
  }

  // Rib cage: open loops around the chest, plus a sternum.
  const ribF: Frame = { ...J.C, o: N };
  for (let i = 0; i < 5; i++) {
    const y = -0.07 - i * 0.055;
    const rx = 0.12 + Math.sin((i / 4) * Math.PI) * 0.035 - i * 0.004;
    const rz = 0.085 + (i < 3 ? 0.01 : 0);
    const pts = loop(ribF, [0, y, 0.085], rx, rz, Math.PI + 0.25, 3 * Math.PI - 0.25 - (i > 2 ? 0.4 : 0), 14);
    polyline(out, pts, 0.016, "rib");
  }
  bone(inFrame(ribF, [0, -0.05, 0.17]), inFrame(ribF, [0, -0.26, 0.17]), 0.03);
  // Collar bones.
  const sternumTop = inFrame(ribF, [0, -0.04, 0.15]);
  bone(sternumTop, J.shoulder[0], 0.026);
  bone(sternumTop, J.shoulder[1], 0.026);

  // Pelvis: a bowl and the hip sockets.
  const pelF: Frame = { ...J.P, o: J.P.o };
  polyline(out, loop(pelF, [0, 0.07, 0.03], 0.13, 0.075, 0, 2 * Math.PI, 16), 0.024, "bone");
  bone(inFrame(pelF, [0.13, 0.07, 0.03]), J.hip[0], 0.03);
  bone(inFrame(pelF, [-0.13, 0.07, 0.03]), J.hip[1], 0.03);

  // Skull and jaw.
  out.push({ k: "ball", c: J.head, r: BODY.skull, paint: "bone" });
  const jaw = add(add(J.head, mul(J.C.f, 0.06)), mul(J.C.u, -0.07));
  out.push({ k: "ball", c: jaw, r: 0.045, paint: "bone" });

  // Limbs.
  for (let i = 0; i < 2; i++) {
    bone(J.shoulder[i], J.elbow[i], 0.04);
    bone(J.elbow[i], J.wrist[i], 0.032);
    out.push({ k: "ball", c: add(J.wrist[i], mul(J.hand[i], 0.045)), r: 0.033, paint: "bone" });
    bone(J.hip[i], J.knee[i], 0.05);
    bone(J.knee[i], J.ankle[i], 0.04);
    bone(J.ankle[i], J.toe[i], 0.03);
    bone(J.heel[i], J.toe[i], 0.026);
    bone(J.ankle[i], J.heel[i], 0.03);
    for (const c of [J.shoulder[i], J.elbow[i], J.knee[i], J.hip[i]]) out.push({ k: "ball", c, r: 0.03, paint: "joint" });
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
      if (p.k === "line") pts.push(p.a, p.b);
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

export type Colors = { bone: string; outline: string; rib: string; db: string; band: string; floor: string; mat: string };

/** Draws one frame. w and h are CSS pixels; the context is already scaled for the device. */
export function draw(ctx: CanvasRenderingContext2D, w: number, h: number, m: Motion, t: number, view: View, fit: Fit, col: Colors) {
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
    if (p.k === "line") {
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
    if (q.p.k !== "line" || q.p.paint !== "bone") continue;
    const s = project([(q.p.a[0] + q.p.b[0]) / 2, 0, (q.p.a[2] + q.p.b[2]) / 2]);
    ctx.beginPath();
    ctx.ellipse(s[0], s[1], 0.05 * s[3], 0.02 * s[3], 0, 0, 2 * Math.PI);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  prims.sort((x, y) => x.z - y.z);
  for (const q of prims) {
    const paint = col[q.p.paint === "joint" ? "bone" : q.p.paint];
    if (q.p.k === "ball") {
      const r = q.p.r * q.a[3];
      ctx.beginPath();
      ctx.arc(q.a[0], q.a[1], r, 0, 2 * Math.PI);
      ctx.fillStyle = paint;
      ctx.fill();
      ctx.lineWidth = q.p.paint === "joint" ? 1 : 1.6;
      ctx.strokeStyle = col.outline;
      ctx.stroke();
      continue;
    }
    const wpx = Math.max(1.2, q.p.w * ((q.a[3] + q.b[3]) / 2));
    ctx.beginPath();
    ctx.moveTo(q.a[0], q.a[1]);
    ctx.lineTo(q.b[0], q.b[1]);
    if (q.p.paint !== "band") {
      ctx.strokeStyle = col.outline;
      ctx.lineWidth = wpx + 2.4;
      ctx.stroke();
    }
    ctx.strokeStyle = paint;
    ctx.lineWidth = wpx;
    ctx.stroke();
  }
}
