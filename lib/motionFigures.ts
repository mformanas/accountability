/**
 * Motion artworks for the "motion" look's Home (?theme=motion). Each habit is a small animated piece in the
 * spirit of chronophotography: a solid ink figure doing the habit (walking, running, swimming, riding, a front
 * squat, a pan flip, a bouncing egg), the poses it just passed through fading behind it in the habit's color,
 * and fine particles drifting off it like dust or spray. Pointing at a piece speeds it up and pushes the
 * particles aside; a press throws a burst of particles off the figure. One shared animation loop runs only the
 * pieces on screen, and with reduced motion each piece is drawn once, standing still.
 */

type P = { x: number; y: number };
type Prim =
  | { k: "seg"; a: P; b: P; w: number; acc: boolean; al: number; ghost: boolean }
  | { k: "circ"; c: P; r: number; fill: boolean; w: number; acc: boolean; al: number; ghost: boolean }
  | { k: "poly"; pts: P[]; w: number; fill: boolean; acc: boolean; al: number; ghost: boolean; col?: string };

const rad = (d: number) => (d * Math.PI) / 180;
/** A point len away from o at angle d degrees, where 0 points straight down and positive leans forward (+x). */
const off = (o: P, d: number, len: number): P => ({ x: o.x + Math.sin(rad(d)) * len, y: o.y + Math.cos(rad(d)) * len });

type Opt = { w?: number; acc?: boolean; al?: number; ghost?: boolean };

class Pose {
  prims: Prim[] = [];
  /** Points on the figure that particles can drift off. */
  emit: P[] = [];
  seg(a: P, b: P, o: Opt = {}) {
    const ghost = o.ghost ?? true;
    this.prims.push({ k: "seg", a, b, w: o.w ?? 3.2, acc: !!o.acc, al: o.al ?? 1, ghost });
    if (ghost) this.emit.push(a, b, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  }
  circ(c: P, r: number, o: Opt & { fill?: boolean } = {}) {
    this.prims.push({ k: "circ", c, r, fill: o.fill ?? false, w: o.w ?? 3, acc: !!o.acc, al: o.al ?? 1, ghost: o.ghost ?? true });
  }
  poly(pts: P[], o: Opt & { fill?: boolean; col?: string } = {}) {
    this.prims.push({ k: "poly", pts, w: o.w ?? 3, fill: o.fill ?? false, acc: !!o.acc, al: o.al ?? 1, ghost: o.ghost ?? false, col: o.col });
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

const walk: PoseFn = (g, ph) => {
  const hip = { x: 50, y: 51 - 1.8 * Math.abs(Math.cos(ph)) };
  const sh = off(hip, 176, 21);
  const legs: Array<[number, boolean]> = [
    [ph + Math.PI, false],
    [ph, true],
  ];
  // The far arm and leg first, so the near ones sit on top.
  for (const [q] of legs) {
    const up = -22 * Math.sin(q);
    g.limb(sh, up, 12, up + 24, 11, 3.6, 3.1);
  }
  for (const [q, near] of legs) {
    const thigh = 25 * Math.sin(q);
    const flex = 40 * Math.max(0, Math.cos(q));
    g.limb(hip, thigh, 19, thigh - flex, 19, 5.6, 4.4, near);
  }
  g.body(hip, 4);
  const u = ph / Math.PI;
  for (let k = 0; k < 5; k++) {
    const age = (u % 1) + k;
    const x = 56 - age * 15.5;
    const y = 91 + (Math.floor(u - k) % 2 === 0 ? 0 : 2.5);
    g.poly(ellipse({ x, y }, 3.6, 1.4), { fill: true, acc: true, al: edgeFade((x - 2) / 54) * 0.8 });
  }
};

const run: PoseFn = (g, ph) => {
  const hip = { x: 52, y: 48 - 3.4 * Math.abs(Math.sin(ph)) };
  const sh = off(hip, 180 - 16, 21);
  const sides: Array<[number, boolean]> = [
    [ph + Math.PI, false],
    [ph, true],
  ];
  for (const [q] of sides) {
    const up = -48 * Math.sin(q) + 8;
    g.limb(sh, up, 12, up + 92, 11, 3.6, 3.1);
  }
  for (const [q, near] of sides) {
    const thigh = 12 + 46 * Math.sin(q);
    const flex = 16 + 78 * Math.max(0, Math.cos(q));
    g.limb(hip, thigh, 19, thigh - flex, 19, 5.8, 4.4, near);
  }
  g.body(hip, 16);
};

const swim: PoseFn = (g, ph, t) => {
  const bob = Math.sin(ph * 2) * 1.3;
  const sh = { x: 38, y: 55 + bob };
  const hip = { x: 64, y: 58 + bob };
  for (const s of [1, -1]) {
    const kick = 12 * Math.sin(ph * 4) * s;
    g.limb(hip, 90 - 8 + kick, 15, 90 + kick * 1.4, 14, 5, 4);
  }
  g.seg(sh, hip, { w: 8 });
  g.circ({ x: 29, y: 53 + bob }, 6.2, { fill: true });
  for (const q of [ph + Math.PI, ph]) {
    const elbow = { x: sh.x - Math.cos(q) * 12, y: sh.y - Math.sin(q) * 12 };
    const hand = { x: sh.x - Math.cos(q - 0.35) * 23, y: sh.y - Math.sin(q - 0.35) * 23 };
    g.seg(sh, elbow, { w: 4 });
    g.seg(elbow, hand, { w: 3.4 });
  }
  // Water in three layers, the near one over the swimmer's lower half.
  for (const [y, al, w, amp, sp] of [
    [66, 0.35, 2.2, 2, 2.4],
    [62, 0.9, 3.4, 2.6, 3.2],
  ] as const) {
    const pts: P[] = [];
    for (let i = 0; i <= 50; i++) {
      const x = i * 2;
      pts.push({ x, y: y + Math.sin(x * 0.12 + t * sp) * amp + Math.sin(x * 0.31 - t * 1.7) * 0.7 });
    }
    g.poly(pts, { w, acc: true, al });
  }
};

const ride: PoseFn = (g, ph) => {
  const back = { x: 24, y: 72 };
  const front = { x: 77, y: 72 };
  const crank = { x: 48, y: 72 };
  for (const c of [back, front]) {
    g.circ(c, 15.5, { w: 3.6, ghost: false });
    for (let s = 0; s < 8; s++) {
      const th = -ph * 1.4 + (s * Math.PI) / 8;
      g.seg({ x: c.x - Math.cos(th) * 13.5, y: c.y - Math.sin(th) * 13.5 }, { x: c.x + Math.cos(th) * 13.5, y: c.y + Math.sin(th) * 13.5 }, { w: 0.9, al: 0.35, acc: true, ghost: false });
    }
    g.circ(c, 18, { w: 1.2, acc: true, al: 0.35, ghost: false });
  }
  const seat = { x: 41, y: 47 };
  const head = { x: 69, y: 45 };
  for (const [a, b] of [
    [back, crank],
    [crank, seat],
    [seat, back],
    [seat, head],
    [crank, head],
    [head, front],
  ] as const)
    g.seg(a, b, { w: 2.6, ghost: false });
  const hip = { x: 41, y: 43 };
  const sh = { x: 60, y: 29 };
  g.ik(hip, { x: crank.x + Math.cos(ph + Math.PI) * 8, y: crank.y + Math.sin(ph + Math.PI) * 8 }, 17, 17, 5, 4);
  g.seg(hip, sh, { w: 7.5 });
  g.circ({ x: 66, y: 21.5 }, 6.2, { fill: true });
  g.ik(sh, { x: 71, y: 41 }, 9, 9, 3.6, 3.1);
  g.ik(hip, { x: crank.x + Math.cos(ph) * 8, y: crank.y + Math.sin(ph) * 8 }, 17, 17, 5.6, 4.4, 1, true);
};

const lift: PoseFn = (g, ph) => {
  const e = smooth((1 - Math.cos(ph)) / 2);
  const hipY = 52 + 14 * e;
  const shY = hipY - 22;
  g.ik({ x: 45, y: hipY }, { x: 38, y: 90 }, 20, 20, 5.8, 4.6, -1);
  g.ik({ x: 55, y: hipY }, { x: 62, y: 90 }, 20, 20, 5.8, 4.6, 1);
  g.seg({ x: 44, y: hipY }, { x: 56, y: hipY }, { w: 6 });
  g.seg({ x: 50, y: hipY }, { x: 50, y: shY }, { w: 9 });
  g.circ({ x: 50, y: shY - 9 }, 6.2, { fill: true });
  const barY = shY - 1;
  g.seg({ x: 14, y: barY }, { x: 86, y: barY }, { w: 2.4 });
  for (const [x, h] of [
    [19, 9],
    [24, 7],
    [76, 7],
    [81, 9],
  ] as const)
    g.seg({ x, y: barY - h }, { x, y: barY + h }, { w: 4.2, acc: true });
  g.ik({ x: 43, y: shY + 1 }, { x: 36, y: barY }, 9, 9, 3.6, 3.1, -1);
  g.ik({ x: 57, y: shY + 1 }, { x: 64, y: barY }, 9, 9, 3.6, 3.1, 1);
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
      this.ghosts.length = Math.min(this.ghosts.length, 6);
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
      const alpha = 0.32 * (1 - i / this.ghosts.length);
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

    for (const p of prims) this.stroke(p, p.k === "poly" && p.col ? p.col : p.acc ? this.acc : this.ink, 1, 0);
    ctx.globalAlpha = 1;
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
