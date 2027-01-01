"use client";

import { type RefObject, useLayoutEffect } from "react";

/**
 * Keeps an open list or calendar beside the field it belongs to (components/SelectField.tsx, PeriodCal as a field). It
 * sits in the browser's top layer, so a scrolling side panel can't cut it off and the demo box can't cover it: under the
 * field, or above it when there's more room there, and always inside the screen.
 */
export function useFloat(open: boolean, field: RefObject<HTMLElement | null>, pop: RefObject<HTMLElement | null>, sameWidth = false) {
  useLayoutEffect(() => {
    const el = pop.current;
    if (!open || !el) return;
    try {
      el.showPopover?.();
    } catch {
      // Already up.
    }
    // The side is picked once, so it doesn't jump when what's inside changes size.
    let up: boolean | null = null;
    const place = () => {
      const f = field.current?.getBoundingClientRect();
      if (!f) return;
      const [W, H] = [document.documentElement.clientWidth, window.innerHeight];
      if (sameWidth) el.style.width = `${Math.round(f.width)}px`;
      el.style.maxHeight = "";
      const h = el.offsetHeight;
      const under = H - f.bottom - 14;
      const over = f.top - 14;
      up ??= h > under && over > under;
      el.style.maxHeight = `${Math.max(140, up ? over : under)}px`;
      const tall = Math.min(h, up ? over : under);
      el.style.left = `${Math.round(Math.max(8, Math.min(f.left, W - el.offsetWidth - 8)))}px`;
      el.style.top = `${Math.round(up ? f.top - 6 - tall : f.bottom + 6)}px`;
    };
    place();
    const sized = new ResizeObserver(place);
    sized.observe(el);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      sized.disconnect();
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open, field, pop, sameWidth]);
}
