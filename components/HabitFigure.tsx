"use client";

import { useEffect, useRef, useState } from "react";
import { currentTheme } from "@/lib/theme";
import { DotFigure, startFigure, stopFigure } from "@/lib/motionFigures";

/**
 * The "motion" look's habit artwork on Home: a small figure made of dots that does the habit on a loop
 * (lib/motionFigures.ts). Renders only in that look, so the current look and the manga preview are untouched.
 * Decoration only (aria-hidden); the number and the habit's name stay in the page as text.
 */
export function HabitFigure({ kind }: { kind: string }) {
  const [on, setOn] = useState(false);
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => setOn(currentTheme() === "motion"), []);
  useEffect(() => {
    const canvas = ref.current;
    if (!on || !canvas) return;
    const hit = (canvas.closest("li") as HTMLElement | null) ?? canvas;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fig = new DotFigure(canvas, hit, kind, still);
    if (!still) startFigure(fig);
    const ro = new ResizeObserver(() => fig.resize());
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => (fig.visible = e.isIntersecting));
    io.observe(canvas);
    return () => {
      stopFigure(fig);
      fig.destroy();
      ro.disconnect();
      io.disconnect();
    };
  }, [on, kind]);
  if (!on) return null;
  return <canvas ref={ref} className="habit-figure" data-kind={kind} aria-hidden="true" />;
}
