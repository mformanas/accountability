/**
 * Motion artworks for the "motion" look's Home (?theme=motion). Each habit is a small animated piece in the
 * spirit of chronophotography: a solid ink figure doing the habit (walking, running, swimming, riding, a front
 * squat, a pan flip, a bouncing egg), the poses it just passed through fading behind it in the habit's color,
 * and fine particles drifting off it like dust or spray. Pointing at a piece speeds it up and pushes the
 * particles aside; a press throws a burst of particles off the figure. One shared animation loop runs only the
 * pieces on screen, and with reduced motion each piece is drawn once, standing still.
 */

type P = { x: number; y: number };
type Tone = "ink" | "far" | "acc" | "paper";
type Prim =
  | { k: "seg"; a: P; b: P; w: number; acc: boolean; al: number; ghost: boolean; tone?: Tone }
  | { k: "circ"; c: P; r: number; fill: boolean; w: number; acc: boolean; al: number; ghost: boolean; tone?: Tone }
  | { k: "poly"; pts: P[]; w: number; fill: boolean; acc: boolean; al: number; ghost: boolean; col?: string; tone?: Tone };

const rad = (d: number) => (d * Math.PI) / 180;
/** A point len away from o at angle d degrees, where 0 points straight down and positive leans forward (+x). */
const off = (o: P, d: number, len: number): P => ({ x: o.x + Math.sin(rad(d)) * len, y: o.y + Math.cos(rad(d)) * len });

type Opt = { w?: number; acc?: boolean; al?: number; ghost?: boolean; tone?: Tone };

class Pose {
  prims: Prim[] = [];
  /** Points on the figure that particles can drift off. */
  emit: P[] = [];
  seg(a: P, b: P, o: Opt = {}) {
    const ghost = o.ghost ?? true;
    this.prims.push({ k: "seg", a, b, w: o.w ?? 3.2, acc: !!o.acc, al: o.al ?? 1, ghost, tone: o.tone });
    if (ghost) this.emit.push(a, b, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  circ(c: P, r: number, o: Opt & { fill?: boolean } = {}) {
    this.prims.push({ k: "circ", c, r, fill: o.fill ?? false, w: o.w ?? 3, acc: !!o.acc, al: o.al ?? 1, ghost: o.ghost ?? true, tone: o.tone });
  }
  poly(pts: P[], o: Opt & { fill?: boolean; col?: string } = {}) {
    this.prims.push({ k: "poly", pts, w: o.w ?? 3, fill: o.fill ?? false, acc: !!o.acc, al: o.al ?? 1, ghost: o.ghost ?? false, col: o.col, tone: o.tone });
  }
  limb(o: P, d1: number, l1: number, d2: number, l2: number, w1 = 5.4, w2 = 4.2, acc = false) {
    const j = off(o, d1, l1);
    const e = off(j, d2, l2);
    this.seg(o, j, { w: w1 });
    this.seg(j, e, { w: w2 });
    if (acc) this.circ(e, w2 * 0.62, { fill: true, acc: true });
    return e;
  }
  /** A two-part limb from o to e, bent at the joint (bend 1 bends toward +x). */
  ik(o: P, e: P, l1: number, l2: number, w1 = 5.4, w2 = 4.2, bend = 1, acc = false) {
    let dx = e.x - o.x;
    let dy = e.y - o.y;
    let d = Math.hypot(dx, dy);
    const max = l1 + l2 - 0.01;
    if (d > max) {
      dx *= max / d;
      dy *= max / d;
      d = max;
    }
    const base = Math.atan2(dy, dx);
    const a = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
    const j = { x: o.x + Math.cos(base - a * bend) * l1, y: o.y + Math.sin(base - a * bend) * l1 };
    const end = { x: o.x + dx, y: o.y + dy };
    this.seg(o, j, { w: w1 });
    this.seg(j, end, { w: w2 });
    if (acc) this.circ(end, w2 * 0.62, { fill: true, acc: true });
  }
  /** A tapered limb part: a shape from a round end of radius ra to one of radius rb. */
  cap(a: P, b: P, ra: number, rb: number, o: { tone?: Tone; ghost?: boolean; al?: number } = {}) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L;
    const ny = dx / L;
    const ghost = o.ghost ?? true;
    const tone = o.tone ?? "ink";
    this.poly(
      [
        { x: a.x + nx * ra, y: a.y + ny * ra },
        { x: b.x + nx * rb, y: b.y + ny * rb },
        { x: b.x - nx * rb, y: b.y - ny * rb },
        { x: a.x - nx * ra, y: a.y - ny * ra },
      ],
      { fill: true, tone, ghost, al: o.al },
    );
    this.circ(a, ra, { fill: true, tone, ghost, al: o.al });
    this.circ(b, rb, { fill: true, tone, ghost, al: o.al });
    if (ghost) this.emit.push(a, b);
  }
  /** Where a two-part limb from o reaching for e bends (bend 1 bends toward +x). */
  joint(o: P, e: P, l1: number, l2: number, bend = 1): [P, P] {
    let dx = e.x - o.x;
    let dy = e.y - o.y;
    let d = Math.hypot(dx, dy);
    const max = l1 + l2 - 0.01;
    if (d > max) {
      dx *= max / d;
      dy *= max / d;
      d = max;
    }
    const base = Math.atan2(dy, dx);
    const a = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
    return [{ x: o.x + Math.cos(base - a * bend) * l1, y: o.y + Math.sin(base - a * bend) * l1 }, { x: o.x + dx, y: o.y + dy }];
  }
  /** A leg with thigh, calf and shoe, as filled shapes. */
  leg(hip: P, knee: P, ankle: P, tone: Tone, shoe: Tone, toeAngle: number) {
    this.cap(hip, knee, 4.6, 3.1, { tone });
    this.cap(knee, ankle, 3.1, 1.9, { tone });
    this.cap(off(ankle, toeAngle + 180, 1.5), off(ankle, toeAngle, 6.2), 2.3, 1.7, { tone: shoe });
  }
  /** An arm with upper arm, forearm and fist. */
  arm(sh: P, el: P, wr: P, tone: Tone) {
    this.cap(sh, el, 2.8, 2.1, { tone });
    this.cap(el, wr, 2.1, 1.6, { tone });
    this.circ(wr, 2.3, { fill: true, tone });
  }
  /** Spiky anime hair streaming back, an eye glint and an optional headband with tails. */
  head(c: P, t: number, o: { band?: boolean; front?: boolean; cap?: boolean } = {}) {
    this.circ(c, 6.6, { fill: true });
    if (o.cap) {
      this.cap({ x: c.x - 5.5, y: c.y - 1.5 }, { x: c.x + 3.5, y: c.y - 3.2 }, 4.2, 3.4, { tone: "acc" });
    } else {
      const spikes = o.front ? [60, 78, 96, 114, 132, 48] : [92, 118, 140, 160, 182, 200];
      spikes.forEach((deg, i) => {
        const a = (deg * Math.PI) / 180;
        const flutter = Math.sin(t * 13 + i * 1.7) * 1.4;
        const len = 6.5 + (i % 2) * 2.5 + flutter;
        const sweep = o.front ? 0 : -3.5;
        const tip = { x: c.x + Math.cos(a) * (6 + len) + sweep, y: c.y - Math.sin(a) * (6 + len) };
        const b1 = { x: c.x + Math.cos(a - 0.32) * 5.6, y: c.y - Math.sin(a - 0.32) * 5.6 };
        const b2 = { x: c.x + Math.cos(a + 0.32) * 5.6, y: c.y - Math.sin(a + 0.32) * 5.6 };
        this.poly([b1, tip, b2], { fill: true, ghost: true });
      });
    }
    if (o.front) {
      this.seg({ x: c.x - 3.6, y: c.y + 0.4 }, { x: c.x - 1.4, y: c.y + 1 }, { w: 1.3, tone: "paper", ghost: false });
      this.seg({ x: c.x + 3.6, y: c.y + 0.4 }, { x: c.x + 1.4, y: c.y + 1 }, { w: 1.3, tone: "paper", ghost: false });
    } else {
      this.seg({ x: c.x + 2.6, y: c.y - 0.2 }, { x: c.x + 5, y: c.y - 1.2 }, { w: 1.4, tone: "paper", ghost: false });
    }
    if (o.band) {
      this.seg({ x: c.x - 6.4, y: c.y - 2.6 }, { x: c.x + 6.2, y: c.y - 3.6 }, { w: 2.2, tone: "acc", ghost: false });
      for (const k of [0, 1]) {
        const pts: P[] = [];
        for (let i = 0; i <= 5; i++) {
          const u = i / 5;
          pts.push({ x: c.x - 6 - u * (15 + k * 3), y: c.y - 2.6 + k * 1.6 + Math.sin(t * 16 - u * 4 + k) * 2.4 * u });
        }
        this.poly(pts, { w: 1.8, tone: "acc" });
      }
    }
  }
  /** Anime speed lines streaming left behind a moving figure. */
  speed(t: number, rows: number[], tone: Tone = "far") {
    rows.forEach((y, i) => {
      const u = (t * 1.7 + i * 0.37) % 1;
      const x = 100 - u * 130;
      const len = 14 + (i % 3) * 10;
      this.seg({ x, y }, { x: x + len, y }, { w: 0.9 + (i % 2) * 0.6, tone, al: 0.45 * edgeFade(u), ghost: false });
    });
  }
  /** Torso and head from the hip, leaning lean degrees forward. Returns the shoulder. */
  body(hip: P, lean: number) {
    const sh = off(hip, 180 - lean, 21);
    this.seg(hip, sh, { w: 7.5 });
    const neck = off(hip, 180 - lean, 25);
    this.circ(off(hip, 180 - lean, 31), 6.4, { fill: true });
    this.seg(sh, neck, { w: 3.2 });
    return sh;
  }
}

const edgeFade = (u: number) => Math.max(0, Math.min(1, Math.min(u, 1 - u) * 5));
const smooth = (x: number) => x * x * (3 - 2 * x);

type PoseFn = (g: Pose, ph: number, t: number) => void;

const walk: PoseFn = (g, ph, t) => {
  const hip = { x: 50, y: 51 - 1.8 * Math.abs(Math.cos(ph)) };
  const lean = 5;
  const sh = off(hip, 180 - lean, 20);
  const legAt = (q: number) => {
    const thigh = 25 * Math.sin(q);
    const shin = thigh - 40 * Math.max(0, Math.cos(q));
    const knee = off(hip, thigh, 19);
    return { knee, ankle: off(knee, shin, 18.5), toe: 90 + shin * 0.4 };
  };
  const armAt = (q: number) => {
    const up = -24 * Math.sin(q);
    const el = off(sh, up, 11);
    return { el, wr: off(el, up + 26, 10) };
  };
  const far = legAt(ph + Math.PI);
  const near = legAt(ph);
  const fa = armAt(ph + Math.PI);
  const na = armAt(ph);
  g.arm(sh, fa.el, fa.wr, "far");
  g.leg(hip, far.knee, far.ankle, "far", "far", far.toe);
  g.cap(hip, sh, 5.4, 6.4, { tone: "acc" });
  g.circ(hip, 5.6, { fill: true });
  g.leg(hip, near.knee, near.ankle, "ink", "acc", near.toe);
  g.head(off(hip, 180 - lean, 29), t);
  g.arm(sh, na.el, na.wr, "ink");
  const u = ph / Math.PI;
  for (let k = 0; k < 5; k++) {
    const age = (u % 1) + k;
    const x = 56 - age * 15.5;
    const y = 92 + (Math.floor(u - k) % 2 === 0 ? 0 : 2.5);
    g.poly(ellipse({ x, y }, 3.6, 1.4), { fill: true, acc: true, al: edgeFade((x - 2) / 54) * 0.8 });
  }
};

const run: PoseFn = (g, ph, t) => {
  g.speed(t * 1.6, [18, 30, 44, 58, 70, 82]);
  const hip = { x: 55, y: 47 - 3.6 * Math.abs(Math.sin(ph)) };
  const lean = 24;
  const sh = off(hip, 180 - lean, 20);
  const legAt = (q: number) => {
    const thigh = 14 + 52 * Math.sin(q);
    const shin = thigh - (14 + 88 * Math.max(0, Math.cos(q)));
    const knee = off(hip, thigh, 19);
    return { knee, ankle: off(knee, shin, 18.5), toe: 90 + shin * 0.5 };
  };
  const armAt = (q: number) => {
    const up = -58 * Math.sin(q) + 14;
    const el = off(sh, up, 11);
    return { el, wr: off(el, up + 100, 10) };
  };
  const far = legAt(ph + Math.PI);
  const near = legAt(ph);
  const fa = armAt(ph + Math.PI);
  const na = armAt(ph);
  g.arm(sh, fa.el, fa.wr, "far");
  g.leg(hip, far.knee, far.ankle, "far", "far", far.toe);
  g.cap(hip, sh, 5.4, 6.4, { tone: "acc" });
  g.circ(hip, 5.6, { fill: true });
  g.leg(hip, near.knee, near.ankle, "ink", "acc", near.toe);
  g.head(off(hip, 180 - lean, 29), t, { band: true });
  g.arm(sh, na.el, na.wr, "ink");
  // A bead of sweat flicks off now and then.
  const f = (t * 0.9) % 1;
  if (f < 0.45) {
    const h = off(hip, 180 - lean, 29);
    const d = { x: h.x - 8 - f * 30, y: h.y - 6 + f * f * 40 };
    g.poly(ellipse(d, 1.4, 2.2), { fill: true, tone: "far", al: 1 - f * 2 });
  }
};

const swim: PoseFn = (g, ph, t) => {
  const bob = Math.sin(ph * 2) * 1.3;
  const sh = { x: 38, y: 55 + bob };
  const hip = { x: 63, y: 58 + bob };
  for (const [s, tone] of [
    [-1, "far"],
    [1, "ink"],
  ] as const) {
    const kick = 12 * Math.sin(ph * 4) * s;
    const knee = off(hip, 90 - 6 + kick, 15);
    const ankle = off(knee, 90 + kick * 1.5, 14);
    g.cap(hip, knee, 4.4, 3, { tone });
    g.cap(knee, ankle, 3, 1.9, { tone });
  }
  const armAt = (q: number) => {
    const el = { x: sh.x - Math.cos(q) * 11, y: sh.y - Math.sin(q) * 11 };
    const wr = { x: sh.x - Math.cos(q - 0.4) * 21, y: sh.y - Math.sin(q - 0.4) * 21 };
    return { el, wr };
  };
  const fa = armAt(ph + Math.PI);
  g.arm(sh, fa.el, fa.wr, "far");
  g.cap(hip, sh, 5.4, 6.2);
  g.head({ x: 29, y: 53 + bob }, t, { cap: true });
  const na = armAt(ph);
  g.arm(sh, na.el, na.wr, "ink");
  // Spray where the hand enters the water.
  const entry = (Math.sin(ph) + 1) / 2;
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i - 2.5) * 0.32;
    const r = 3 + entry * 9 + (i % 2) * 2;
    g.poly(ellipse({ x: na.wr.x + Math.cos(a) * r, y: 60 + Math.sin(a) * r }, 1.1, 1.6), { fill: true, acc: true, al: entry });
  }
  for (const [y, al, w, amp, sp] of [
    [67, 0.35, 2.2, 2, 2.4],
    [62, 0.95, 3.6, 2.6, 3.2],
  ] as const) {
    const pts: P[] = [];
    for (let i = 0; i <= 50; i++) {
      const x = i * 2;
      pts.push({ x, y: y + Math.sin(x * 0.12 + t * sp) * amp + Math.sin(x * 0.31 - t * 1.7) * 0.7 });
    }
    g.poly(pts, { w, acc: true, al });
  }
};

const ride: PoseFn = (g, ph, t) => {
  g.speed(t * 1.4, [16, 28, 40, 88]);
  const back = { x: 24, y: 72 };
  const front = { x: 77, y: 72 };
  const crank = { x: 48, y: 72 };
  for (const c of [back, front]) {
    g.circ(c, 15.5, { w: 3.6, ghost: false });
    for (let s = 0; s < 8; s++) {
      const th = -ph * 1.4 + (s * Math.PI) / 8;
      g.seg({ x: c.x - Math.cos(th) * 13.5, y: c.y - Math.sin(th) * 13.5 }, { x: c.x + Math.cos(th) * 13.5, y: c.y + Math.sin(th) * 13.5 }, { w: 0.9, al: 0.35, acc: true, ghost: false });
    }
    g.circ(c, 18.5, { w: 1.2, acc: true, al: 0.35, ghost: false });
  }
  const seat = { x: 41, y: 47 };
  const headTube = { x: 69, y: 45 };
  for (const [a, b] of [
    [back, crank],
    [crank, seat],
    [seat, back],
    [seat, headTube],
    [crank, headTube],
    [headTube, front],
  ] as const)
    g.seg(a, b, { w: 2.6, ghost: false });
  const hip = { x: 41, y: 43 };
  const sh = { x: 61, y: 31 };
  const pedal = (q: number) => ({ x: crank.x + Math.cos(q) * 8, y: crank.y + Math.sin(q) * 8 });
  const [fk, fa] = g.joint(hip, pedal(ph + Math.PI), 17.5, 17.5);
  g.leg(hip, fk, fa, "far", "far", 90);
  const [fel, fwr] = g.joint(sh, { x: 71, y: 42 }, 9, 9);
  g.arm(sh, fel, fwr, "far");
  g.cap(hip, sh, 5.2, 6.2, { tone: "acc" });
  g.circ(hip, 5.4, { fill: true });
  g.head({ x: 67, y: 23.5 }, t, { cap: true });
  const [nk, na] = g.joint(hip, pedal(ph), 17.5, 17.5);
  g.leg(hip, nk, na, "ink", "acc", 90);
  g.arm(sh, fel, fwr, "ink");
};

const lift: PoseFn = (g, ph, t) => {
  const e = smooth((1 - Math.cos(ph)) / 2);
  const hipY = 52 + 14 * e;
  const shY = hipY - 21;
  // A flash of impact lines as the bar locks out at the top.
  const top = Math.max(0, 1 - e / 0.06);
  if (top > 0) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const c = { x: 50, y: shY - 4 };
      g.seg({ x: c.x + Math.cos(a) * 30, y: c.y + Math.sin(a) * 30 }, { x: c.x + Math.cos(a) * 42, y: c.y + Math.sin(a) * 42 }, { w: 1.6, tone: "far", al: top * 0.8, ghost: false });
    }
  }
  for (const [x, fx, bend] of [
    [45, 37, -1],
    [55, 63, 1],
  ] as const) {
    const hip = { x, y: hipY };
    const [k, a] = g.joint(hip, { x: fx, y: 89 }, 20, 20, bend);
    g.leg(hip, k, a, "ink", "acc", bend > 0 ? 90 : -90);
  }
  g.cap({ x: 44, y: hipY }, { x: 56, y: hipY }, 5.4, 5.4);
  g.cap({ x: 50, y: hipY - 2 }, { x: 50, y: shY }, 7, 9, { tone: "acc" });
  g.head({ x: 50, y: shY - 9 }, t, { front: true });
  const barY = shY - 1;
  g.seg({ x: 12, y: barY }, { x: 88, y: barY }, { w: 2.6 });
  for (const [x, h] of [
    [17, 10],
    [23, 8],
    [77, 8],
    [83, 10],
  ] as const)
    g.cap({ x, y: barY - h }, { x, y: barY + h }, 2.4, 2.4, { tone: "acc" });
  for (const [sx, hx, bend] of [
    [42, 35, -1],
    [58, 65, 1],
  ] as const) {
    const sh = { x: sx, y: shY + 1 };
    const [el, wr] = g.joint(sh, { x: hx, y: barY }, 9, 9, bend);
    g.arm(sh, el, wr, "ink");
  }
  // Sweat drops at the bottom of the squat.
  const deep = Math.max(0, (e - 0.7) / 0.3);
  for (const s of [-1, 1]) {
    const f = (t * 1.3 + (s > 0 ? 0.5 : 0)) % 1;
    g.poly(ellipse({ x: 50 + s * (8 + f * 10), y: shY - 12 + f * 14 }, 1.2, 1.9), { fill: true, tone: "far", al: deep * (1 - f) });
  }
};

const cook: PoseFn = (g, ph, t) => {
  const tilt = -7 * Math.sin(ph);
  const pivot = { x: 66, y: 70 };
  const rot = (p: P): P => {
    const c = Math.cos(rad(tilt));
    const s = Math.sin(rad(tilt));
    return { x: pivot.x + (p.x - pivot.x) * c - (p.y - pivot.y) * s, y: pivot.y + (p.x - pivot.x) * s + (p.y - pivot.y) * c };
  };
  // Flame: three layered tongues that flicker.
  for (let k = 0; k < 3; k++) {
    const pts: P[] = [];
    const cx = 40 + k * 8;
    const h = 10 + Math.sin(t * 11 + k * 2) * 3 + Math.sin(t * 7.3 + k) * 2;
    pts.push({ x: cx - 6, y: 92 });
    pts.push({ x: cx - 3, y: 92 - h * 0.6 });
    pts.push({ x: cx + Math.sin(t * 9 + k) * 2, y: 92 - h });
    pts.push({ x: cx + 3, y: 92 - h * 0.6 });
    pts.push({ x: cx + 6, y: 92 });
    g.poly(pts, { fill: true, acc: true, al: 0.55 + k * 0.12 });
  }
  const pan: P[] = [];
  for (let i = 0; i <= 16; i++) {
    const k = i / 16;
    pan.push(rot({ x: 24 + k * 42, y: 70 + Math.sin(k * Math.PI) * 8 }));
  }
  g.poly(pan, { w: 4.2 });
  g.seg(rot({ x: 66, y: 70 }), rot({ x: 95, y: 62 }), { w: 4, ghost: false });
  const f = (ph / (Math.PI * 2)) % 1;
  const lift = Math.sin(f * Math.PI);
  const c = { x: 45, y: 70 - lift * 34 };
  const spin = f * Math.PI * 2;
  g.seg({ x: c.x - Math.cos(spin) * 9, y: c.y - Math.sin(spin) * 3.2 }, { x: c.x + Math.cos(spin) * 9, y: c.y + Math.sin(spin) * 3.2 }, { w: 5, acc: true });
  for (let s = 0; s < 3; s++) {
    const pts: P[] = [];
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      pts.push({ x: 32 + s * 13 + Math.sin(u * 6 + t * 2 + s) * 3, y: 54 - u * 34 });
    }
    g.poly(pts, { w: 1.6, al: 0.22 });
  }
};

function ellipse(c: P, rx: number, ry: number, n = 20, narrow = 0): P[] {
  const pts: P[] = [];
  for (let i = 0; i < n; i++) {
    const th = (i / n) * Math.PI * 2;
    const k = 1 - narrow * Math.max(0, -Math.sin(th));
    pts.push({ x: c.x + Math.cos(th) * rx * k, y: c.y + Math.sin(th) * ry });
  }
  pts.push(pts[0]);
  return pts;
}

const egg: PoseFn = (g, ph) => {
  const h = Math.abs(Math.sin(ph));
  const squash = Math.max(0, 1 - h * 5);
  const sx = 1 + 0.16 * squash;
  const sy = 1 - 0.16 * squash;
  const base = 88 - h * 22;
  const cy = base - 22 * sy;
  g.poly(ellipse({ x: 50, y: 92 }, 15 * (1 - h * 0.5), 2.2), { fill: true, al: 0.15 });
  const shell = ellipse({ x: 50, y: cy }, 17 * sx, 22 * sy, 36, 0.16);
  g.poly(shell, { fill: true, ghost: true, col: "#fffaf0" });
  g.poly(shell, { w: 2.8 });
  g.poly(ellipse({ x: 50, y: cy + 4 }, 7.5 * sx, 7.5 * sy), { fill: true, acc: true });
  g.poly(ellipse({ x: 44, y: cy - 10 }, 2, 3.6), { fill: true, al: 0.25 });
  g.emit.push({ x: 50, y: cy - 20 * sy }, { x: 36, y: cy }, { x: 64, y: cy });
};

const water: PoseFn = (g, ph) => {
  const f = (ph / (Math.PI * 2)) % 1;
  const y = 18 + Math.min(1, f * 1.6) * 54;
  if (f < 0.62) {
    const pts: P[] = [];
    for (let i = 0; i <= 24; i++) {
      const th = (i / 24) * Math.PI * 2;
      const r = 8 * (1 - 0.6 * Math.max(0, -Math.sin(th)));
      pts.push({ x: 50 + Math.cos(th) * r, y: y + Math.sin(th) * 10 - (Math.sin(th) < -0.85 ? 5 : 0) });
    }
    g.poly(pts, { fill: true, acc: true, ghost: true });
    g.emit.push({ x: 50, y });
  }
  for (let k = 0; k < 3; k++) {
    const u = Math.max(0, f - 0.6 - k * 0.1) * 2.6;
    if (u > 0 && u < 1) g.poly(ellipse({ x: 50, y: 82 }, 4 + u * 34, 1 + u * 7, 32), { w: 2.4 - u * 1.6, acc: true, al: 1 - u });
  }
};

const calm: PoseFn = (g, ph) => {
  const b = (1 - Math.cos(ph)) / 2;
  g.poly(ellipse({ x: 50, y: 52 }, 30 + b * 10, 30 + b * 10, 40), { w: 1.6, acc: true, al: 0.5 * (1 - b) + 0.15 });
  g.seg({ x: 30, y: 78 }, { x: 70, y: 78 }, { w: 6 });
  const hip = { x: 50, y: 72 };
  const sh = g.body({ x: 50, y: 72 - b * 1.2 }, 0);
  g.ik(sh, { x: 36, y: 74 }, 13, 12, 3.6, 3.1, -1);
  g.ik(sh, { x: 64, y: 74 }, 13, 12, 3.6, 3.1, 1);
  void hip;
};

const KIND: Record<string, { fn: PoseFn; rate: number; drift: number }> = {
  steps: { fn: walk, rate: 1.1, drift: 1 },
  run: { fn: run, rate: 1.9, drift: 1.6 },
  swim: { fn: swim, rate: 0.7, drift: 1 },
  ride: { fn: ride, rate: 1.2, drift: 1.3 },
  workouts: { fn: lift, rate: 0.55, drift: 0 },
  cooking: { fn: cook, rate: 0.5, drift: 0 },
  protein: { fn: egg, rate: 0.9, drift: 0 },
  water: { fn: water, rate: 0.6, drift: 0 },
};

type Mote = { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number };

export class DotFigure {
  private ctx: CanvasRenderingContext2D;
  private ph = 0;
  private t = 0;
  private speed = 1;
  private w = 1;
  private h = 1;
  private dpr = 1;
  private ink = "#17171f";
  private acc = "#e63946";
  private p = { x: 0, y: 0, inside: false };
  private ghosts: Prim[][] = [];
  private ghostClock = 0;
  private motes: Mote[] = [];
  private lastEmit: P[] = [];
  visible = true;
  private off: Array<() => void> = [];

  constructor(
    private canvas: HTMLCanvasElement,
    private hit: HTMLElement,
    private kind: string,
    private still: boolean,
  ) {
    this.ctx = canvas.getContext("2d")!;
    this.resize();
    const local = (e: PointerEvent) => {
      const r = this.canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const move = (e: PointerEvent) => (this.p = { ...local(e), inside: true });
    const leave = () => (this.p.inside = false);
    const down = (e: PointerEvent) => this.burst(local(e));
    hit.addEventListener("pointermove", move);
    hit.addEventListener("pointerleave", leave);
    hit.addEventListener("pointerdown", down);
    this.off.push(() => {
      hit.removeEventListener("pointermove", move);
      hit.removeEventListener("pointerleave", leave);
      hit.removeEventListener("pointerdown", down);
    });
  }

  private get s() {
    return Math.min(this.w, this.h) / 100;
  }

  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = Math.max(1, this.canvas.clientWidth);
    this.h = Math.max(1, this.canvas.clientHeight);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    const cs = getComputedStyle(this.canvas);
    this.ink = cs.color || this.ink;
    this.acc = cs.getPropertyValue("--tc").trim() || this.acc;
    if (this.still) this.drawStill();
  }

  private pose(): Pose {
    const g = new Pose();
    (KIND[this.kind]?.fn ?? calm)(g, this.ph, this.t);
    return g;
  }

  /** From the 100 by 100 drawing space to the canvas. */
  private tx(p: P): P {
    const s = this.s;
    return { x: (this.w - 100 * s) / 2 + p.x * s, y: (this.h - 100 * s) / 2 + p.y * s };
  }

  private burst(at: P) {
    const s = this.s;
    for (const m of this.motes) {
      const dx = m.x - at.x;
      const dy = m.y - at.y;
      const d = Math.hypot(dx, dy) || 1;
      m.vx += (dx / d) * 120 * s;
      m.vy += (dy / d) * 120 * s;
    }
    for (let i = 0; i < 70; i++) {
      const src = this.lastEmit[Math.floor(Math.random() * this.lastEmit.length)];
      if (!src) break;
      const p = this.tx(src);
      const a = Math.random() * Math.PI * 2;
      const v = (40 + Math.random() * 110) * s;
      this.motes.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 0.6 + Math.random() * 0.8, r: (0.5 + Math.random() * 1.3) * s });
    }
  }

  frame(dt: number) {
    const want = this.p.inside ? 2.2 : 1;
    this.speed += (want - this.speed) * Math.min(1, dt * 4);
    const spec = KIND[this.kind] ?? { rate: 0.25, drift: 0 };
    this.ph += dt * spec.rate * Math.PI * 2 * this.speed;
    this.t += dt * this.speed;
    const g = this.pose();
    this.lastEmit = g.emit;

    // Keep a few recent poses for the fading trail.
    this.ghostClock += dt * this.speed;
    if (this.ghostClock > 0.075) {
      this.ghostClock = 0;
      this.ghosts.unshift(g.prims.filter((p) => p.ghost));
      this.ghosts.length = Math.min(this.ghosts.length, 4);
    }

    // Particles drift off the figure, carried back by its motion and a gentle swirl.
    const s = this.s;
    const rate = (this.p.inside ? 70 : 28) * dt;
    for (let i = 0; i < rate; i++) {
      const src = g.emit[Math.floor(Math.random() * g.emit.length)];
      if (!src) break;
      const p = this.tx(src);
      this.motes.push({
        x: p.x + (Math.random() - 0.5) * 3 * s,
        y: p.y + (Math.random() - 0.5) * 3 * s,
        vx: (-18 * spec.drift - 4 + (Math.random() - 0.5) * 10) * s,
        vy: (-6 + (Math.random() - 0.5) * 10) * s,
        life: 0,
        max: 0.7 + Math.random() * 0.9,
        r: (0.35 + Math.random() * 1.1) * s,
      });
    }
    const R = 22 * s;
    for (const m of this.motes) {
      m.life += dt;
      const nx = Math.sin(m.y * 0.09 + this.t * 1.3) * 14 * s;
      const ny = Math.cos(m.x * 0.08 - this.t * 1.1) * 10 * s;
      m.vx += nx * dt;
      m.vy += ny * dt;
      if (this.p.inside) {
        const dx = m.x - this.p.x;
        const dy = m.y - this.p.y;
        const d = Math.hypot(dx, dy);
        if (d < R && d > 0.01) {
          m.vx += (dx / d) * (1 - d / R) * 900 * s * dt;
          m.vy += (dy / d) * (1 - d / R) * 900 * s * dt;
        }
      }
      m.vx *= Math.pow(0.35, dt);
      m.vy *= Math.pow(0.35, dt);
      m.x += m.vx * dt;
      m.y += m.vy * dt;
    }
    this.motes = this.motes.filter((m) => m.life < m.max);
    if (this.motes.length > 420) this.motes.splice(0, this.motes.length - 420);

    this.draw(g.prims, spec.drift);
  }

  private stroke(p: Prim, color: string, alpha: number, dx: number) {
    const { ctx } = this;
    const s = this.s;
    ctx.globalAlpha = alpha * p.al;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    const T = (q: P) => {
      const r = this.tx(q);
      return { x: r.x + dx, y: r.y };
    };
    if (p.k === "seg") {
      const a = T(p.a);
      const b = T(p.b);
      ctx.lineWidth = p.w * s;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    } else if (p.k === "circ") {
      const c = T(p.c);
      ctx.beginPath();
      ctx.arc(c.x, c.y, p.r * s, 0, Math.PI * 2);
      if (p.fill) ctx.fill();
      else {
        ctx.lineWidth = p.w * s;
        ctx.stroke();
      }
    } else {
      if (p.pts.length < 2) return;
      ctx.beginPath();
      const f = T(p.pts[0]);
      ctx.moveTo(f.x, f.y);
      for (let i = 1; i < p.pts.length; i++) {
        const q = T(p.pts[i]);
        ctx.lineTo(q.x, q.y);
      }
      if (p.fill) ctx.fill();
      if (p.w > 0 && !p.fill) {
        ctx.lineWidth = p.w * s;
        ctx.stroke();
      }
    }
  }

  private draw(prims: Prim[], drift: number) {
    const { ctx } = this;
    const s = this.s;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // A soft disc of the habit's color behind the figure.
    const c = this.tx({ x: 50, y: 54 });
    const glow = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, 50 * s);
    glow.addColorStop(0, this.mix(0.2));
    glow.addColorStop(0.7, this.mix(0.07));
    glow.addColorStop(1, this.mix(0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, this.w, this.h);

    // The poses just passed, fading back in the habit's color.
    for (let i = this.ghosts.length - 1; i >= 0; i--) {
      const alpha = 0.22 * (1 - i / this.ghosts.length);
      const dx = -drift * (i + 1) * 3.2 * s;
      for (const p of this.ghosts[i]) this.stroke(p, this.acc, alpha, dx);
    }

    for (const m of this.motes) {
      const k = m.life / m.max;
      ctx.globalAlpha = Math.sin(Math.min(1, k) * Math.PI) * 0.85;
      ctx.fillStyle = this.acc;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r * (1 - k * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }

    for (const p of prims) this.stroke(p, this.color(p), 1, 0);
    ctx.globalAlpha = 1;
  }

  private color(p: Prim) {
    if (p.k === "poly" && p.col) return p.col;
    if (p.tone === "acc" || (!p.tone && p.acc)) return this.acc;
    if (p.tone === "far") return "#77778a";
    if (p.tone === "paper") return "#fffaf2";
    return this.ink;
  }

  private mix(a: number) {
    const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(this.acc);
    if (!m) return `rgba(230,57,70,${a})`;
    return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})`;
  }

  private drawStill() {
    this.ph = 0.9;
    this.t = 0.3;
    const g = this.pose();
    this.ghosts = [];
    this.motes = [];
    this.draw(g.prims, 0);
  }

  destroy() {
    this.off.forEach((f) => f());
    this.off = [];
  }
}

// One loop for every piece on screen.
const live = new Set<DotFigure>();
let raf = 0;
let last = 0;
const tick = (now: number) => {
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
  last = now;
  for (const f of live) {
    if (!f.visible) continue;
    try {
      f.frame(dt);
    } catch {
      /* one piece failing must not stop the others */
    }
  }
  raf = live.size ? requestAnimationFrame(tick) : 0;
  if (!raf) last = 0;
};

export function startFigure(f: DotFigure) {
  live.add(f);
  if (!raf) raf = requestAnimationFrame(tick);
}

export function stopFigure(f: DotFigure) {
  live.delete(f);
}
