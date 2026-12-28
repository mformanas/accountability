/**
 * Kinetic dot figures for the "motion" look's Home (?theme=motion). Each habit is a small figure made only of
 * dots: a walker, a runner, a swimmer, a rider, a lifter, a pan flip, a bouncing egg. Every frame the figure's
 * pose is worked out as lines and rings, those are sampled into target points, and the dots spring toward
 * them, so they flow with the movement. Pointing at a figure pushes its dots aside and speeds it up; a press
 * bursts them apart before they gather again. One shared animation loop runs only the figures on screen, and
 * with reduced motion each figure is drawn once, standing still.
 */

type P = { x: number; y: number };
type Target = { x: number; y: number; acc: boolean; a: number };

const rad = (d: number) => (d * Math.PI) / 180;
/** A point len away from o at angle d degrees, where 0 points straight down and positive leans forward (+x). */
const off = (o: P, d: number, len: number): P => ({ x: o.x + Math.sin(rad(d)) * len, y: o.y + Math.cos(rad(d)) * len });
const SPACING = 2.3;

class Pose {
  t: Target[] = [];
  line(a: P, b: P, opts: { acc?: boolean; a?: number; len?: number } = {}) {
    const len = opts.len ?? Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(2, Math.round(len / SPACING));
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      this.t.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, acc: !!opts.acc, a: opts.a ?? 1 });
    }
  }
  ring(c: P, r: number, opts: { acc?: boolean; rot?: number; n?: number; sx?: number; sy?: number; a?: number } = {}) {
    const n = opts.n ?? Math.max(8, Math.round((2 * Math.PI * r) / SPACING));
    for (let i = 0; i < n; i++) {
      const th = (i / n) * Math.PI * 2 + (opts.rot ?? 0);
      this.t.push({ x: c.x + Math.cos(th) * r * (opts.sx ?? 1), y: c.y + Math.sin(th) * r * (opts.sy ?? 1), acc: !!opts.acc, a: opts.a ?? 1 });
    }
  }
  dot(p: P, opts: { acc?: boolean; a?: number } = {}) {
    this.t.push({ x: p.x, y: p.y, acc: !!opts.acc, a: opts.a ?? 1 });
  }
  /** Two lines from o: the first at angle d1 for l1, the second from its end at d2 for l2. */
  limb(o: P, d1: number, l1: number, d2: number, l2: number, acc = false) {
    const j = off(o, d1, l1);
    const e = off(j, d2, l2);
    this.line(o, j, { len: l1 });
    this.line(j, e, { len: l2, acc });
    return e;
  }
  /** A leg or arm from o to e, bent at the joint toward +x (knees forward). */
  ik(o: P, e: P, l1: number, l2: number, acc = false, bend = 1) {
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
    this.line(o, j, { len: l1 });
    this.line(j, { x: o.x + dx, y: o.y + dy }, { len: l2, acc });
  }
  /** Head and torso from the hip, leaning lean degrees forward. Returns the shoulder. */
  body(hip: P, lean: number) {
    const sh = off(hip, 180 - lean, 22);
    this.line(hip, sh, { len: 22 });
    this.ring(off(hip, 180 - lean, 30), 6, { n: 15 });
    return sh;
  }
}

/** Fades a moving element in and out near the edges of its run, so it never jumps. */
const edgeFade = (u: number) => Math.max(0, Math.min(1, Math.min(u, 1 - u) * 5));

type PoseFn = (p: Pose, ph: number, t: number) => void;

const walk: PoseFn = (g, ph) => {
  const hip = { x: 50, y: 50 - 1.6 * Math.abs(Math.cos(ph)) };
  const sh = g.body(hip, 4);
  for (const q of [ph, ph + Math.PI]) {
    const thigh = 24 * Math.sin(q);
    const flex = 36 * Math.max(0, Math.cos(q));
    g.limb(hip, thigh, 19, thigh - flex, 19, q === ph);
    const up = -20 * Math.sin(q);
    g.limb(sh, up, 12, up + 22, 11);
  }
  // Footprints left behind on the ground, drifting back as the walker goes on.
  const u = ph / Math.PI;
  for (let k = 0; k < 5; k++) {
    const age = (u % 1) + k;
    const x = 56 - age * 15.5;
    const a = edgeFade((x - 2) / 54);
    const y = 92 + (Math.floor(u - k) % 2 === 0 ? 0 : 2.5);
    g.dot({ x: x - 2.4, y }, { acc: true, a });
    g.dot({ x, y }, { acc: true, a });
    g.dot({ x: x + 2.4, y }, { acc: true, a });
  }
};

const run: PoseFn = (g, ph) => {
  const hip = { x: 52, y: 48 - 3.2 * Math.abs(Math.sin(ph)) };
  const sh = g.body(hip, 16);
  for (const q of [ph, ph + Math.PI]) {
    const thigh = 12 + 44 * Math.sin(q);
    const flex = 18 + 74 * Math.max(0, Math.cos(q));
    g.limb(hip, thigh, 19, thigh - flex, 19, q === ph);
    const up = -46 * Math.sin(q) + 8;
    g.limb(sh, up, 12, up + 88, 11);
  }
  // Speed lines streaming back.
  [30, 42, 58, 72].forEach((y, i) => {
    const u = ((ph / (Math.PI * 2)) * 1.6 + i * 0.27) % 1;
    const x = 36 - u * 34;
    const a = edgeFade(u) * 0.75;
    g.line({ x, y }, { x: x - 10, y }, { a, len: 10 });
  });
};

const swim: PoseFn = (g, ph, t) => {
  const bob = Math.sin(ph * 2) * 1.2;
  const sh = { x: 36, y: 54 + bob };
  const hip = { x: 64, y: 57 + bob };
  g.line(sh, hip, { len: 28 });
  g.ring({ x: 27, y: 52 + bob }, 6, { n: 15 });
  for (const q of [ph, ph + Math.PI]) {
    // Arms wheel over: down through the water and forward again above it.
    const hand = { x: sh.x - Math.cos(q) * 22, y: sh.y - Math.sin(q) * 22 };
    g.line(sh, hand, { len: 22 });
  }
  for (const s of [1, -1]) {
    const kick = 12 * Math.sin(ph * 4) * s;
    g.limb(hip, 90 - 8 + kick, 15, 90 + kick * 1.4, 14);
  }
  // Water: a rolling line of dots in the habit's color.
  for (let i = 0; i <= 40; i++) {
    const x = i * 2.5;
    g.dot({ x, y: 62 + Math.sin(x * 0.13 + t * 3.2) * 2.4 }, { acc: true, a: edgeFade(i / 40) });
  }
};

const ride: PoseFn = (g, ph) => {
  const back = { x: 24, y: 72 };
  const front = { x: 77, y: 72 };
  const crank = { x: 48, y: 72 };
  for (const c of [back, front]) {
    g.ring(c, 15, { acc: true, rot: -ph, n: 24 });
    for (let s = 0; s < 3; s++) {
      const th = -ph + (s * Math.PI) / 3;
      g.line({ x: c.x - Math.cos(th) * 12, y: c.y - Math.sin(th) * 12 }, { x: c.x + Math.cos(th) * 12, y: c.y + Math.sin(th) * 12 }, { a: 0.45, len: 24 });
    }
  }
  const seat = { x: 41, y: 47 };
  const head = { x: 69, y: 45 };
  g.line(back, crank, { len: 24 });
  g.line(crank, seat, { len: 26 });
  g.line(seat, back, { len: 30 });
  g.line(seat, head, { len: 28 });
  g.line(crank, head, { len: 34 });
  g.line(head, front, { len: 28 });
  const hip = { x: 41, y: 43 };
  const sh = { x: 60, y: 29 };
  g.line(hip, sh, { len: 23 });
  g.ring({ x: 66, y: 22 }, 6, { n: 15 });
  g.ik(sh, { x: 71, y: 41 }, 9, 9);
  for (const q of [ph, ph + Math.PI]) {
    g.ik(hip, { x: crank.x + Math.cos(q) * 8, y: crank.y + Math.sin(q) * 8 }, 17, 17);
  }
};

const lift: PoseFn = (g, ph) => {
  // A front squat seen from the front: knees out, barbell across the shoulders, plates in the habit's color.
  const d = (1 - Math.cos(ph)) / 2;
  const e = d * d * (3 - 2 * d);
  const hipY = 52 + 14 * e;
  const shY = hipY - 22;
  g.line({ x: 50, y: hipY }, { x: 50, y: shY }, { len: 22 });
  g.ring({ x: 50, y: shY - 9 }, 6, { n: 15 });
  g.line({ x: 44, y: hipY }, { x: 56, y: hipY }, { len: 12 });
  g.ik({ x: 44, y: hipY }, { x: 38, y: 90 }, 20, 20, false, -1);
  g.ik({ x: 56, y: hipY }, { x: 62, y: 90 }, 20, 20, false, 1);
  const barY = shY - 1;
  g.line({ x: 18, y: barY }, { x: 82, y: barY }, { len: 64 });
  for (const x of [20, 25, 75, 80]) g.line({ x, y: barY - 8 }, { x, y: barY + 8 }, { acc: true, len: 16 });
  g.line({ x: 44, y: shY + 1 }, { x: 38, y: shY + 9 }, { len: 10 });
  g.line({ x: 38, y: shY + 9 }, { x: 36, y: barY }, { len: 10 });
  g.line({ x: 56, y: shY + 1 }, { x: 62, y: shY + 9 }, { len: 10 });
  g.line({ x: 62, y: shY + 9 }, { x: 64, y: barY }, { len: 10 });
};

const cook: PoseFn = (g, ph, t) => {
  const tilt = -6 * Math.sin(ph);
  const pivot = { x: 66, y: 70 };
  const rot = (p: P): P => {
    const c = Math.cos(rad(tilt));
    const s = Math.sin(rad(tilt));
    return { x: pivot.x + (p.x - pivot.x) * c - (p.y - pivot.y) * s, y: pivot.y + (p.x - pivot.x) * s + (p.y - pivot.y) * c };
  };
  for (let i = 0; i <= 16; i++) {
    const k = i / 16;
    g.dot(rot({ x: 26 + k * 40, y: 70 + Math.sin(k * Math.PI) * 7 }));
  }
  g.line(rot({ x: 66, y: 70 }), rot({ x: 94, y: 63 }), { len: 29 });
  // The pancake flips once a cycle.
  const f = (ph / (Math.PI * 2)) % 1;
  const lift = Math.sin(f * Math.PI);
  const c = { x: 46, y: 70 - lift * 34 };
  const spin = f * Math.PI * 2;
  g.line({ x: c.x - Math.cos(spin) * 9, y: c.y - Math.sin(spin) * 3 }, { x: c.x + Math.cos(spin) * 9, y: c.y + Math.sin(spin) * 3 }, { acc: true, len: 18 });
  // Flame and steam.
  for (let i = 0; i < 7; i++) {
    const x = 36 + i * 3.4;
    g.dot({ x, y: 88 - Math.abs(Math.sin(t * 9 + i * 1.7)) * 5 - (i % 2) * 2 }, { acc: true, a: 0.85 });
  }
  for (let s = 0; s < 2; s++) {
    for (let i = 0; i < 6; i++) {
      const u = ((t * 0.5 + i / 6 + s * 0.5) % 1);
      g.dot({ x: 34 + s * 20 + Math.sin(u * 7 + s) * 3, y: 52 - u * 30 }, { a: edgeFade(u) * 0.5 });
    }
  }
};

const egg: PoseFn = (g, ph) => {
  const h = Math.abs(Math.sin(ph));
  const squash = Math.max(0, 1 - h * 5);
  const sx = 1 + 0.16 * squash;
  const sy = 1 - 0.16 * squash;
  const base = 88 - h * 20;
  const cy = base - 22 * sy;
  const n = 34;
  for (let i = 0; i < n; i++) {
    const th = (i / n) * Math.PI * 2;
    const narrow = 1 - 0.16 * Math.max(0, -Math.sin(th));
    g.dot({ x: 50 + Math.cos(th) * 17 * sx * narrow, y: cy + Math.sin(th) * 22 * sy });
  }
  g.ring({ x: 50, y: cy + 3 }, 6.5, { acc: true, n: 14, sx, sy });
  g.ring({ x: 50, y: cy + 3 }, 2.5, { acc: true, n: 6 });
  const w = 14 * (1 - h * 0.6);
  for (let i = 0; i <= 8; i++) g.dot({ x: 50 - w + (2 * w * i) / 8, y: 92 }, { a: 0.35 });
};

const water: PoseFn = (g, ph, t) => {
  const f = (ph / (Math.PI * 2)) % 1;
  const y = 20 + Math.min(1, f * 1.6) * 52;
  const vis = f < 0.62 ? 1 : 0;
  const n = 18;
  for (let i = 0; i < n; i++) {
    const th = (i / n) * Math.PI * 2;
    const r = 7 * (1 - 0.55 * Math.max(0, -Math.sin(th)));
    g.dot({ x: 50 + Math.cos(th) * r, y: y + Math.sin(th) * 9 - (Math.sin(th) < -0.9 ? 4 : 0) }, { acc: true, a: vis });
  }
  for (let k = 0; k < 2; k++) {
    const u = Math.max(0, f - 0.6 - k * 0.12) * 3;
    g.ring({ x: 50, y: 82 }, 4 + u * 30, { n: 22, sy: 0.25, a: u > 0 && u < 1 ? 1 - u : 0, acc: k === 0 });
  }
  void t;
};

const calm: PoseFn = (g, ph) => {
  const breathe = (1 - Math.cos(ph)) / 2;
  const hip = { x: 50, y: 70 };
  const sh = g.body({ x: 50, y: 70 - breathe * 1.2 }, 0);
  g.line({ x: 30, y: 78 }, { x: 50, y: 72 }, { len: 21 });
  g.line({ x: 70, y: 78 }, { x: 50, y: 72 }, { len: 21 });
  g.line({ x: 30, y: 78 }, { x: 62, y: 80 }, { len: 32 });
  g.ik(sh, { x: 38, y: 74 }, 13, 12);
  g.ik(sh, { x: 62, y: 74 }, 13, 12);
  g.ring({ x: 50, y: 48 }, 30 + breathe * 10, { acc: true, n: 30, a: 0.35 + 0.5 * (1 - breathe) });
  void hip;
};

const KIND: Record<string, { fn: PoseFn; rate: number }> = {
  steps: { fn: walk, rate: 1.1 },
  run: { fn: run, rate: 1.9 },
  swim: { fn: swim, rate: 0.7 },
  ride: { fn: ride, rate: 1.2 },
  workouts: { fn: lift, rate: 0.55 },
  cooking: { fn: cook, rate: 0.5 },
  protein: { fn: egg, rate: 0.9 },
  water: { fn: water, rate: 0.6 },
};

type Dot = { x: number; y: number; vx: number; vy: number };

export class DotFigure {
  private ctx: CanvasRenderingContext2D;
  private dots: Dot[] = [];
  private ph = 0;
  private t = 0;
  private speed = 1;
  private w = 1;
  private h = 1;
  private dpr = 1;
  private ink = "#161616";
  private acc = "#e63946";
  private p = { x: 0, y: 0, inside: false };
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
    const move = (e: PointerEvent) => {
      const l = local(e);
      this.p = { ...l, inside: true };
    };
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
    if (still) this.drawStill();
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

  private targets(): Target[] {
    const g = new Pose();
    (KIND[this.kind]?.fn ?? calm)(g, this.ph, this.t);
    const s = Math.min(this.w, this.h) / 100;
    const ox = (this.w - 100 * s) / 2;
    const oy = (this.h - 100 * s) / 2;
    return g.t.map((d) => ({ ...d, x: ox + d.x * s, y: oy + d.y * s }));
  }

  private burst(at: { x: number; y: number }) {
    const s = Math.min(this.w, this.h) / 100;
    for (const d of this.dots) {
      const dx = d.x - at.x;
      const dy = d.y - at.y;
      const dist = Math.hypot(dx, dy) || 1;
      const k = Math.max(0, 1 - dist / (70 * s)) * 9 * s + 1.5 * s;
      d.vx += (dx / dist) * k;
      d.vy += (dy / dist) * k;
    }
  }

  frame(dt: number) {
    const want = this.p.inside ? 2.1 : 1;
    this.speed += (want - this.speed) * Math.min(1, dt * 4);
    const rate = KIND[this.kind]?.rate ?? 0.25;
    this.ph += dt * rate * Math.PI * 2 * this.speed;
    this.t += dt * this.speed;
    const T = this.targets();
    const s = Math.min(this.w, this.h) / 100;
    if (this.dots.length !== T.length) {
      // First frame (or a new count): gather in from a loose scatter.
      this.dots = T.map((d) => ({ x: d.x + (Math.random() - 0.5) * 60 * s, y: d.y + (Math.random() - 0.5) * 60 * s, vx: 0, vy: 0 }));
    }
    const f = Math.min(2, dt * 60);
    const R = 20 * s;
    for (let i = 0; i < T.length; i++) {
      const d = this.dots[i];
      const tg = T[i];
      d.vx += (tg.x - d.x) * 0.24 * f;
      d.vy += (tg.y - d.y) * 0.24 * f;
      if (this.p.inside) {
        const dx = d.x - this.p.x;
        const dy = d.y - this.p.y;
        const dist = Math.hypot(dx, dy);
        if (dist < R && dist > 0.01) {
          const k = (1 - dist / R) * 3.4 * s;
          d.vx += (dx / dist) * k;
          d.vy += (dy / dist) * k;
        }
      }
      const damp = Math.pow(0.62, f);
      d.vx *= damp;
      d.vy *= damp;
      d.x += d.vx * f;
      d.y += d.vy * f;
    }
    this.draw(T, s);
  }

  private draw(T: Target[], s: number) {
    const { ctx } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    const r = Math.max(1, 1.3 * s);
    for (const pass of [false, true]) {
      ctx.fillStyle = pass ? this.acc : this.ink;
      for (let i = 0; i < T.length; i++) {
        const tg = T[i];
        if (tg.acc !== pass || tg.a <= 0.02) continue;
        const d = this.dots[i];
        ctx.globalAlpha = tg.a;
        ctx.beginPath();
        ctx.arc(d.x, d.y, tg.acc ? r * 1.15 : r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawStill() {
    this.ph = 0.9;
    this.t = 0.3;
    const T = this.targets();
    this.dots = T.map((d) => ({ x: d.x, y: d.y, vx: 0, vy: 0 }));
    this.draw(T, Math.min(this.w, this.h) / 100);
  }

  destroy() {
    this.off.forEach((f) => f());
    this.off = [];
  }
}

// One loop for every figure on screen.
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
      /* one figure failing must not stop the others */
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
