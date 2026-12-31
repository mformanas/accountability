"use client";

import { type CSSProperties, useEffect, useLayoutEffect, useState } from "react";
import { currentTheme } from "@/lib/theme";
import { HabitArt } from "@/components/HabitArt";
import { EggHero } from "@/components/EggHero";
import { HabitSceneRunner, intensityFrom, startScene, stopScene } from "@/lib/mangaScenes";

/**
 * The manga theme's living habit scenes (lib/mangaScenes.ts). Nothing renders unless the manga theme is on,
 * so the current look is untouched. Both pieces are decoration only (aria-hidden); the real numbers stay in
 * the page as text.
 */

// Dec 31 (his call, no jump when a detail page opens): the banner and its label are set before the first paint,
// so the page never shows without its banner and then gets pushed down when it arrives.
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

const useManga = () => {
  const [on, setOn] = useState(false);
  useBeforePaint(() => setOn(currentTheme() === "manga"), []);
  return on;
};

const stillWanted = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Runs a scene on a canvas once its text element exists, only while it is on screen. */
function useRunner(canvas: HTMLCanvasElement | null, textEl: HTMLElement | null, hitEl: HTMLElement | null, kind: string, hero: boolean, openHero = false) {
  const open = !hero || openHero;
  useEffect(() => {
    if (!canvas || !textEl || !hitEl) return;
    let runner: HabitSceneRunner | null = null;
    let alive = true;
    const still = stillWanted();
    const build = () => {
      if (!alive) return;
      runner?.destroy();
      if (runner) stopScene(runner);
      // Dec 31 (his call): the dashboard's Daily goals banner shows its rays only while hovered.
      const raysOnHover = kind === "daily" && !!hitEl.closest('[data-title="Daily goals"]');
      runner = new HabitSceneRunner(canvas, { textEl, hitEl, kind, hero, open, still, raysOnHover, intensity: () => intensityFrom(kind, textEl.textContent ?? "") });
      if (!still) startScene(runner);
      // Cards and panels fly in with a little scale and slide; lay the number out again once they have landed.
      window.setTimeout(() => alive && runner?.relayout(), 900);
    };
    let pending = 0;
    const landed = () => {
      if (pending) return;
      pending = requestAnimationFrame(() => {
        pending = 0;
        runner?.relayout();
      });
    };
    document.addEventListener("animationend", landed);
    // Glyph shapes need the lettering font, so wait for fonts before laying out the number.
    document.fonts.ready.then(build);
    const ro = new ResizeObserver(() => runner?.resize());
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => {
      if (runner) runner.visible = e.isIntersecting;
    });
    io.observe(canvas);
    // A still frame needs drawing again when the number changes.
    const mo = still ? new MutationObserver(() => runner?.resize()) : null;
    mo?.observe(textEl, { childList: true, characterData: true, subtree: true });
    return () => {
      alive = false;
      document.removeEventListener("animationend", landed);
      if (pending) cancelAnimationFrame(pending);
      ro.disconnect();
      io.disconnect();
      mo?.disconnect();
      if (runner) {
        runner.destroy();
        stopScene(runner);
      }
    };
  }, [canvas, textEl, hitEl, kind, hero, open]);
}

/** A scene behind a habit card on Home. The card's own number is drawn by the scene as dots. */
export function HabitScene({ kind }: { kind: string }) {
  const on = useManga();
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const card = canvas?.parentElement ?? null;
  const text = (card?.querySelector(":scope > strong") as HTMLElement | null) ?? null;
  useRunner(canvas, text, card, kind, false);
  if (!on) return null;
  return <canvas ref={setCanvas} className="habit-scene" aria-hidden="true" />;
}

/**
 * The big scene at the top of a habit's own page. It shows the page's first stat (its label and number),
 * read from the tiles below, as a scene you can tap and drag.
 */
/**
 * kinds: several drawings side by side in one banner (his Dec 30 call: Cardio merges the running, biking and
 * swimming banners), each in its own habit color.
 */
export function HabitHero({ kind, kinds, noNumber }: { kind: string; kinds?: string[]; noNumber?: boolean }) {
  const on = useManga();
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [panel, setPanel] = useState<HTMLElement | null>(null);
  const [num, setNum] = useState<HTMLElement | null>(null);
  const [stat, setStat] = useState<{ label: string; value: string } | null>(null);

  useBeforePaint(() => {
    if (!on || !panel) return;
    const root = panel.parentElement;
    if (!root) return;
    const read = () => {
      const first = root.querySelector(".stats > div");
      const label = first?.querySelector("dt")?.textContent?.trim();
      const value = first?.querySelector("dd")?.textContent?.trim();
      setStat((s) => (label && value && (s?.label !== label || s?.value !== value) ? { label, value } : s));
    };
    read();
    const mo = new MutationObserver(read);
    mo.observe(root, { childList: true, subtree: true, characterData: true });
    return () => mo.disconnect();
  }, [on, panel]);

  // In the comic version the panel is one of Home's strips: the ink drawing on a gray frame shows through,
  // and the scene draws its motion and the dot number over it.
  const [comic, setComic] = useState(false);
  useBeforePaint(() => setComic(on), [on]);
  useRunner(canvas, stat ? num : null, panel, kind, true, comic);
  // Dec 29 (his call): on the Swimming banner, taps in a row make the sea monster play up: a wiggle, then a wave,
  // then a big leap out of the water that settles back.
  useEffect(() => {
    if (!panel || !["swim", "run", "workouts", "ride", "weight", "water", "cooking"].includes(kind)) return;
    // Dec 29 (his call): taps build it up (levels 1 and 2), and the big move plays only once he stops tapping:
    // the runner dashes off and back, the bench snaps, the wheel shoots off, the sea monster splashes.
    let count = 0;
    let idle = 0;
    let done = 0;
    const set = (v: string | null) => {
      panel.removeAttribute("data-tap");
      void panel.offsetWidth;
      if (v) panel.setAttribute("data-tap", v);
    };
    const splash = (at = 0.72) => {
      const r = panel.getBoundingClientRect();
      const layer = document.createElement("div");
      layer.className = "splash-layer";
      layer.setAttribute("aria-hidden", "true");
      const ox = r.left + r.width * at;
      const oy = r.top + r.height * 0.42;
      for (let i = 0; i < 30; i++) {
        const d = document.createElement("span");
        d.className = "splash-drop";
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6;
        const v = 160 + Math.random() * 320;
        d.style.left = `${ox + (Math.random() - 0.5) * 80}px`;
        d.style.top = `${oy + (Math.random() - 0.5) * 40}px`;
        d.style.setProperty("--dx", `${Math.cos(a) * v}px`);
        d.style.setProperty("--up", `${Math.sin(a) * v}px`);
        d.style.setProperty("--fall", `${260 + Math.random() * 260}px`);
        d.style.setProperty("--s", `${0.6 + Math.random() * 1.1}`);
        d.style.animationDelay = `${Math.random() * 0.12}s`;
        layer.appendChild(d);
      }
      document.body.appendChild(layer);
      window.setTimeout(() => layer.remove(), 1900);
    };
    const tap = () => {
      window.clearTimeout(done);
      count++;
      // The cooking flame grows with every tap (his Dec 30 call).
      panel.style.setProperty("--taps", String(Math.min(6, count)));
      set(String(Math.min(2, count)));
      window.clearTimeout(idle);
      idle = window.setTimeout(() => {
        const big = count >= 3;
        count = 0;
        panel.style.setProperty("--taps", "0");
        if (!big) return set(null);
        set("3");
        if (kind === "swim") window.setTimeout(() => splash(), 450);
        // Water spills to the left (his Dec 30 call).
        if (kind === "water") window.setTimeout(() => splash(0.5), 380);
        done = window.setTimeout(() => set(null), kind === "run" || kind === "ride" ? 1900 : kind === "workouts" ? 1800 : 1400);
      }, 800);
    };
    panel.addEventListener("click", tap);
    return () => {
      panel.removeEventListener("click", tap);
      window.clearTimeout(idle);
      window.clearTimeout(done);
    };
  }, [panel, kind]);
  // Dec 29 (his call): on the Steps banner every tap leaves a footprint that fades away like a print in sand.
  useEffect(() => {
    if (!panel || kind !== "steps") return;
    let layer = panel.querySelector<HTMLDivElement>(".foot-layer");
    if (!layer) {
      layer = document.createElement("div");
      layer.className = "foot-layer";
      layer.setAttribute("aria-hidden", "true");
      panel.appendChild(layer);
    }
    const box = layer;
    let n = 0;
    const tap = (e: MouseEvent) => {
      const r = panel.getBoundingClientRect();
      const print = document.createElement("span");
      const left = n++ % 2 === 0;
      print.className = "foot";
      print.style.left = `${e.clientX - r.left}px`;
      print.style.top = `${e.clientY - r.top}px`;
      print.style.setProperty("--rot", `${(left ? -14 : 10) + Math.round(Math.random() * 10 - 5)}deg`);
      print.innerHTML = `<svg viewBox="0 0 40 80" width="100%" height="100%"${left ? ' style="transform:scaleX(-1)"' : ""}><path d="M21 22c8 0 12 7 11 18-1 9-4 14-4 21 0 8-3 15-9 15s-9-6-9-13c0-6 2-10 1-17-1-8 0-24 10-24z" fill="currentColor"/><circle cx="27" cy="13" r="4.2" fill="currentColor"/><circle cx="19.5" cy="10.5" r="3.4" fill="currentColor"/><circle cx="13.5" cy="12.5" r="2.8" fill="currentColor"/><circle cx="9" cy="16.5" r="2.4" fill="currentColor"/><circle cx="31.5" cy="18.5" r="2.6" fill="currentColor"/></svg>`;
      box.appendChild(print);
      while (box.children.length > 24) box.firstElementChild?.remove();
      window.setTimeout(() => print.remove(), 4200);
    };
    panel.addEventListener("click", tap);
    return () => {
      panel.removeEventListener("click", tap);
      box.remove();
    };
  }, [panel, kind]);
  if (!on) return null;
  return (
    <div ref={setPanel} className={comic ? "habit-hero habit-hero-strip" : "habit-hero"} data-kind={kind} aria-hidden="true">
      {comic &&
        (kinds ? (
          <div className="habit-art-row">
            {kinds.map((k) => (
              <span key={k} className="habit-art-cell" data-kind={k} style={{ "--tc": `var(--id-${k})` } as CSSProperties}>
                <HabitArt kind={k} hero />
              </span>
            ))}
          </div>
        ) : kind === "protein" ? (
          <EggHero />
        ) : (
          <HabitArt kind={kind} hero />
        ))}
      <canvas ref={setCanvas} className="habit-scene" />
      {stat && (
        <div className="habit-hero-text">
          <span className="habit-hero-label">{stat.label}</span>
          {/* Dec 30 (his call): the goal pages show just the name, no number. */}
          {/* The scene still runs with no number (his Dec 30 call: the swim ripples came back), it just has no digits to draw. */}
          <strong ref={setNum} className="habit-hero-num">
            {noNumber ? "" : stat.value}
          </strong>
        </div>
      )}
    </div>
  );
}
