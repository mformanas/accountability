"use client";

import { KeyboardEvent, PointerEvent, ReactNode, useEffect, useRef, useState } from "react";
import type { Colors, Fit, Motion } from "@/lib/skeleton/rig";
import { musclesFor } from "@/lib/muscles";
import { BASE_PATH } from "@/lib/paths";
import type { Figure3D, PropColors } from "@/lib/skeleton/anatomy3d";

type Engine = { rig: typeof import("@/lib/skeleton/rig"); motions: Record<string, Motion> };

// The drawing code and the moves load only when a figure is first shown.
let engine: Promise<Engine> | null = null;
const loadEngine = () =>
  (engine ??= Promise.all([import("@/lib/skeleton/rig"), import("@/lib/skeleton/motions")]).then(([rig, m]) => ({
    rig,
    motions: m.MOTIONS,
  })));

// The anatomical model and three.js load in parallel with the moves; until both are in, nothing is drawn.
let anatomy: Promise<typeof import("@/lib/skeleton/anatomy3d")> | null = null;
const FIGURE_URL = `${BASE_PATH}/anatomy/figure.bin`;
const loadAnatomy = () =>
  (anatomy ??= import("@/lib/skeleton/anatomy3d").then(async (a) => {
    await a.loadFigure(FIGURE_URL);
    return a;
  }).catch((e) => {
    anatomy = null;
    throw e;
  }));

const PITCH = 16;
const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const propColors = (c: Colors): PropColors => ({
  db: c.db,
  band: c.band,
  frame: c.mat,
  cable: c.outline,
  floor: c.floor,
  mat: c.mat,
});

function readColors(el: HTMLElement): Colors {
  const css = getComputedStyle(el);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    skin: "#f3dccb",
    body: "#d8bdb1",
    muscle: "#efdcd3",
    seam: "rgba(45, 36, 64, 0.55)",
    outline: "#2d2440",
    db: v("--accent", "#6c3fd1"),
    band: v("--pink", "#d6336c"),
    floor: v("--border", "#eadff2"),
    mat: v("--accent-soft", "#efe8ff"),
  };
}

type Props = {
  exerciseId: string;
  name: string;
  /** Shown instead when there is no animation for this exercise. */
  fallback?: ReactNode;
};

/** A turnable 3D muscled figure that loops through one exercise. Worked muscles warm up as they work. */
export function ExerciseFigure({ exerciseId, name, fallback }: Props) {
  const box = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [eng, setEng] = useState<Engine | null>(null);
  const [failed, setFailed] = useState(false);
  // "gl" draws the anatomical model; "2d" is the flat drawing, used when WebGL or the model can't load.
  const [mode, setMode] = useState<"gl" | "2d">("gl");
  const [credit, setCredit] = useState(false);
  // Why the model couldn't be drawn; shown only with ?figdebug in the address, for troubleshooting.
  const [glError, setGlError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(() => !prefersReducedMotion());
  // View and time live in refs so dragging and playback don't re-render React every frame.
  const view = useRef({ yaw: 0, pitch: PITCH });
  const time = useRef(0);
  const redraw = useRef<() => void>(() => {});

  useEffect(() => {
    let live = true;
    loadAnatomy().catch(() => {});
    loadEngine().then(
      (e) => live && setEng(e),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);

  const motion = eng?.motions[exerciseId];
  const work = musclesFor(exerciseId);

  // The anatomical model, drawn with WebGL.
  useEffect(() => {
    if (!eng || !motion || mode !== "gl" || !canvas.current || !box.current) return;
    const cv = canvas.current;
    const el = box.current;
    let live = true;
    let fig: Figure3D | null = null;
    let ro: ResizeObserver | null = null;
    const scheme = window.matchMedia?.("(prefers-color-scheme: dark)");
    const recolor = () => {
      fig?.setColors(propColors(readColors(el)));
      redraw.current();
    };
    const fit: Fit = eng.rig.fitMotion(motion);
    const heat = eng.rig.heatTrack(motion);
    view.current = { yaw: motion.view, pitch: PITCH };
    time.current = eng.rig.stillTime(motion);
    loadAnatomy()
      .then((a) =>
        a.createFigure3D(cv, FIGURE_URL, motion, fit, work, a.twistFor(exerciseId), propColors(readColors(el))),
      )
      .then(
        (f) => {
          if (!live) return f.dispose();
          fig = f;
          setCredit(true);
          let w = 0;
          let h = 0;
          const paint = () => {
            if (w && h) f.render(time.current, view.current, heat(time.current));
          };
          redraw.current = paint;
          const resize = () => {
            const r = cv.getBoundingClientRect();
            w = r.width;
            h = r.height;
            f.resize(w, h, Math.min(window.devicePixelRatio || 1, 2));
            paint();
          };
          ro = new ResizeObserver(resize);
          ro.observe(cv);
          resize();
          scheme?.addEventListener?.("change", recolor);
        },
        (e: unknown) => {
          if (!live) return;
          setGlError(e instanceof Error ? e.message : String(e));
          setMode("2d");
        },
      );
    return () => {
      live = false;
      ro?.disconnect();
      scheme?.removeEventListener?.("change", recolor);
      redraw.current = () => {};
      fig?.dispose();
    };
  }, [eng, motion, work, mode, exerciseId]);

  // The flat drawing.
  useEffect(() => {
    if (!eng || !motion || mode !== "2d" || !canvas.current || !box.current) return;
    const cv = canvas.current;
    const el = box.current;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const fit: Fit = eng.rig.fitMotion(motion);
    const heat = eng.rig.heatTrack(motion);
    view.current = { yaw: motion.view, pitch: PITCH };
    time.current = eng.rig.stillTime(motion);
    let colors = readColors(el);
    let w = 0;
    let h = 0;

    const paint = () => {
      if (!w || !h) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      eng.rig.draw(ctx, w, h, motion, time.current, view.current, fit, colors, work, heat(time.current));
    };
    redraw.current = paint;

    const resize = () => {
      const r = cv.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width;
      h = r.height;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      paint();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(cv);
    resize();

    const scheme = window.matchMedia?.("(prefers-color-scheme: dark)");
    const recolor = () => {
      colors = readColors(el);
      paint();
    };
    scheme?.addEventListener?.("change", recolor);
    return () => {
      ro.disconnect();
      scheme?.removeEventListener?.("change", recolor);
      redraw.current = () => {};
    };
  }, [eng, motion, work, mode]);

  // Play only while the figure is on screen and the tab is visible.
  useEffect(() => {
    if (!eng || !motion || !playing || !box.current) return;
    let onScreen = true;
    let raf = 0;
    let last = 0;
    const tick = (ts: number) => {
      raf = 0;
      if (last) time.current += Math.min(0.1, (ts - last) / 1000);
      last = ts;
      redraw.current();
      schedule();
    };
    const schedule = () => {
      if (!raf && onScreen && !document.hidden) raf = requestAnimationFrame(tick);
      else if (!onScreen || document.hidden) last = 0;
    };
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      schedule();
    });
    io.observe(box.current);
    const vis = () => schedule();
    document.addEventListener("visibilitychange", vis);
    schedule();
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", vis);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [eng, motion, playing]);

  // Drag sideways to turn the figure. Vertical swipes still scroll the page on phones.
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const v = view.current;
    v.yaw -= (e.clientX - d.x) * 0.6;
    v.pitch = Math.max(0, Math.min(60, v.pitch + (e.clientY - d.y) * 0.3));
    d.x = e.clientX;
    d.y = e.clientY;
    redraw.current();
  };
  const endDrag = () => {
    drag.current = null;
  };
  const turn = (deg: number) => {
    view.current.yaw += deg;
    redraw.current();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      turn(e.key === "ArrowLeft" ? 20 : -20);
    }
  };

  if (failed || (eng && !motion)) return <>{fallback ?? null}</>;

  return (
    <figure className="exercise-figure" ref={box} aria-label={`How to do ${name}`}>
      <canvas
        key={mode}
        ref={canvas}
        role="img"
        aria-label={`Muscled figure showing how to do ${name}`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      />
      <div className="figure-controls">
        <button type="button" className="icon-button" onClick={() => turn(45)} aria-label="Turn left">
          <span aria-hidden="true">↺</span>
        </button>
        <button type="button" className="text-button" onClick={() => setPlaying((p) => !p)}>
          {playing ? "Pause" : "Play"}
        </button>
        <button type="button" className="icon-button" onClick={() => turn(-45)} aria-label="Turn right">
          <span aria-hidden="true">↻</span>
        </button>
        {work && (
          <span className="heat-key">
            <span>Relaxed</span>
            <span className="heat-bar" aria-hidden="true" />
            <span>Working</span>
          </span>
        )}
        <span className="hint figure-hint">Drag to turn</span>
      </div>
      {glError && typeof location !== "undefined" && location.search.includes("figdebug") && (
        <p className="hint">3D model unavailable: {glError}</p>
      )}
      {credit && mode === "gl" && (
        <figcaption className="figure-credit">
          Muscle model: Z-Anatomy (
          <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">
            CC BY-SA 4.0
          </a>
          ), from BodyParts3D © DBCLS (
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">
            CC BY 4.0
          </a>
          ), trimmed and posed for this app.
        </figcaption>
      )}
    </figure>
  );
}
