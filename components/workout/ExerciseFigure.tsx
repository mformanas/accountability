"use client";

import { KeyboardEvent, PointerEvent, ReactNode, useEffect, useRef, useState } from "react";
import type { Colors, Fit, Grip, Motion, View } from "@/lib/skeleton/rig";
import { SPECIFIC, musclesFor, specificFor, type SpecificId } from "@/lib/muscles";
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

/** Names the grip under the demo when a move doesn't word its own. */
const GRIP_LABEL: Record<Grip, string> = {
  over: "Overhand grip",
  under: "Underhand grip",
  neutral: "Neutral grip, palms facing each other",
};

const PITCH = 16;
// Zoom 1 shows the whole move; 4 is close enough to read one muscle without the picture going blurry.
const MAX_ZOOM = 4;
const ZOOM_STEP = 1.5;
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
  const view = useRef<View>({ yaw: 0, pitch: PITCH, zoom: 1, panX: 0, panY: 0 });
  const time = useRef(0);
  const redraw = useRef<() => void>(() => {});
  // Only what the zoom buttons need to know, so pinching doesn't re-render more than it must.
  const [zoomedIn, setZoomedIn] = useState(false);
  const [atMax, setAtMax] = useState(false);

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
  const specific = specificFor(exerciseId);
  // Names shown on the figure: the main muscles that are drawn, at most four so a phone screen stays readable.
  const labelIds: SpecificId[] = (specific?.main ?? []).filter((m) => !SPECIFIC[m].deep).slice(0, 4);
  const labelKey = labelIds.join(",");
  const labelBox = useRef<HTMLDivElement>(null);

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
    view.current = { yaw: motion.view, pitch: PITCH, zoom: 1, panX: 0, panY: 0 };
    syncZoom();
    time.current = eng.rig.stillTime(motion);
    loadAnatomy()
      .then((a) =>
        a.createFigure3D(cv, FIGURE_URL, motion, fit, specific, a.twistFor(exerciseId), propColors(readColors(el))),
      )
      .then(
        (f) => {
          if (!live) return f.dispose();
          fig = f;
          setCredit(true);
          let w = 0;
          let h = 0;
          const ids = labelKey ? (labelKey.split(",") as SpecificId[]) : [];
          const paint = () => {
            if (!w || !h) return;
            f.render(time.current, view.current, heat(time.current));
            placeLabels(labelBox.current, cv, ids.length ? f.labelSpots(ids) : [], w, h);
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
  }, [eng, motion, specific, mode, exerciseId, labelKey]);

  // The flat drawing.
  useEffect(() => {
    if (!eng || !motion || mode !== "2d" || !canvas.current || !box.current) return;
    const cv = canvas.current;
    const el = box.current;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const fit: Fit = eng.rig.fitMotion(motion);
    const heat = eng.rig.heatTrack(motion);
    view.current = { yaw: motion.view, pitch: PITCH, zoom: 1, panX: 0, panY: 0 };
    syncZoom();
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

  // Keep the zoomed picture over the figure: the frame may move anywhere inside the zoomed-in whole view,
  // so some of the figure always stays on screen.
  const clampView = () => {
    const v = view.current;
    const r = canvas.current?.getBoundingClientRect();
    const z = Math.max(1, Math.min(MAX_ZOOM, v.zoom ?? 1));
    const mx = r ? (r.width / 2) * (z - 1) : 0;
    const my = r ? (r.height / 2) * (z - 1) : 0;
    v.zoom = z;
    v.panX = Math.max(-mx, Math.min(mx, v.panX ?? 0));
    v.panY = Math.max(-my, Math.min(my, v.panY ?? 0));
  };
  const syncZoom = () => {
    const z = view.current.zoom ?? 1;
    setZoomedIn(z > 1.001);
    setAtMax(z >= MAX_ZOOM - 0.001);
  };
  /** Zoom by a factor, keeping the point under (px, py) — canvas pixels from its centre — in place. */
  const zoomBy = (factor: number, px = 0, py = 0) => {
    const v = view.current;
    const z1 = v.zoom ?? 1;
    const z2 = Math.max(1, Math.min(MAX_ZOOM, z1 * factor));
    if (z2 === z1) return;
    v.panX = px - (px - (v.panX ?? 0)) * (z2 / z1);
    v.panY = py - (py - (v.panY ?? 0)) * (z2 / z1);
    v.zoom = z2;
    clampView();
    syncZoom();
    redraw.current();
  };
  const resetView = () => {
    view.current = { yaw: motion?.view ?? 0, pitch: PITCH, zoom: 1, panX: 0, panY: 0 };
    syncZoom();
    redraw.current();
  };
  const fromCentre = (x: number, y: number): [number, number] => {
    const r = canvas.current!.getBoundingClientRect();
    return [x - r.left - r.width / 2, y - r.top - r.height / 2];
  };

  // Scroll or trackpad pinch to zoom. A trackpad pinch (or Ctrl/⌘ + scroll) always zooms; a plain mouse wheel
  // zooms only once the figure has been clicked or tabbed to, or when the page has nothing to scroll,
  // so scrolling past the figure still scrolls the page.
  useEffect(() => {
    const cv = canvas.current;
    if (!cv) return;
    const onWheel = (e: WheelEvent) => {
      const page = document.scrollingElement;
      const pageScrolls = !!page && page.scrollHeight > page.clientHeight + 1;
      if (!e.ctrlKey && !e.metaKey && pageScrolls && document.activeElement !== cv) return;
      e.preventDefault();
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
      const [px, py] = fromCentre(e.clientX, e.clientY);
      zoomBy(Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.002)), px, py);
    };
    cv.addEventListener("wheel", onWheel, { passive: false });
    return () => cv.removeEventListener("wheel", onWheel);
  });

  // One finger or the mouse turns the figure; vertical swipes still scroll the page on phones.
  // Two fingers pinch to zoom and slide to move the zoomed picture. Shift + drag moves it with a mouse.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; x: number; y: number } | null>(null);
  const pinchState = () => {
    const [a, b] = [...pointers.current.values()];
    return { dist: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);
    if (pointers.current.size === 2) pinch.current = pinchState();
  };
  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const p = pointers.current.get(e.pointerId);
    if (!p) return;
    const v = view.current;
    if (pointers.current.size >= 2) {
      p.x = e.clientX;
      p.y = e.clientY;
      const was = pinch.current;
      const now = pinchState();
      if (was && was.dist > 0) {
        v.panX = (v.panX ?? 0) + now.x - was.x;
        v.panY = (v.panY ?? 0) + now.y - was.y;
        const [px, py] = fromCentre(now.x, now.y);
        zoomBy(now.dist / was.dist, px, py);
        clampView();
        redraw.current();
      }
      pinch.current = now;
      return;
    }
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (e.shiftKey && (v.zoom ?? 1) > 1) {
      v.panX = (v.panX ?? 0) + dx;
      v.panY = (v.panY ?? 0) + dy;
      clampView();
    } else {
      v.yaw -= dx * 0.6;
      v.pitch = Math.max(0, Math.min(60, v.pitch + dy * 0.3));
    }
    redraw.current();
  };
  const endDrag = (e: PointerEvent<HTMLCanvasElement>) => {
    pointers.current.delete(e.pointerId);
    pinch.current = null;
  };
  const turn = (deg: number) => {
    view.current.yaw += deg;
    redraw.current();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      turn(e.key === "ArrowLeft" ? 20 : -20);
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      zoomBy(ZOOM_STEP);
    } else if (e.key === "-" || e.key === "_") {
      e.preventDefault();
      zoomBy(1 / ZOOM_STEP);
    } else if (e.key === "0") {
      e.preventDefault();
      resetView();
    }
  };

  if (failed || (eng && !motion)) return <>{fallback ?? null}</>;

  return (
    <figure className="exercise-figure" ref={box} aria-label={`How to do ${name}`}>
      <div className="figure-stage">
      <canvas
        key={mode}
        ref={canvas}
        className={zoomedIn ? "zoomed" : undefined}
        role="img"
        aria-label={`Muscled figure showing how to do ${name}`}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      />
        {/* aria-disabled, not disabled, so focus stays on a button when it reaches its limit. */}
        <div className="figure-zoom">
          <button type="button" onClick={() => zoomBy(ZOOM_STEP)} aria-disabled={atMax} aria-label="Zoom in">
            <span aria-hidden="true">+</span>
          </button>
          <button type="button" onClick={() => zoomBy(1 / ZOOM_STEP)} aria-disabled={!zoomedIn} aria-label="Zoom out">
            <span aria-hidden="true">−</span>
          </button>
          <button type="button" onClick={resetView} aria-label="Reset view">
            <span aria-hidden="true">⟲</span>
          </button>
        </div>
      </div>
      {motion?.grip && <p className="figure-grip">{motion.gripLabel ?? GRIP_LABEL[motion.grip]}</p>}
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
        <span className="hint figure-hint">Drag to turn, pinch or scroll to zoom</span>
      </div>
      {mode === "gl" && labelIds.length > 0 && (
        <div className="fig-labels" ref={labelBox} aria-hidden="true">
          {labelIds.map((id) => (
            <span key={id} className="fig-label" data-id={id} hidden>
              <span className="fig-label-dot" />
              <span className="fig-label-text">{SPECIFIC[id].name}</span>
            </span>
          ))}
        </div>
      )}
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

/**
 * Moves the muscle names over the canvas to where each muscle is now. The name sits beside its dot, on the side away
 * from the middle of the figure, and names that would overlap are pushed apart. A muscle facing away is hidden.
 */
function placeLabels(
  box: HTMLDivElement | null,
  cv: HTMLCanvasElement,
  spots: { id: string; x: number; y: number }[],
  w: number,
  h: number,
) {
  if (!box) return;
  const els = Array.from(box.querySelectorAll<HTMLElement>(".fig-label"));
  const at = new Map(spots.map((s) => [s.id, s]));
  const ox = cv.offsetLeft;
  const oy = cv.offsetTop;
  const placed: { el: HTMLElement; x: number; y: number; left: boolean; ty: number }[] = [];
  for (const el of els) {
    const s = at.get(el.dataset.id ?? "");
    if (!s || s.x < 0 || s.x > w || s.y < 0 || s.y > h) {
      el.hidden = true;
      continue;
    }
    el.hidden = false;
    placed.push({ el, x: s.x, y: s.y, left: s.x < w / 2, ty: s.y });
  }
  // Names on the same side keep at least one line apart.
  for (const left of [true, false]) {
    const side = placed.filter((p) => p.left === left).sort((a, b) => a.y - b.y);
    for (let i = 1; i < side.length; i++) side[i].ty = Math.max(side[i].ty, side[i - 1].ty + 17);
    const over = side.length ? side[side.length - 1].ty - (h - 10) : 0;
    if (over > 0) for (const p of side) p.ty -= over;
  }
  for (const p of placed) {
    p.el.classList.toggle("left", p.left);
    p.el.style.transform = `translate(${Math.round(ox + p.x)}px, ${Math.round(oy + p.y)}px)`;
    p.el.style.setProperty("--dy", `${Math.round(p.ty - p.y)}px`);
  }
}
