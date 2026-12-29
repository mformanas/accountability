"use client";

import { useEffect, useState } from "react";
import { currentTheme, isAnime } from "@/lib/theme";
import { HabitArt } from "@/components/HabitArt";
import { EggHero } from "@/components/EggHero";
import { HabitSceneRunner, intensityFrom, startScene, stopScene } from "@/lib/mangaScenes";

/**
 * The manga theme's living habit scenes (lib/mangaScenes.ts). Nothing renders unless the manga theme is on,
 * so the current look is untouched. Both pieces are decoration only (aria-hidden); the real numbers stay in
 * the page as text.
 */

const useManga = () => {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(currentTheme() === "manga"), []);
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
      runner = new HabitSceneRunner(canvas, { textEl, hitEl, kind, hero, open, still, intensity: () => intensityFrom(kind, textEl.textContent ?? "") });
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
export function HabitHero({ kind }: { kind: string }) {
  const on = useManga();
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [panel, setPanel] = useState<HTMLElement | null>(null);
  const [num, setNum] = useState<HTMLElement | null>(null);
  const [stat, setStat] = useState<{ label: string; value: string } | null>(null);

  useEffect(() => {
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
  useEffect(() => setComic(on && !isAnime()), [on]);
  useRunner(canvas, stat ? num : null, panel, kind, true, comic);
  // Dec 29 (his call): on the Swimming banner, taps in a row make the sea monster play up: a wiggle, then a wave,
  // then a big leap out of the water that settles back.
  useEffect(() => {
    if (!panel || (kind !== "swim" && kind !== "run")) return;
    let level = 0;
    let idle = 0;
    const tap = () => {
      level = Math.min(3, level + 1);
      panel.removeAttribute("data-tap");
      void panel.offsetWidth;
      panel.setAttribute("data-tap", String(level));
      window.clearTimeout(idle);
      idle = window.setTimeout(() => {
        level = 0;
        panel.removeAttribute("data-tap");
      }, level === 3 ? (kind === "run" ? 1900 : 1400) : 1500);
    };
    panel.addEventListener("click", tap);
    return () => {
      panel.removeEventListener("click", tap);
      window.clearTimeout(idle);
    };
  }, [panel, kind]);
  if (!on) return null;
  return (
    <div ref={setPanel} className={comic ? "habit-hero habit-hero-strip" : "habit-hero"} data-kind={kind} aria-hidden="true">
      {comic && (kind === "protein" ? <EggHero /> : <HabitArt kind={kind} hero />)}
      <canvas ref={setCanvas} className="habit-scene" />
      {stat && (
        <div className="habit-hero-text">
          <span className="habit-hero-label">{stat.label}</span>
          <strong ref={setNum} className="habit-hero-num">
            {stat.value}
          </strong>
        </div>
      )}
    </div>
  );
}
