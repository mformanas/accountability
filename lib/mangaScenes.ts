/**
 * Living habit scenes for the manga theme. Each habit is drawn as its own action scene on a canvas, driven by
 * its number: running is speed lines and a dashing streak, steps a field of dots rippling under footfalls,
 * swimming layered waves, biking a spinning wheel, workouts impact strikes, anything else focus lines.
 * The habit's number is drawn as halftone dots that fly in, dodge the pointer, scatter on a tap and reassemble.
 *
 * One animation loop drives every scene on the page and only scenes on screen. People who ask for less motion
 * get one still frame with the number settled, and no listeners. All of it is decoration: the real number stays
 * in the page for screen readers (the canvas is aria-hidden). Original artwork only; no characters or symbols
 * from any series.
 */

type Dot = { x: number; y: number; tx: number; ty: number; vx: number; vy: number };
type Pointer = { x: number; y: number; vx: number; vy: number; inside: boolean; down: boolean; moved: number };
type Burst = { x: number; y: number; t0: number; big: number; cracks?: number[][] };
type Bit = { x: number; y: number; vx: number; vy: number; life: number };
type Line = { x: number; y: number; len: number; spd: number; w: number; hot: boolean };

const TAU = Math.PI * 2;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

export type SceneOptions = {
  /** The element whose text is drawn as dots (kept in the page, made invisible by CSS). */
  textEl: HTMLElement;
  /** The element pointer events are read from (a card or the hero panel). */
  hitEl: HTMLElement;
  kind: string;
  /** 0 to 1: how much there is, which sets how busy the scene is. */
  intensity: () => number;
  /** Bigger dots and reach for the large panel at the top of a habit's page. */
  hero?: boolean;
  /** Drawn straight onto the page, like ink on paper, with no dark panel behind it. */
  open?: boolean;
  still: boolean;
  /** Dec 31 (his call): "The rays should come out only when I'm hovering." Focus lines only while a mouse is over it. */
  raysOnHover?: boolean;
};

export class HabitSceneRunner {
  private ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  private dpr = 1;
  private t = 0;
  private dots: Dot[] = [];
  private grid: number;
  private reach: number;
  private p: Pointer = { x: -999, y: -999, vx: 0, vy: 0, inside: false, down: false, moved: 0 };
  private boost = 0;
  private shownBoost = -1;
  /** An ink illustration already draws this habit (comic theme), so the canvas skips its own wheel. */
  private artBehind = false;
  private shake = 0;
  private hc = "#1a5fb4";
  private glowA = 0.28;
  private plain = false;
  /** The number as lettering, for the settled state: dots melt into solid, readable lettering at rest. */
  private label: { shown: string; x: number; y: number; font: string; ls: string } | null = null;
  private solid = 0;
  private ink = [255, 255, 255];
  private bursts: Burst[] = [];
  private bits: Bit[] = [];
  private lines: Line[] = [];
  private wakes: Burst[] = [];
  private nextAuto = 0;
  private stride = 0;
  private angle = 0;
  private omega = 0;
  private focusSeed = 0;
  private hover = false;
  private text = "";
  visible = true;
  private cleanup: (() => void)[] = [];

  constructor(private canvas: HTMLCanvasElement, private o: SceneOptions) {
    this.ctx = canvas.getContext("2d")!;
    this.grid = o.hero ? 4 : 3;
    this.reach = o.hero ? 80 : 46;
    this.resize();
    if (o.still) return;

    const local = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return [((e.clientX - r.left) * this.w) / (r.width || 1), ((e.clientY - r.top) * this.h) / (r.height || 1)];
    };
    const move = (e: PointerEvent) => {
      const [x, y] = local(e);
      if (this.p.inside) {
        this.p.vx = x - this.p.x;
        this.p.vy = y - this.p.y;
        this.p.moved += Math.hypot(this.p.vx, this.p.vy);
      }
      this.p.x = x;
      this.p.y = y;
      this.p.inside = true;
      if (e.pointerType === "mouse") this.hover = true;
      if (o.kind === "swim" && this.p.moved > 14) {
        this.p.moved = 0;
        this.wakes.push({ x, y, t0: this.t, big: Math.min(1.4, 0.4 + Math.hypot(this.p.vx, this.p.vy) / 14) });
      }
      if (o.kind === "ride" && (this.p.down || e.pointerType === "mouse")) this.omega += this.p.vx * (this.p.down ? 0.05 : 0.012);
    };
    const leave = () => {
      this.hover = false;
      this.p.inside = false;
      this.p.down = false;
    };
    const down = (e: PointerEvent) => {
      const [x, y] = local(e);
      this.p.down = true;
      this.p.x = x;
      this.p.y = y;
      this.tap(x, y);
    };
    const up = () => (this.p.down = false);
    o.hitEl.addEventListener("pointermove", move);
    o.hitEl.addEventListener("pointerleave", leave);
    o.hitEl.addEventListener("pointerdown", down);
    o.hitEl.addEventListener("pointerup", up);
    this.cleanup.push(() => {
      o.hitEl.removeEventListener("pointermove", move);
      o.hitEl.removeEventListener("pointerleave", leave);
      o.hitEl.removeEventListener("pointerdown", down);
      o.hitEl.removeEventListener("pointerup", up);
    });
  }

  destroy() {
    this.cleanup.forEach((f) => f());
  }

  /** Size the canvas to its box and lay the number out again. */
  resize() {
    // Layout size, not the on-screen box: a card that is mid-animation (scaled) would report the wrong size.
    this.dpr = Math.min(this.o.open ? 1.5 : 2, window.devicePixelRatio || 1);
    this.w = Math.max(1, this.canvas.clientWidth);
    this.h = Math.max(1, this.canvas.clientHeight);
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    const cs = getComputedStyle(this.canvas);
    this.hc = cs.getPropertyValue("--hc").trim() || "#1a5fb4";
    this.glowA = parseFloat(cs.getPropertyValue("--scene-glow")) || 0.28;
    // Where an ink illustration already shows the habit (Home's strips), draw only the number and the sparks.
    this.plain = cs.getPropertyValue("--scene-plain").trim() === "1";
    this.artBehind = cs.getPropertyValue("--scene-art").trim() === "1";
    // Lines are white on a dark panel, and the page's ink when drawn straight onto the page.
    const inkHex = this.o.open ? cs.getPropertyValue("--m-ink").trim() : "#ffffff";
    const im = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(inkHex);
    this.ink = im ? [parseInt(im[1], 16), parseInt(im[2], 16), parseInt(im[3], 16)] : [255, 255, 255];
    this.text = "";
    this.layoutText(true);
    this.lines = [];
    if (this.o.still) {
      for (const d of this.dots) {
        d.x = d.tx;
        d.y = d.ty;
      }
      this.frame(0);
    }
  }

  /** Read the number from the page and turn its glyphs into dot targets. New dots fly in; a changed number morphs. */
  layoutText(entrance = false, force = false) {
    const el = this.o.textEl;
    const text = (el.textContent ?? "").trim();
    if (text === this.text && !entrance && !force) return;
    this.text = text;
    const cs = getComputedStyle(el);
    const cr = this.canvas.getBoundingClientRect();
    const er = el.getBoundingClientRect();
    const off = document.createElement("canvas");
    off.width = Math.ceil(this.w);
    off.height = Math.ceil(this.h);
    const c = off.getContext("2d", { willReadFrequently: true })!;
    c.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    if ("letterSpacing" in c) (c as unknown as { letterSpacing: string }).letterSpacing = cs.letterSpacing === "normal" ? "0px" : cs.letterSpacing;
    c.textBaseline = "alphabetic";
    c.fillStyle = "#000";
    const shown = cs.textTransform === "uppercase" ? text.toUpperCase() : text;
    // Center the glyphs' ink on the first line of the text's box, whatever the font's own metrics say.
    const m = c.measureText(shown);
    const lh = parseFloat(cs.lineHeight) || el.clientHeight;
    // Undo any scale the card is under right now, so the number lands where it sits once the card settles.
    const sx = cr.width ? this.w / cr.width : 1;
    const sy = cr.height ? this.h / cr.height : 1;
    const x = (er.left - cr.left) * sx;
    const y = (er.top - cr.top) * sy + lh / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    c.fillText(shown, x, y);
    this.label = { shown, x, y, font: c.font, ls: cs.letterSpacing === "normal" ? "0px" : cs.letterSpacing };
    const img = c.getImageData(0, 0, off.width, off.height).data;
    let g = this.grid;
    let targets: [number, number][] = [];
    for (;;) {
      targets = [];
      for (let yy = 0; yy < off.height; yy += g)
        for (let xx = 0; xx < off.width; xx += g) if (img[(yy * off.width + xx) * 4 + 3] > 120) targets.push([xx, yy]);
      if (targets.length <= 1400 || g > 8) break;
      g += 1;
    }
    this.grid = g;
    const old = this.dots;
    const next: Dot[] = targets.map(([tx, ty], i) => {
      const prev = old[i];
      if (prev && !entrance) return { ...prev, tx, ty };
      // Fly in from the left like a dash, a little spread out.
      return { x: entrance ? rand(-this.w * 0.6, -10) : rand(0, this.w), y: ty + rand(-18, 18), tx, ty, vx: entrance ? rand(10, 26) : 0, vy: 0 };
    });
    this.dots = next;
  }

  /** Lay the number out again where it now sits (after the card's entrance animation has settled). */
  relayout() {
    this.layoutText(false, true);
    if (this.o.still) {
      for (const d of this.dots) {
        d.x = d.tx;
        d.y = d.ty;
      }
      this.frame(0);
    }
  }

  /** A tap: the number scatters and comes back, and the scene does its own big move. */
  tap(x: number, y: number) {
    for (const d of this.dots) {
      const dx = d.x - x;
      const dy = d.y - y;
      const dist = Math.hypot(dx, dy) || 1;
      const f = rand(6, this.o.hero ? 22 : 14) * Math.min(1.6, 60 / dist + 0.4);
      d.vx += (dx / dist) * f;
      d.vy += (dy / dist) * f - rand(0, 3);
    }
    // Dec 30 (his call): each tap rushes the lines faster; taps in a row stack a little, then it eases back.
    this.boost = Math.min(2.5, this.boost + 1);
    this.shake = this.o.kind === "run" || this.o.kind === "ride" ? 0.3 : 1;
    const k = this.o.kind;
    if (k === "workouts") this.bursts.push(this.strike(x, y, 1.6));
    else this.bursts.push({ x, y, t0: this.t, big: 1.3 });
    if (k === "steps") this.wakes.push({ x, y, t0: this.t, big: 2.6 });
    if (k === "swim") {
      this.wakes.push({ x, y, t0: this.t, big: 2.2 });
      for (let i = 0; i < 26; i++) this.bits.push({ x, y, vx: rand(-4, 4), vy: rand(-9, -3), life: 1 });
    }
    if (k === "ride") {
      this.omega += 9;
      for (let i = 0; i < 24; i++) {
        const a = rand(0, TAU);
        this.bits.push({ x, y, vx: Math.cos(a) * rand(3, 9), vy: Math.sin(a) * rand(3, 9), life: 1 });
      }
    }
  }

  private strike(x: number, y: number, big: number): Burst {
    const cracks: number[][] = [];
    for (let i = 0; i < 5; i++) {
      const pts: number[] = [x, y];
      let a = rand(0, TAU);
      let px = x;
      let py = y;
      const n = 4 + Math.floor(rand(0, 3));
      for (let j = 0; j < n; j++) {
        a += rand(-0.6, 0.6);
        const l = rand(8, 18) * big;
        px += Math.cos(a) * l;
        py += Math.sin(a) * l;
        pts.push(px, py);
      }
      cracks.push(pts);
    }
    return { x, y, t0: this.t, big, cracks };
  }

  /** Advance by dt seconds and draw. */
  frame(dt: number) {
    const f = Math.min(2.5, dt * 60);
    this.t += dt;
    this.boost *= Math.pow(0.94, f);
    // Share the tap's speed-up with the ink drawing (the ninja's stride, its streaks), in tenths.
    const b = Math.round(this.boost * 10) / 10;
    if (b !== this.shownBoost) {
      this.shownBoost = b;
      this.o.hitEl.style.setProperty("--boost", String(b));
    }
    this.shake *= Math.pow(0.86, f);
    this.p.vx *= Math.pow(0.8, f);
    this.p.vy *= Math.pow(0.8, f);
    if (this.o.textEl.isConnected) this.layoutText();

    const { ctx, w, h } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // The arena: a dark panel tinted with the habit's color.
    if (this.o.open) {
      ctx.clearRect(0, 0, w, h);
      // A soft glow of the habit's color, no panel.
      const glow = ctx.createRadialGradient(w * 0.62, h * 0.45, 0, w * 0.62, h * 0.45, Math.max(w, h) * 0.6);
      glow.addColorStop(0, this.mix(this.glowA));
      glow.addColorStop(1, this.mix(0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
    } else {
      const bg = ctx.createRadialGradient(w * 0.7, h * 0.4, 0, w * 0.7, h * 0.4, Math.max(w, h));
      bg.addColorStop(0, this.mix(0.38));
      bg.addColorStop(1, "#0f0f16");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
    }
    if (this.shake > 0.02) ctx.translate(rand(-1, 1) * this.shake * 5, rand(-1, 1) * this.shake * 5);

    const I = Math.max(0, Math.min(1, this.o.intensity()));
    if (!this.plain) switch (this.o.kind) {
      case "run":
        this.drawRun(I, f);
        break;
      case "steps":
        this.drawSteps(I);
        break;
      case "swim":
        this.drawSwim(I, f);
        break;
      case "ride":
        this.drawRide(I, dt, f);
        break;
      case "workouts":
        this.drawStrikes(I);
        break;
      // Dec 30 (his call): no rays behind weight, water and cooking; their drawings carry the motion.
      case "weight":
      case "water":
      case "cooking":
        break;
      default:
        this.drawFocus(I);
    }
    this.drawBursts();
    this.drawBits(f);
    // A soft shade under the words so they stay easy to read.
    if (!this.o.open) {
      const shade = ctx.createLinearGradient(0, h * 0.45, 0, h);
      shade.addColorStop(0, "rgba(15,15,22,0)");
      shade.addColorStop(1, "rgba(15,15,22,0.72)");
      ctx.fillStyle = shade;
      ctx.fillRect(-10, h * 0.45, w + 20, h * 0.6);
    }
    this.drawNumber(f);
  }

  private line(a: number) {
    return `rgba(${this.ink[0]},${this.ink[1]},${this.ink[2]},${Math.max(0, Math.min(1, a))})`;
  }

  private mix(a: number) {
    // The habit's color at some strength, as rgba, from a #rrggbb value.
    const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(this.hc);
    if (!m) return `rgba(26,95,180,${a})`;
    return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${a})`;
  }

  private drawNumber(f: number) {
    const { ctx, p } = this;
    const R = this.reach;
    const s = this.grid * 0.86;
    ctx.fillStyle = this.mix(0.95);
    const pts = this.dots;
    // Only the number itself reacts: the pointer has to be over the digits (their box plus a little room),
    // not anywhere on the strip. There, hovering or touching scatters the dots.
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const d of pts) { if (d.tx < x0) x0 = d.tx; if (d.tx > x1) x1 = d.tx; if (d.ty < y0) y0 = d.ty; if (d.ty > y1) y1 = d.ty; }
    const padN = this.grid * 2.5;
    const onNum = p.inside && pts.length > 0 && p.x > x0 - padN && p.x < x1 + s + padN && p.y > y0 - padN && p.y < y1 + s + padN;
    for (const d of pts) {
      if (!this.o.still) {
        d.vx += (d.tx - d.x) * 0.055 * f;
        d.vy += (d.ty - d.y) * 0.055 * f;
        if (onNum) {
          const dx = d.x - p.x;
          const dy = d.y - p.y;
          const dist = Math.hypot(dx, dy);
          if (dist < R && dist > 0.01) {
            const k = (1 - dist / R) * (this.o.hero ? 5 : 3.2);
            d.vx += (dx / dist) * k + p.vx * 0.12 * (1 - dist / R);
            d.vy += (dy / dist) * k + p.vy * 0.12 * (1 - dist / R);
          }
        }
        const damp = Math.pow(0.8, f);
        d.vx *= damp;
        d.vy *= damp;
        d.x += d.vx * f;
        d.y += d.vy * f;
      }
    }
    // At rest the dots melt into solid lettering so the number reads at a glance; hovering or touching the
    // digits scatters them again. Settled = the dots are home and nothing is pushing them.
    let off = 0;
    for (const d of pts) off += Math.abs(d.x - d.tx) + Math.abs(d.y - d.ty);
    const settled = !onNum && pts.length > 0 && off / pts.length < 1.2;
    const goal = this.o.still || settled ? 1 : 0;
    this.solid += (goal - this.solid) * Math.min(1, (goal ? 0.12 : 0.45) * f);
    const dotA = 1 - this.solid;
    if (dotA > 0.02) {
      ctx.globalAlpha = dotA;
      for (const d of pts) ctx.fillRect(d.x + 2, d.y + 2, s, s);
      ctx.fillStyle = this.line(1);
      for (const d of pts) ctx.fillRect(d.x, d.y, s, s);
      ctx.globalAlpha = 1;
    }
    const L = this.label;
    if (L && this.solid > 0.02) {
      ctx.save();
      ctx.globalAlpha = this.solid;
      ctx.font = L.font;
      if ("letterSpacing" in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = L.ls;
      ctx.textBaseline = "alphabetic";
      ctx.lineJoin = "round";
      // Drop in the habit's color, a dark outline for contrast on any art, then the paper-white face.
      ctx.fillStyle = this.mix(1);
      ctx.fillText(L.shown, L.x + 3, L.y + 3);
      ctx.strokeStyle = "rgba(12,12,16,0.9)";
      ctx.lineWidth = Math.max(3, this.grid * 1.1);
      ctx.strokeText(L.shown, L.x, L.y);
      ctx.fillStyle = "#fbfbfd";
      ctx.fillText(L.shown, L.x, L.y);
      ctx.restore();
    }
  }

  private drawRun(I: number, f: number) {
    const { ctx, w, h, p } = this;
    const n = Math.round((this.o.hero ? 50 : 22) + 50 * I);
    while (this.lines.length < n)
      this.lines.push({ x: rand(0, w * 1.6), y: rand(4, h - 4), len: rand(20, 120), spd: rand(4, 12), w: rand(0.6, 2.6), hot: Math.random() < 0.25 });
    this.lines.length = n;
    const speed = (0.6 + I * 0.9) * (1 + this.boost * 4);
    for (const l of this.lines) {
      l.x -= l.spd * speed * f;
      if (l.x + l.len * (1 + this.boost * 2) < 0) {
        l.x = w + rand(0, w * 0.6);
        l.y = rand(4, h - 4);
      }
      let y = l.y;
      if (p.inside) {
        const dy = y - p.y;
        const ad = Math.abs(dy);
        if (ad < 46 && l.x < p.x + 60 && l.x + l.len > p.x - 120) y += Math.sign(dy || 1) * (46 - ad) * 0.7;
      }
      // Kept light (his Dec 30 call).
      ctx.strokeStyle = l.hot ? this.mix(0.35) : this.line(0.07 + l.w * 0.05);
      ctx.lineWidth = l.w;
      ctx.beginPath();
      ctx.moveTo(l.x, y);
      ctx.lineTo(l.x + l.len * (1 + this.boost * 2), y);
      ctx.stroke();
    }
    // The runner: a streak with a bobbing head, steered by the pointer.
    this.stride += f * (0.18 + I * 0.12) * (1 + this.boost);
    const hx = w * 0.7;
    const target = p.inside ? p.y : h * 0.42;
    const hy = target + Math.sin(this.stride) * 4;
    const tail = (90 + I * 80) * (1 + this.boost * 1.5);
    const g = ctx.createLinearGradient(hx - tail, hy, hx, hy);
    g.addColorStop(0, this.mix(0));
    g.addColorStop(1, this.mix(1));
    ctx.strokeStyle = g;
    ctx.lineCap = "round";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(hx - tail, hy);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = this.line(0.9);
    ctx.beginPath();
    ctx.moveTo(hx - tail * 0.7, hy);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.lineCap = "butt";
    ctx.fillStyle = this.line(1);
    ctx.shadowColor = this.hc;
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(hx, hy, 5 + this.boost * 4, 0, TAU);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  private drawSteps(I: number) {
    const { ctx, w, h, p } = this;
    const gap = this.o.hero ? 16 : 12;
    // Footfalls march across the field, left, right, left.
    if (!this.o.still && this.t > this.nextAuto) {
      this.nextAuto = this.t + (0.95 - 0.6 * I);
      this.stride = (this.stride + 1) % 1000;
      const x = ((this.stride * 34) % (w + 80)) - 40;
      this.wakes.push({ x, y: h * 0.55 + (this.stride % 2 ? -10 : 10), t0: this.t, big: 1 });
    }
    this.wakes = this.wakes.filter((r) => this.t - r.t0 < 2.2);
    for (let y = gap / 2; y < h; y += gap)
      for (let x = gap / 2; x < w; x += gap) {
        let r = 1.1;
        let ox = 0;
        let oy = 0;
        let hot = 0;
        for (const rp of this.wakes) {
          const age = this.t - rp.t0;
          const dx = x - rp.x;
          const dy = y - rp.y;
          const d = Math.hypot(dx, dy) || 1;
          const diff = d - age * 130;
          if (Math.abs(diff) < 16) {
            const push = rp.big * (1 - Math.abs(diff) / 16) * Math.exp(-age * 1.6);
            r += push * 2.2;
            ox += (dx / d) * push * 3;
            oy += (dy / d) * push * 3;
            hot += push;
          }
        }
        if (p.inside) {
          const d = Math.hypot(x - p.x, y - p.y);
          if (d < 64) {
            r += ((64 - d) / 64) * 3;
            hot += (64 - d) / 64;
          }
        }
        ctx.fillStyle = hot > 0.25 ? this.mix(Math.min(1, 0.5 + hot)) : this.line(0.28);
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, TAU);
        ctx.fill();
      }
  }

  private drawSwim(I: number, f: number) {
    // Dec 29 (his call): the lanes read as water, not strings. Filled wavy bands of the habit's blue with white
    // crest flecks; hover and taps send ripple rings across the water from that point.
    const { ctx, w, h } = this;
    const L = this.o.hero ? 7 : 5;
    const A = 3 + I * 6;
    const speed = 1.4 * (1 + this.boost * 2);
    this.wakes = this.wakes.filter((k) => this.t - k.t0 < 2.2);
    const lineY = (i: number, x: number) => {
      const base = h * (0.1 + (0.86 * i) / (L - 1));
      let y = base + A * Math.sin(x * 0.026 - this.t * speed * 1.6 + i * 0.9) * (0.65 + 0.35 * Math.sin(i + this.t * 0.4));
      for (const k of this.wakes) {
        const age = this.t - k.t0;
        const d = Math.hypot(x - k.x, (base - k.y) * 1.6);
        const front = age * 160;
        y += k.big * 6 * Math.exp(-((d - front) ** 2) / (2 * 26 * 26)) * Math.exp(-age * 1.6) * Math.sin((d - front) * 0.2);
      }
      return y;
    };
    const step = 8;
    // Bands of water between the lanes.
    for (let i = 0; i < L - 1; i++) {
      ctx.beginPath();
      for (let x = 0; x <= w + step; x += step) {
        const y = lineY(i, x);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let x = Math.ceil((w + step) / step) * step; x >= 0; x -= step) ctx.lineTo(x, lineY(i + 1, x));
      ctx.closePath();
      ctx.fillStyle = this.mix(i % 2 ? 0.26 : 0.14);
      ctx.fill();
    }
    // Crests: broken white flecks riding each lane, drifting with the current.
    ctx.lineCap = "round";
    for (let i = 0; i < L; i++) {
      ctx.setLineDash([22 + (i % 3) * 8, 26 + (i % 2) * 14]);
      ctx.lineDashOffset = -this.t * 40 * (1 + this.boost) - i * 17;
      ctx.lineWidth = i % 3 === 0 ? 3 : 2;
      ctx.strokeStyle = this.line(i % 2 ? 0.55 : 0.35);
      ctx.beginPath();
      for (let x = 0; x <= w + step; x += step) {
        const y = lineY(i, x) - 1.5;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
    // Ripple rings from the pointer and from taps.
    for (const k of this.wakes) {
      const age = this.t - k.t0;
      const fade = Math.max(0, 1 - age / 2.2);
      for (let j = 0; j < 3; j++) {
        const r = (age - j * 0.16) * (70 + k.big * 40);
        if (r <= 2) continue;
        ctx.lineWidth = (j === 0 ? 3 : 1.8) * fade + 0.4;
        ctx.strokeStyle = j === 1 ? this.mix(0.8 * fade) : this.line(0.85 * fade);
        ctx.beginPath();
        ctx.ellipse(k.x, k.y, r, r * 0.36, 0, 0, TAU);
        ctx.stroke();
      }
    }
    void f;
  }

  private drawRide(I: number, dt: number, f: number) {
    const { ctx, w, h } = this;
    const base = 1.2 + I * 5;
    this.omega += (base - this.omega) * 0.03 * f;
    this.angle += this.omega * dt;
    const cx = w * (this.o.hero ? 0.74 : 0.7);
    const cy = h * 0.5;
    const R = Math.min(h * 0.42, w * 0.3);
    // Road speed lines, faster with the wheel.
    const n = this.o.hero ? 30 : 16;
    while (this.lines.length < n) this.lines.push({ x: rand(0, w), y: rand(8, h - 8), len: rand(30, 110), spd: rand(3, 8), w: rand(0.6, 2), hot: Math.random() < 0.2 });
    // Dec 30 (his call): curvy, light road lines that rush back faster with each tap.
    for (const l of this.lines) {
      l.x -= l.spd * (this.omega * 0.25 + 0.6) * (1 + this.boost * 4) * f;
      const len = l.len * 1.6 * (1 + this.boost * 1.5);
      if (l.x + len < 0) {
        l.x = w + rand(0, 80);
        l.y = rand(8, h - 8);
      }
      ctx.strokeStyle = l.hot ? this.mix(0.32) : this.line(0.07 + l.w * 0.05);
      ctx.lineWidth = l.w;
      ctx.beginPath();
      const amp = 6 + l.w * 3;
      for (let k = 0; k <= 12; k++) {
        const x = l.x + (len * k) / 12;
        const y = l.y + amp * Math.sin(x * 0.03 + l.spd);
        if (k) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.stroke();
    }
    // The comic drawing already has the spinning wheel; keep only the road lines over it.
    if (this.artBehind) return;
    // Motion blur behind the spokes when it spins fast.
    const blur = Math.min(1, Math.abs(this.omega) / 14);
    ctx.lineWidth = R * 0.5;
    ctx.strokeStyle = this.mix(0.18 * blur);
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.55, 0, TAU);
    ctx.stroke();
    // Spokes.
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = this.line(0.75);
    for (let i = 0; i < 14; i++) {
      const a = this.angle + (i * TAU) / 14;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * R * 0.12, cy + Math.sin(a) * R * 0.12);
      ctx.lineTo(cx + Math.cos(a + 0.3) * R * 0.9, cy + Math.sin(a + 0.3) * R * 0.9);
      ctx.stroke();
    }
    // Rim and tread.
    ctx.lineWidth = 5;
    ctx.strokeStyle = this.line(1);
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.stroke();
    ctx.lineWidth = 6;
    ctx.strokeStyle = this.hc;
    for (let i = 0; i < 18; i++) {
      const a = this.angle * 1 + (i * TAU) / 18;
      ctx.beginPath();
      ctx.arc(cx, cy, R + 6, a, a + 0.18);
      ctx.stroke();
    }
    ctx.fillStyle = this.hc;
    ctx.beginPath();
    ctx.arc(cx, cy, 6, 0, TAU);
    ctx.fill();
  }

  private drawStrikes(I: number) {
    const { w, h, p } = this;
    if (!this.o.still && this.t > this.nextAuto) {
      this.nextAuto = this.t + (1.7 - 1.1 * I);
      this.bursts.push(this.strike(rand(w * 0.45, w * 0.92), rand(h * 0.15, h * 0.6), rand(0.7, 1.1)));
    }
    if (this.o.still) this.bursts = [this.strike(w * 0.72, h * 0.38, 1)];
    // Focus lines close in on the pointer, like a panel zooming in for the hit.
    if (p.inside) this.focusLines(p.x, p.y, 34, 0.55);
    void I;
  }

  private drawFocus(I: number) {
    // Touch screens never set hover, so a tap doesn't leave the rays on.
    if (this.o.raysOnHover && !this.hover) return;
    const { w, h, p } = this;
    const cx = p.inside ? w * 0.65 + (p.x - w * 0.65) * 0.5 : w * 0.7;
    const cy = p.inside ? h * 0.42 + (p.y - h * 0.42) * 0.5 : h * 0.42;
    const breathe = Math.sin(this.t * (this.o.kind === "meditation" ? 1.2 : 3)) * 6;
    this.focusLines(cx, cy, h * 0.26 + breathe - this.boost * 20, 0.25 + I * 0.35);
  }

  private focusLines(cx: number, cy: number, inner: number, alpha: number) {
    const { ctx, w, h } = this;
    if (!this.o.still && Math.random() < 0.35) this.focusSeed = Math.random() * 1000;
    const n = this.o.hero ? 90 : 56;
    const far = Math.hypot(w, h);
    let s = this.focusSeed;
    const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + r() * 0.05;
      const r0 = inner + r() * 26;
      const wd = 0.4 + r() * 2.2;
      ctx.strokeStyle = i % 5 === 0 ? this.mix(alpha + 0.3) : this.line(alpha);
      ctx.lineWidth = wd;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * far, cy + Math.sin(a) * far);
      ctx.stroke();
    }
  }

  private drawBursts() {
    const { ctx } = this;
    this.bursts = this.bursts.filter((b) => this.t - b.t0 < 1.3);
    for (const b of this.bursts) {
      const age = this.o.still ? 0.12 : this.t - b.t0;
      const a = Math.max(0, 1 - age / 0.55);
      if (a > 0) {
        const r0 = age * 260 * b.big;
        ctx.lineWidth = 2;
        for (let i = 0; i < 16; i++) {
          const ang = (i / 16) * TAU + b.t0;
          ctx.strokeStyle = i % 2 ? this.mix(a) : this.line(a);
          ctx.beginPath();
          ctx.moveTo(b.x + Math.cos(ang) * r0, b.y + Math.sin(ang) * r0);
          ctx.lineTo(b.x + Math.cos(ang) * (r0 + 26 * b.big * a), b.y + Math.sin(ang) * (r0 + 26 * b.big * a));
          ctx.stroke();
        }
        ctx.strokeStyle = `rgba(255,220,80,${a})`;
        ctx.lineWidth = 3 * a;
        ctx.beginPath();
        ctx.arc(b.x, b.y, Math.max(0, r0 * 0.7), 0, TAU);
        ctx.stroke();
      }
      if (b.cracks) {
        const ca = Math.max(0, 1 - age / 1.3);
        ctx.strokeStyle = this.line(ca);
        ctx.lineWidth = 1.6;
        for (const c of b.cracks) {
          ctx.beginPath();
          ctx.moveTo(c[0], c[1]);
          const reach = Math.min(1, age / 0.12);
          const m = Math.max(2, Math.floor((c.length / 2) * reach)) * 2;
          for (let j = 2; j < m; j += 2) ctx.lineTo(c[j], c[j + 1]);
          ctx.stroke();
        }
        if (age < 0.2) {
          ctx.fillStyle = this.line(1 - age / 0.2);
          ctx.beginPath();
          ctx.arc(b.x, b.y, 14 * b.big * (1 - age / 0.2), 0, TAU);
          ctx.fill();
        }
      }
    }
  }

  private drawBits(f: number) {
    const { ctx } = this;
    this.bits = this.bits.filter((b) => b.life > 0);
    for (const b of this.bits) {
      b.vy += 0.35 * f;
      b.x += b.vx * f;
      b.y += b.vy * f;
      b.life -= 0.025 * f;
      ctx.fillStyle = this.mix(Math.max(0, b.life));
      ctx.beginPath();
      ctx.arc(b.x, b.y, 2.4, 0, TAU);
      ctx.fill();
    }
  }
}

/** One shared loop for every scene on screen. */
const running = new Set<HabitSceneRunner>();
let raf = 0;
let last = 0;
let frames = 0;
let lastError = "";
/** With ?scenedebug=1 in the address, a small line shows the loop's state (for checking the preview). */
const debugLine = () => {
  if (!location.search.includes("scenedebug=1")) return;
  let el = document.getElementById("scene-debug");
  if (!el) {
    el = document.createElement("p");
    el.id = "scene-debug";
    el.setAttribute("role", "status");
    el.style.cssText = "position:fixed;left:0;bottom:0;z-index:9999;background:#000;color:#fff;font:12px monospace;margin:0;padding:4px";
    document.body.appendChild(el);
  }
  let vis = 0;
  running.forEach((s) => (vis += s.visible ? 1 : 0));
  el.textContent = `scene frames ${frames}, scenes ${running.size}, visible ${vis}, error ${lastError || "none"}`;
};
const loop = (now: number) => {
  frames++;
  if (frames % 20 === 0) debugLine();
  const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
  last = now;
  let any = false;
  running.forEach((s) => {
    if (!s.visible) return;
    any = true;
    try {
      s.frame(dt);
    } catch (err) {
      // One broken scene must not stop the others.
      lastError = String(err);
      running.delete(s);
    }
  });
  raf = any || running.size ? requestAnimationFrame(loop) : 0;
  if (!raf) last = 0;
};
export const startScene = (s: HabitSceneRunner) => {
  running.add(s);
  if (!raf) raf = requestAnimationFrame(loop);
};
export const stopScene = (s: HabitSceneRunner) => {
  running.delete(s);
  if (!running.size && raf) {
    cancelAnimationFrame(raf);
    raf = 0;
    last = 0;
  }
};

/** How busy a scene is, from its number: more miles, steps or workouts make more action (on a log scale). */
export const intensityFrom = (kind: string, text: string) => {
  const v = Number((text.match(/[\d,.]+/)?.[0] ?? "0").replace(/,/g, "")) || 0;
  const full: Record<string, number> = { run: 60, ride: 150, swim: 8000, steps: 300000, workouts: 30 };
  const top = full[kind] ?? 60;
  return Math.max(0, Math.min(1, Math.log1p(v) / Math.log1p(top)));
};
